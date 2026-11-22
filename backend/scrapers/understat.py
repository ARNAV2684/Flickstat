"""
Lens Data Platform — Script 3: Understat Scraper
==================================================
Target:  Premier League player profiles + shot data (2025/26 season)
Output:  raw_understat_player_profiles + raw_understat_shots_players
Method:  Playwright (async) — league page for profiles & match discovery,
         then match pages for per-shot data

Usage:
    python -m scrapers.understat

Requires:
    pip install -r requirements.txt
    playwright install chromium
IMPORTANT: 
Done. Two modes now:
Profiles + matches only (what you want right now):
source venv/Scripts/activate && cd C:/Users/arnav/Downloads/lens-data-platform_1/lens-data-platform/backend && python -m scrapers.understat --profiles-only
Full run (profiles + matches + shots):
python -m scrapers.understat
The --profiles-only flag runs Phase 1 and 2 only — scrapes the league page once, populates raw_understat_player_profiles and raw_understat_matches, then exits. No match-by-match scraping.
"""

import asyncio
import html
import random

from playwright.async_api import async_playwright

from config.settings import (
    US_BASE_URL,
    DEFAULT_SEASON_START_YEAR,
    us_league_url,
    competition,
    US_DELAY_MIN,
    US_DELAY_MAX,
    US_HEADLESS,
    US_RESTART_EVERY,
    US_BLOCK_THRESHOLD,
    US_BLOCK_PAUSE,
    US_BATCH_SIZE,
    USER_AGENT,
)
from db.client import supabase
from utils.logger import get_logger
from utils.page_retry import goto_with_retry

logger = get_logger("scrapers.understat")


class UnderstatUnavailable(RuntimeError):
    """The league page loaded but carries no match data: Understat is down
    behind a holding page, not merely quiet."""


def understat_reachable(competition_code: str, season_start_year: int,
                        timeout: int = 20) -> bool:
    """Does Understat's league page answer WITH its data? No browser, seconds.

    HTTP 200 is not enough. From 4 Nov 2026 Understat answered every page
    with a 200 "We will come back soon" page, and the scrapers read that as
    "no matches" and finished normally, so a run could go green with no shots.
    The page counts as up only when it carries `datesData`, the variable
    discover_and_store_matches() reads.
    """
    import requests  # noqa: PLC0415

    try:
        resp = requests.get(us_league_url(competition_code, season_start_year),
                            headers={"User-Agent": USER_AGENT}, timeout=timeout)
    except requests.RequestException as e:
        logger.warning(f"Understat unreachable: {e}")
        return False
    if resp.status_code != 200 or "datesData" not in resp.text:
        logger.warning(f"Understat answered {resp.status_code} without match data "
                       "(holding page or outage)")
        return False
    return True


# ─── PHASE 1: PLAYER PROFILES FROM LEAGUE PAGE ───────────

async def scrape_player_profiles(page, competition_code: str,
                                  season_start_year: int) -> int:
    """Extract playersData from EPL league page and upsert into
    raw_understat_player_profiles.

    Understat embeds player season stats as a hex-encoded JSON string:
        var playersData = JSON.parse('...')
    Each entry has: id, player_name, team_title, position, games, time,
    goals, assists, xA, key_passes, yellow_cards, red_cards, npg, npxG,
    xGChain, xGBuildup.
    """
    league_url = us_league_url(competition_code, season_start_year)
    logger.info(f"Phase 1: Loading league page for player profiles: {league_url}")
    await goto_with_retry(page, league_url, logger=logger)
    await asyncio.sleep(3)

    players_raw = await page.evaluate("""
        () => {
            // Try direct variable
            if (typeof playersData !== 'undefined') return playersData;
            // Regex fallback for hex-encoded JSON in script tags
            const scripts = document.querySelectorAll('script');
            for (const s of scripts) {
                const m = s.textContent.match(/playersData\\s*=\\s*JSON\\.parse\\('(.+?)'/);
                if (m) {
                    try {
                        const decoded = m[1].replace(/\\\\x([0-9a-fA-F]{2})/g,
                            (_, hex) => String.fromCharCode(parseInt(hex, 16)));
                        return JSON.parse(decoded);
                    } catch(e) { return null; }
                }
            }
            return null;
        }
    """)

    if not players_raw:
        logger.error("Could not extract playersData from league page")
        return 0

    # Parse into rows for raw_understat_player_profiles
    rows = []
    for p in players_raw:
        try:
            player_id = str(p.get("id", ""))
            if not player_id:
                continue

            name = html.unescape(str(p.get("player_name", "")))
            if not name:
                continue

            rows.append({
                "player_id_us":    player_id,
                "name_us":         name,
                "team_name_us":    html.unescape(str(p.get("team_title", ""))) or None,
                "position_us":     p.get("position") or None,
                "games_us":        _safe_int(p.get("games")),
                "minutes_us":      _safe_int(p.get("time")),
                "goals_us":        _safe_int(p.get("goals")),
                "assists_us":      _safe_int(p.get("assists")),
                "xa_us":           _safe_float(p.get("xA")),
                "key_passes_us":   _safe_int(p.get("key_passes")),
                "yellow_cards_us": _safe_int(p.get("yellow_cards")),
                "red_cards_us":    _safe_int(p.get("red_cards")),
                "npg_us":          _safe_int(p.get("npg")),
                "npxg_us":         _safe_float(p.get("npxG")),
                "xg_chain_us":     _safe_float(p.get("xGChain")),
                "xg_buildup_us":   _safe_float(p.get("xGBuildup")),
                # NOT NULL since migration 0046 — these rows are season
                # aggregates, so without them a new season's scrape would
                # overwrite the previous one.
                "competition_code":  competition_code,
                "season_start_year": season_start_year,
            })
        except Exception as e:
            logger.warning(f"  Skipping malformed player entry: {e}")
            continue

    if rows:
        for i in range(0, len(rows), US_BATCH_SIZE):
            chunk = rows[i : i + US_BATCH_SIZE]
            supabase.table("raw_understat_player_profiles").upsert(
                chunk, on_conflict="player_id_us,season_start_year,competition_code"
            ).execute()

    logger.info(f"Phase 1 complete: {len(rows)} player profiles upserted")
    return len(rows)


# ─── PHASE 2: MATCH DISCOVERY + METADATA FROM LEAGUE PAGE ─

async def discover_and_store_matches(page, since_date: str | None = None,
                                      competition_code: str = "EPL",
                                      season_start_year: int = DEFAULT_SEASON_START_YEAR) -> list[str]:
    """Extract played match IDs and metadata from datesData JS variable.

    Understat embeds match data as hex-encoded JSON:
        var datesData = JSON.parse('...')
    Each entry has: id, isResult, h (home team object), a (away team object),
    datetime, goals (h/a).

    Args:
        since_date: Optional ISO date string "YYYY-MM-DD". When provided,
                    only matches AFTER this date are returned and upserted.
                    Already-scraped matches (in raw_understat_matches) are
                    always skipped regardless of this filter.

    Returns list of played match IDs (filtered by since_date if given).
    Also upserts match metadata into raw_understat_matches.
    """
    if since_date:
        logger.info(f"Phase 2: Discovering matches after {since_date}...")
    else:
        logger.info("Phase 2: Discovering matches and storing metadata...")

    US_SEASON = str(season_start_year)

    await goto_with_retry(page, us_league_url(competition_code, season_start_year),
                          logger=logger)
    await asyncio.sleep(2)

    # Extract full match data (not just IDs)
    matches_raw = await page.evaluate("""
        () => {
            // Try direct variable
            if (typeof datesData !== 'undefined') {
                return datesData.filter(
                    m => m.isResult === true || m.isResult === "true" || m.isResult === 1
                );
            }
            // Regex fallback
            const scripts = document.querySelectorAll('script');
            for (const s of scripts) {
                const m = s.textContent.match(/datesData\\s*=\\s*JSON\\.parse\\('(.+?)'/);
                if (m) {
                    try {
                        const decoded = m[1].replace(/\\\\x([0-9a-fA-F]{2})/g,
                            (_, hex) => String.fromCharCode(parseInt(hex, 16)));
                        const data = JSON.parse(decoded);
                        return data.filter(
                            match => match.isResult === true || match.isResult === "true" || match.isResult === 1
                        );
                    } catch(e) { return []; }
                }
            }
            return null;   // no datesData at all: not a quiet day, a broken page
        }
    """)

    if matches_raw is None:
        raise UnderstatUnavailable(
            "Understat's league page has no datesData (holding page or outage)")
    if not matches_raw:
        logger.info("No played matches found on league page")
        return []

    # Load already-scraped match IDs to skip them
    already_scraped = get_already_scraped_matches([str(m.get('id', '')) for m in matches_raw if m.get('id')])

    # Parse match metadata and collect IDs
    match_ids = []
    match_rows = []
    skipped_old = 0
    skipped_done = 0

    for m in matches_raw:
        try:
            mid = str(m.get("id", ""))
            if not mid:
                continue

            # Extract date for since_date filtering
            date_str  = m.get("datetime", "")
            match_date = date_str.split(" ")[0] if date_str else None

            # Skip matches strictly BEFORE since_date (safely in DB).
            # Use < not <= so same-day matches that weren't scraped yet
            # (e.g. late kickoffs that finished after the pipeline ran)
            # still get picked up on the next run. The already_scraped
            # check below handles dedup by match_id_us.
            if since_date and match_date and match_date < since_date:
                skipped_old += 1
                continue

            # Skip already-scraped matches
            if mid in already_scraped:
                skipped_done += 1
                continue

            match_ids.append(mid)

            # Extract team names and goals from nested objects
            home = m.get("h", {})
            away = m.get("a", {})

            match_rows.append({
                "match_id_us":    mid,
                "home_team_us":   html.unescape(home.get("title", "")) or None,
                "away_team_us":   html.unescape(away.get("title", "")) or None,
                "home_goals_us":  _safe_int(m.get("goals", {}).get("h") if isinstance(m.get("goals"), dict) else home.get("goals")),
                "away_goals_us":  _safe_int(m.get("goals", {}).get("a") if isinstance(m.get("goals"), dict) else away.get("goals")),
                "match_date_us":  match_date,
                "season_us":      US_SEASON,
                # Which league page produced this match. Without it the match
                # resolver cannot scope its orphan pass, and stamps every
                # Understat match with whatever --competition it was given —
                # which put eleven La Liga fixtures into the Premier League
                # table on 2026-08-23.
                "competition_code": competition_code,
            })
        except Exception as e:
            logger.warning(f"  Skipping malformed match entry: {e}")
            continue

    # Upsert match metadata
    if match_rows:
        for i in range(0, len(match_rows), US_BATCH_SIZE):
            chunk = match_rows[i : i + US_BATCH_SIZE]
            supabase.table("raw_understat_matches").upsert(
                chunk, on_conflict="match_id_us"
            ).execute()

    logger.info(
        f"Phase 2 complete: {len(match_ids)} new matches, "
        f"{skipped_old} before cutoff, {skipped_done} already scraped, "
        f"{len(match_rows)} match records upserted"
    )
    return match_ids


# ─── RESUME PROTECTION ────────────────────────────────────

def get_already_scraped_matches(candidate_ids: list[str]) -> set[str]:
    """Which of `candidate_ids` already have shot rows.

    Scoped with .in_() instead of paginating raw_understat_shots_players, which
    grows by one row per shot per match forever -- only these candidates can be
    scraped this run, so the rest is dead weight. Chunked because a full season
    is ~380 ids and they all travel in the query string.
    """
    if not candidate_ids:
        return set()
    done: set[str] = set()
    CHUNK = 150
    for i in range(0, len(candidate_ids), CHUNK):
        batch = candidate_ids[i:i + CHUNK]
        res = (
            supabase.table("raw_understat_shots_players")
            .select("match_id_us")
            .in_("match_id_us", batch)
            .execute()
        )
        done.update(str(r["match_id_us"]) for r in (res.data or []))
    logger.info(f"Already have shots for {len(done)}/{len(candidate_ids)} candidate matches")
    return done


# ─── PHASE 3: SHOT EXTRACTION PER MATCH ──────────────────

async def fetch_shots_for_match(page, match_id: str) -> tuple[dict | None, str | None]:
    """Navigate to a match page and extract shotsData JS variable.

    Returns (shots_data, error_string).
    shots_data is a dict with keys 'h' and 'a', each a list of shot dicts.
    """
    url = f"{US_BASE_URL}/match/{match_id}"

    try:
        await page.goto(url, wait_until="domcontentloaded", timeout=20000)
        await page.wait_for_function(
            "typeof shotsData !== 'undefined'", timeout=15000
        )
    except Exception as e:
        return None, str(e)

    data = await page.evaluate("""
        () => {
            if (typeof shotsData !== 'undefined') return shotsData;
            const scripts = document.querySelectorAll('script');
            for (const s of scripts) {
                const m = s.textContent.match(/shotsData\\s*=\\s*JSON\\.parse\\('(.+?)'/);
                if (m) {
                    try {
                        const decoded = m[1].replace(/\\\\x([0-9a-fA-F]{2})/g,
                            (_, hex) => String.fromCharCode(parseInt(hex, 16)));
                        return JSON.parse(decoded);
                    } catch(e) { return null; }
                }
            }
            return null;
        }
    """)

    return data, None


def parse_shots(match_id: str, shots_data: dict) -> list[dict]:
    """Convert raw shotsData into rows for raw_understat_shots_players.

    Edge cases handled:
    - No assist: player_assist_id missing, empty, "0", or 0 → NULL
    - Malformed shot fields → skip with warning
    """
    rows = []

    for side in ("h", "a"):
        for shot in shots_data.get(side, []):
            try:
                shot_id = shot.get("id")
                if not shot_id:
                    continue

                # Assist: check all possible key names, treat "0"/empty as no assist
                assist_raw = (
                    shot.get("player_assist_id")
                    or shot.get("assist_player_id")
                    or shot.get("player_assisted_id")
                )
                assisted_by = None
                if assist_raw and str(assist_raw) not in ("", "0", "None"):
                    assisted_by = str(assist_raw)

                rows.append({
                    "understat_shot_id": f"{match_id}_{shot_id}",
                    "match_id_us":       str(match_id),
                    "player_id_us":      str(shot["player_id"]),
                    "assisted_by_id_us": assisted_by,
                    "minute":            int(shot.get("minute", 0)),
                    "x":                 float(shot.get("X", 0)),
                    "y":                 float(shot.get("Y", 0)),
                    "xg":                float(shot.get("xG", 0)),
                    "result":            shot.get("result"),
                    "situation":         shot.get("situation"),
                    "shot_type":         shot.get("shotType"),
                    "last_action":       shot.get("lastAction"),
                    "side":              side,
                })

            except (KeyError, TypeError, ValueError) as e:
                player_name = shot.get("player", "unknown")
                logger.warning(
                    f"  Skipping malformed shot in match {match_id}: "
                    f"player='{html.unescape(str(player_name))}', error={e}"
                )
                continue

    return rows


# ─── DATABASE ─────────────────────────────────────────────

def upsert_shots(shots: list[dict]) -> int:
    """Batch upsert shots into raw_understat_shots_players."""
    if not shots:
        return 0

    total = 0
    for i in range(0, len(shots), US_BATCH_SIZE):
        chunk = shots[i : i + US_BATCH_SIZE]
        supabase.table("raw_understat_shots_players").upsert(
            chunk, on_conflict="understat_shot_id"
        ).execute()
        total += len(chunk)

    return total


# ─── SAFE TYPE HELPERS ────────────────────────────────────

def _safe_int(val) -> int | None:
    """Convert to int, return None on failure."""
    if val is None:
        return None
    try:
        return int(val)
    except (ValueError, TypeError):
        return None


def _safe_float(val) -> float | None:
    """Convert to float, return None on failure."""
    if val is None:
        return None
    try:
        return float(val)
    except (ValueError, TypeError):
        return None


# ─── BROWSER HELPERS ──────────────────────────────────────

async def new_browser_and_page(playwright):
    """Launch a fresh browser + page with standard user agent."""
    browser = await playwright.chromium.launch(headless=US_HEADLESS)
    context = await browser.new_context(user_agent=USER_AGENT)
    page = await context.new_page()
    return browser, page


async def safe_close(browser):
    """Close browser without raising."""
    try:
        await browser.close()
    except Exception:
        pass


# ─── MAIN PIPELINE ────────────────────────────────────────

async def main(
    profiles_only: bool = False,
    matches_only: bool = False,
    since_date: str | None = None,
    competition_code: str = "EPL",
    season_start_year: int = DEFAULT_SEASON_START_YEAR,
):
    """
    Main entry point with three modes:

    Default (no flags):
        Phase 1 — player profiles UPSERT
        Phase 2 — match discovery (all matches)
        Phase 3 — shot data for all new matches

    --profiles-only:
        Phase 1 + Phase 2 only (no shots)

    --matches-only [--since YYYY-MM-DD]:
        Phase 2 + Phase 3 only (no profile scraping)
        Used by the daily incremental pipeline.
        since_date skips matches already covered.

    Args:
        profiles_only: Skip shot scraping (Phase 3).
        matches_only:  Skip profile scraping (Phase 1). Run Phase 2+3 only.
        since_date:    ISO date string "YYYY-MM-DD". Only scrape matches
                       played AFTER this date.
    """
    if matches_only:
        mode = f"MATCHES + SHOTS ONLY (since {since_date or 'all'})"
    elif profiles_only:
        mode = "PROFILES + MATCHES ONLY"
    else:
        mode = "FULL (profiles + matches + shots)"

    logger.info("=" * 60)
    logger.info(f"  LENS SCRAPER — Understat ({competition(competition_code)['name']})")
    logger.info(f"  Mode: {mode}")
    logger.info("=" * 60)
    logger.info(f"  Season URL: {us_league_url(competition_code, season_start_year)}")
    logger.info("")

    async with async_playwright() as p:
        browser, page = await new_browser_and_page(p)

        try:
            profile_count = 0

            # ── Phase 1: Scrape player profiles (skip in matches_only mode) ──
            if not matches_only:
                profile_count = await scrape_player_profiles(
                    page, competition_code, season_start_year)

            # ── Phase 2: Discover matches and store metadata ──
            all_match_ids = await discover_and_store_matches(
                page, since_date=since_date,
                competition_code=competition_code,
                season_start_year=season_start_year)

            if profiles_only:
                logger.info("=" * 60)
                logger.info(f"  DONE (profiles-only mode)")
                logger.info(f"  Player profiles: {profile_count}")
                logger.info(f"  Match records:   {len(all_match_ids)}")
                logger.info("=" * 60)
                return

            # ── Full mode: continue to shot scraping ──
            if not all_match_ids:
                logger.info("No played matches found. Exiting.")
                return

            logger.info(f"  Delays: {US_DELAY_MIN}-{US_DELAY_MAX}s per match")
            logger.info(f"  Browser restart every {US_RESTART_EVERY} matches")
            logger.info(f"  Block detection: pause after {US_BLOCK_THRESHOLD} consecutive timeouts")

            # all_match_ids is already filtered by since_date + already_scraped
            # in discover_and_store_matches(), so no additional filtering needed
            remaining = all_match_ids

            logger.info(f"Matches to scrape: {len(remaining)}")

            if not remaining:
                logger.info("All matches already scraped. Nothing to do.")
                return

            # ── Phase 3: Scrape shots per match ──
            total_shots = 0
            total_failed = 0
            consecutive_fails = 0

            for i, match_id in enumerate(remaining):
                # ── Adaptive pause on repeated timeouts ──
                if consecutive_fails >= US_BLOCK_THRESHOLD:
                    mins = US_BLOCK_PAUSE // 60
                    logger.warning(
                        f"{consecutive_fails} consecutive timeouts — likely rate limited. "
                        f"Pausing {mins} minutes..."
                    )
                    await safe_close(browser)
                    await asyncio.sleep(US_BLOCK_PAUSE)
                    logger.info("Resuming with fresh browser...")
                    browser, page = await new_browser_and_page(p)
                    consecutive_fails = 0

                # ── Proactive browser restart for stability ──
                if i > 0 and i % US_RESTART_EVERY == 0:
                    logger.info(f"Proactive browser restart at match {i + 1}...")
                    await safe_close(browser)
                    await asyncio.sleep(5)
                    browser, page = await new_browser_and_page(p)

                # ── Process match ──
                logger.info(
                    f"[{i + 1}/{len(remaining)}] Match {match_id} ..."
                )

                try:
                    shots_data, err = await fetch_shots_for_match(page, match_id)

                    if err:
                        consecutive_fails += 1
                        logger.warning(
                            f"  Timeout ({consecutive_fails} consecutive): {err}"
                        )
                        continue

                    if not shots_data:
                        consecutive_fails = 0
                        logger.info("  No data (future fixture or empty match)")
                        continue

                    # Parse and upsert
                    rows = parse_shots(match_id, shots_data)
                    if rows:
                        saved = upsert_shots(rows)
                        total_shots += saved
                        consecutive_fails = 0
                        logger.info(f"  {saved} shots saved")
                    else:
                        consecutive_fails = 0
                        logger.info("  0 shots (no shot data in match)")

                except Exception as e:
                    consecutive_fails += 1
                    total_failed += 1
                    logger.error(f"  Error: {e}")
                    await safe_close(browser)
                    await asyncio.sleep(8)
                    browser, page = await new_browser_and_page(p)

                # Delay between matches
                await asyncio.sleep(random.uniform(US_DELAY_MIN, US_DELAY_MAX))

        finally:
            await safe_close(browser)

    logger.info("=" * 60)
    logger.info(f"  DONE")
    logger.info(f"  Player profiles: {profile_count}")
    logger.info(f"  Total shots saved: {total_shots}")
    logger.info(f"  Hard errors: {total_failed}")
    logger.info("=" * 60)


if __name__ == "__main__":
    import argparse as _ap
    _parser = _ap.ArgumentParser(description="Understat scraper")
    _parser.add_argument("--profiles-only", action="store_true")
    _parser.add_argument("--matches-only",  action="store_true")
    _parser.add_argument("--since", type=str, default=None,
                         help="Only scrape matches after this date (YYYY-MM-DD)")
    _args = _parser.parse_args()
    asyncio.run(main(
        profiles_only=_args.profiles_only,
        matches_only=_args.matches_only,
        since_date=_args.since,
    ))
