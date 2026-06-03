"""
WC 2026 — Transfermarkt squad + profile scraper (Step 4)
========================================================
Target:  the 48 frozen national teams (wc/wc_teams.py → WC_TEAMS_2026)
Output:  wc_raw_transfermarkt_teams + wc_raw_transfermarkt_players
Method:  Playwright (async) — national-team squad pages + player profiles

Per the tiered-sourcing contract (see wc-scraper-plan memory):
TM = canonical identity + bio + market value + ONE international career
summary line (caps/goals). NO detailed performance stats (those are WhoScored).
PLUS the headline trophy cabinet shown on the profile data-header (free —
no extra page load).

National-team squad pages use the SAME layout as club pages
(/{slug}/startseite/verein/{id} → table.items → td.hauptlink a), so the EPL
squad/profile parser ports almost directly. Two WC-specific additions:
  1. accept_consent() — fresh Playwright contexts hit the Sourcepoint CMP gate.
  2. caps/goals + trophies — extracted from the profile, matched by verein_id.

Caps/goals precision (user's top worry — "don't scrape wrong data"):
The "National team career" section is a Svelte web component
<tm-player-national-team-career> with one .int-career__grid row PER national
team the player has represented (senior, Olympic, U21, U20…). We pick the
SENIOR row by matching the row's team anchor /verein/{id} against the
verein_id of the squad we are scraping from — exact, never by row order or
fuzzy nation name. (e.g. Messi: Argentina 3437 → 198 caps / 116 goals; the
Argentina Olympic Team row 53819 is skipped automatically.)

Usage:
    python -m wc.scrapers.transfermarkt                 # full 48-team run
    python -m wc.scrapers.transfermarkt --teams ARG     # smoke test: Argentina
    python -m wc.scrapers.transfermarkt --teams ARG,BRA --limit 5
    python -m wc.scrapers.transfermarkt --teams-only    # team metadata only
    python -m wc.scrapers.transfermarkt --resume        # skip already-scraped profiles
"""

import argparse
import asyncio
import re

from playwright.async_api import async_playwright

from config.settings import (
    TM_BASE_URL,
    TM_PAGE_DELAY,
    TM_HEADLESS,
    USER_AGENT,
)
from db.client import supabase
from utils.helpers import parse_dob_age, parse_market_value, safe_text
from utils.logger import get_logger
from wc.wc_teams import WC_TEAMS_2026

logger = get_logger("wc.scrapers.transfermarkt")

VEREIN_RE = re.compile(r"/verein/(\d+)")


# ─── CONSENT GATE (ported from harvest_team_ids.py) ─────

async def accept_consent(page) -> None:
    """Dismiss the Sourcepoint consent modal (fresh contexts get gated)."""
    frame = page.frame_locator("iframe[id^='sp_message_iframe']")
    for sel in ("button[title='Accept & continue']", "button:has-text('Accept')",
                "button:has-text('Akzeptieren')"):
        try:
            loc = frame.locator(sel).first
            await loc.wait_for(state="visible", timeout=4000)
            await loc.click(timeout=4000)
            await page.wait_for_timeout(2000)
            logger.info(f"consent: accepted via {sel!r}")
            return
        except Exception:
            continue
    logger.info("consent: no modal (already accepted or absent)")


# ─── TEAM URL BUILDER (from frozen WC_TEAMS_2026) ───────

def get_team_urls(only: set[str] | None = None) -> list[dict]:
    """Build national-team squad URLs from the frozen constant.

    `only` = optional set of FIFA codes to keep (smoke-test subset).
    The verein_id drives the page; the German slug is cosmetic.
    """
    teams = []
    for t in WC_TEAMS_2026:
        if only and t["fifa_code"] not in only:
            continue
        url = f"{TM_BASE_URL}/{t['slug']}/startseite/verein/{t['verein_id']}"
        teams.append({**t, "url": url})
    logger.info(f"Loaded {len(teams)} national teams"
                + (f" (filtered to {sorted(only)})" if only else ""))
    return teams


# ─── SQUAD PAGE → PLAYER LIST (ported from EPL) ─────────

async def get_squad_players(page, team: dict) -> list[dict]:
    """Visit a national team's squad page and extract basic player info."""
    await page.goto(team["url"], wait_until="domcontentloaded", timeout=60000)
    await accept_consent(page)
    await asyncio.sleep(TM_PAGE_DELAY)

    rows = await page.locator("table.items > tbody > tr").all()
    players: list[dict] = []
    seen: set[str] = set()

    for row in rows:
        try:
            link = row.locator("td.hauptlink a").first
            if await link.count() == 0:
                continue

            href = await link.get_attribute("href")
            if not href or "profil/spieler" not in href:
                continue

            player_id_tm = href.split("/")[-1]
            if player_id_tm in seen:        # squad tables repeat the link cell
                continue
            seen.add(player_id_tm)

            name_tm = (await link.inner_text()).strip()

            pos_locator = row.locator("table.inline-table tr:nth-child(2) td")
            position_tm = await safe_text(pos_locator, default=None)

            value_locator = row.locator("td.rechts.hauptlink")
            market_value_tm = parse_market_value(await safe_text(value_locator))

            # squad shirt number (TM '.rn_nummer'); often blank for national call-ups
            shirt_txt = await safe_text(row.locator(".rn_nummer").first, default=None)
            shirt_number = int(shirt_txt) if shirt_txt and shirt_txt.strip().isdigit() else None

            players.append({
                "player_id_tm": player_id_tm,
                "name_tm": name_tm,
                "position_tm": position_tm,
                "market_value_tm": market_value_tm,
                "shirt_number": shirt_number,
                "club_id_tm": team["verein_id"],   # = national-team verein_id
                "profile_path": href,
            })
        except Exception as e:
            logger.warning(f"Row parse error: {e}")
            continue

    return players


# ─── PROFILE → BIO + CAPS/GOALS + TROPHIES (one visit) ──

async def _extract_caps_goals(page, verein_id: str) -> tuple[int | None, int | None]:
    """Senior caps/goals from <tm-player-national-team-career>, matched by
    verein_id (skips Olympic/U-team rows automatically)."""
    comp = page.locator("tm-player-national-team-career").first
    if await comp.count() == 0:
        return None, None
    # The component is a Svelte custom element far down the page; it hydrates
    # its .int-career__grid rows ASYNCHRONOUSLY after being scrolled into view
    # (a 400ms wait is too short — confirmed via _diag_caps). Scroll, then wait
    # for the first row to actually attach before reading.
    try:
        await comp.scroll_into_view_if_needed()
    except Exception:
        pass
    grids = comp.locator(".int-career__grid")
    try:
        await grids.first.wait_for(state="attached", timeout=8000)
        await page.wait_for_timeout(300)   # let sibling cells in the row render
    except Exception:
        logger.warning("caps/goals: int-career__grid rows never rendered")
        return None, None

    for row in await grids.all():
        team_a = row.locator(".int-career__team a[href*='/verein/']").first
        if await team_a.count() == 0:
            continue
        m = VEREIN_RE.search(await team_a.get_attribute("href") or "")
        if not m or m.group(1) != str(verein_id):
            continue
        caps = await _int_in(row.locator(".int-career__matches").first)
        goals = await _int_in(row.locator(".int-career__goals").first)
        # TM leaves the goals cell blank (no <a>) for players who've never
        # scored. Senior row matched + caps parsed => that blank means 0 goals,
        # NOT unknown. Only infer 0 when we actually located the senior row.
        if caps is not None and goals is None:
            goals = 0
        return caps, goals
    return None, None


async def _extract_trophies(page) -> list[dict] | None:
    """Headline trophy cabinet from the profile data-header.
    Returns [{title, count, badge_url}] or None if the section is absent."""
    cab = page.locator(".data-header__badge-container").first
    if await cab.count() == 0:
        return None

    trophies: list[dict] = []
    for a in await cab.locator("a.data-header__success-data").all():
        num = a.locator(".data-header__success-number").first
        if await num.count() == 0:
            continue   # the trailing "All titles & victories" aggregate link
        title = (await a.get_attribute("title") or "").strip()
        if not title:
            continue
        count = await _int_in(num)
        img = a.locator("img").first
        badge_url = (await img.get_attribute("src")) if await img.count() else None
        if badge_url:
            badge_url = badge_url.replace("//images", "/images")  # collapse stray //
        trophies.append({"title": title, "count": count, "badge_url": badge_url})
    return trophies


async def _int_in(locator) -> int | None:
    """Read a locator's text and pull the first integer out of it."""
    try:
        if await locator.count() == 0:
            return None
        txt = (await locator.inner_text()).strip()
        digits = re.sub(r"[^\d]", "", txt)
        return int(digits) if digits else None
    except Exception:
        return None


async def _goto_with_retry(page, url: str, attempts: int = 3) -> bool:
    """Navigate with escalating backoff so ONE transient WARP/DNS blip
    (ERR_NAME_NOT_RESOLVED) or a "navigation interrupted by another navigation"
    pile-up doesn't cascade through the rest of the squad. Returns True on a
    successful load, False if every attempt failed."""
    for attempt in range(1, attempts + 1):
        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=30000)
            return True
        except Exception as e:
            wait = attempt * 3  # 3s, 6s, 9s
            logger.warning(
                f"goto attempt {attempt}/{attempts} failed for {url}: {e}"
                + (f" — retrying in {wait}s" if attempt < attempts else " — giving up")
            )
            if attempt < attempts:
                await asyncio.sleep(wait)
    return False


async def enrich_from_profile(page, player: dict, verein_id: str) -> dict:
    """Visit a player's profile → DOB/age/height/citizenship/current-international
    (bio info-table) + senior caps/goals + headline trophy cabinet."""
    profile_url = f"{TM_BASE_URL}{player['profile_path']}"
    try:
        if not await _goto_with_retry(page, profile_url):
            # Leave dob_tm unset so --resume re-attempts this player next run.
            logger.warning(f"Profile unreachable for {player['name_tm']} — will retry on --resume")
            return player
        await accept_consent(page)
        await asyncio.sleep(TM_PAGE_DELAY)

        # Bio info-table (ported from EPL)
        items = await page.locator(".info-table__content").all()
        texts = [(await i.inner_text()).strip() if i else "" for i in items]
        for idx, text in enumerate(texts):
            nxt = texts[idx + 1] if idx + 1 < len(texts) else None
            if not nxt:
                continue
            if "Date of birth" in text:
                dob, age = parse_dob_age(nxt)
                player["dob_tm"] = dob
                player["age_tm"] = age
            elif text.startswith("Height"):
                player["height_tm"] = nxt
            elif text.startswith("Citizenship"):
                player["citizenship_tm"] = nxt
            elif text.startswith("Current international"):
                player["current_international_tm"] = nxt

        caps, goals = await _extract_caps_goals(page, verein_id)
        player["international_caps_tm"] = caps
        player["international_goals_tm"] = goals
        player["trophies_tm"] = await _extract_trophies(page)

    except Exception as e:
        logger.warning(f"Profile error for {player['name_tm']}: {e}")

    return player


# ─── SUPABASE WRITES (idempotent upsert) ────────────────

def store_teams(teams: list[dict]) -> int:
    rows = [
        {
            "club_id_tm": t["verein_id"],
            "name_tm": t["country"],
            "league_tm": "World Cup 2026",
            "country_tm": t["country"],
        }
        for t in teams
    ]
    if rows:
        supabase.table("wc_raw_transfermarkt_teams").upsert(
            rows, on_conflict="club_id_tm"
        ).execute()
    return len(rows)


def store_players(players: list[dict]) -> int:
    rows = []
    for p in players:
        rows.append({
            "player_id_tm": p["player_id_tm"],
            "name_tm": p["name_tm"],
            "dob_tm": p.get("dob_tm"),
            "age_tm": p.get("age_tm"),
            "market_value_tm": p.get("market_value_tm"),
            "position_tm": p.get("position_tm"),
            "club_id_tm": p.get("club_id_tm"),
            "citizenship_tm": p.get("citizenship_tm"),
            "current_international_tm": p.get("current_international_tm"),
            "height_tm": p.get("height_tm"),
            "international_caps_tm": p.get("international_caps_tm"),
            "international_goals_tm": p.get("international_goals_tm"),
            "trophies_tm": p.get("trophies_tm"),
        })
    if rows:
        supabase.table("wc_raw_transfermarkt_players").upsert(
            rows, on_conflict="player_id_tm"
        ).execute()
    return len(rows)


def _get_already_scraped() -> set[str]:
    """Player IDs already SUCCESSFULLY enriched (resume support).

    A player counts as "done" only if dob_tm is populated. Players upserted
    with a null dob_tm were caught by a transient navigation failure (their
    profile never loaded), so we deliberately leave them OUT of this set and
    re-attempt them on the next --resume run."""
    done: set[str] = set()
    start = 0
    page_size = 1000
    while True:
        resp = (supabase.table("wc_raw_transfermarkt_players")
                .select("player_id_tm")
                .not_.is_("dob_tm", "null")
                .range(start, start + page_size - 1)
                .execute())
        batch = resp.data or []
        done.update(r["player_id_tm"] for r in batch)
        if len(batch) < page_size:
            break
        start += page_size
    return done


async def _store_with_retry(store_fn, payload, label: str, attempts: int = 4) -> int:
    """Wrap a (synchronous) Supabase write so a transient DNS/network blip
    (e.g. WARP dropping for a second → getaddrinfo failed) retries instead of
    bubbling up and killing the entire 48-team run. Returns rows saved, or 0 if
    every attempt failed (the team's players stay null-dob, so --resume re-does)."""
    for attempt in range(1, attempts + 1):
        try:
            return store_fn(payload)
        except Exception as e:
            wait = attempt * 5  # 5s, 10s, 15s
            logger.warning(
                f"DB write [{label}] attempt {attempt}/{attempts} failed: {e}"
                + (f" — retrying in {wait}s" if attempt < attempts else " — giving up")
            )
            if attempt < attempts:
                await asyncio.sleep(wait)
    return 0


def store_squad_snapshot(verein_id: str, players: list[dict]) -> int:
    """Replace one team's CURRENT squad membership (delete team's rows + insert),
    so wc_raw_transfermarkt_squad mirrors exactly who is on the squad page now."""
    supabase.table("wc_raw_transfermarkt_squad").delete().eq(
        "verein_id", str(verein_id)).execute()
    rows = [{"verein_id": str(verein_id), "player_id_tm": p["player_id_tm"],
             "shirt_number": p.get("shirt_number")} for p in players]
    if rows:
        supabase.table("wc_raw_transfermarkt_squad").insert(rows).execute()
    return len(rows)


# ─── MAIN ───────────────────────────────────────────────

async def main(only: set[str] | None = None, teams_only: bool = False,
               limit: int | None = None, resume: bool = False,
               snapshot: bool = False):
    logger.info("=" * 60)
    logger.info("  WC 2026 SCRAPER — Transfermarkt (national squads)")
    logger.info("=" * 60)

    teams = get_team_urls(only)
    if not teams:
        logger.error(f"No teams matched filter {only!r} — check FIFA codes.")
        return

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=TM_HEADLESS)
        context = await browser.new_context(user_agent=USER_AGENT, locale="en-US")
        page = await context.new_page()

        try:
            if snapshot:
                # LIGHT pass: read squad PAGES only (no profile visits) to record the
                # CURRENT call-up + shirt numbers -> wc_raw_transfermarkt_squad. The
                # squad page reflects the live squad, unlike the additive players table.
                total = 0
                for tidx, team in enumerate(teams):
                    try:
                        players = await get_squad_players(page, team)
                    except Exception as e:
                        logger.error(f"[{tidx+1}/{len(teams)}] {team['country']}: squad page failed: {e} — skipping")
                        continue
                    n = store_squad_snapshot(team["verein_id"], players)
                    shirts = sum(1 for pl in players if pl.get("shirt_number") is not None)
                    total += n
                    logger.info(f"[{tidx+1}/{len(teams)}] {team['country']}: {n} squad members ({shirts} with shirt #)")
                    await asyncio.sleep(TM_PAGE_DELAY)
                logger.info("=" * 60)
                logger.info(f"  DONE (snapshot) — {total} squad rows across {len(teams)} teams")
                logger.info("=" * 60)
                return

            teams_saved = await _store_with_retry(store_teams, teams, "teams")
            logger.info(f"Saved {teams_saved} teams to wc_raw_transfermarkt_teams")

            if teams_only:
                logger.info(f"DONE (teams-only) — {teams_saved} teams saved")
                return

            already = _get_already_scraped() if resume else set()
            if resume:
                logger.info(f"Resume: {len(already)} players already scraped")

            total_saved = 0
            for tidx, team in enumerate(teams):
                logger.info(f"[{tidx+1}/{len(teams)}] {team['country']} "
                            f"(verein_id {team['verein_id']}, group {team['group']})")
                try:
                    players = await get_squad_players(page, team)
                except Exception as e:
                    logger.error(f"   Squad page failed for {team['country']}: {e} — skipping")
                    continue

                if not players:
                    logger.warning(f"   No players found for {team['country']} — skipping")
                    continue

                if limit:
                    players = players[:limit]
                logger.info(f"   Found {len(players)} players. Visiting profiles...")

                try:
                    to_store = await _process_team_players(
                        page, team, players, already, resume)
                except Exception as e:
                    # Defensive: an unexpected error on ONE team must never kill the
                    # whole run (teams 35–48 were lost this way). Log and move on;
                    # --resume re-attempts any unsaved players next time.
                    logger.error(f"   Unexpected error processing {team['country']}: {e} — skipping to next team")
                    continue

                saved = await _store_with_retry(store_players, to_store, team["country"])
                total_saved += saved
                logger.info(f"   Saved {saved} players to wc_raw_transfermarkt_players")

            logger.info("=" * 60)
            logger.info(f"  DONE — {total_saved} total players saved")
            logger.info("=" * 60)

        except Exception as e:
            logger.error(f"Critical error: {e}")
        finally:
            await browser.close()


async def _process_team_players(page, team, players, already, resume) -> list[dict]:
    """Visit each squad member's profile and return the enriched dicts to store."""
    to_store: list[dict] = []
    for pidx, player in enumerate(players):
        if resume and player["player_id_tm"] in already:
            # Skip the profile visit AND the upsert — re-upserting this bare squad
            # dict would clobber the player's good DB row (dob/caps/trophies) with NULLs.
            logger.info(f"      [{pidx+1}/{len(players)}] {player['name_tm']}  (skip — already scraped)")
            continue

        player = await enrich_from_profile(page, player, team["verein_id"])
        # TM's info-table omits "Current international" for some players (e.g. Messi).
        # We know the nation from the squad we scraped them from, so fall back to that
        # rather than leaving it NULL.
        if not player.get("current_international_tm"):
            player["current_international_tm"] = team["country"]

        caps = player.get("international_caps_tm")
        goals = player.get("international_goals_tm")
        troph = player.get("trophies_tm")
        caps_str = f"{caps}/{goals}" if caps is not None else "—/—"
        troph_str = str(len(troph)) if troph else ("0" if troph == [] else "—")
        logger.info(
            f"      [{pidx+1}/{len(players)}] {player['name_tm']}  "
            f"[DOB:{'+' if player.get('dob_tm') else '-'} "
            f"INTL:{'+' if player.get('current_international_tm') else '-'} "
            f"caps:{caps_str} trophies:{troph_str}]"
        )
        to_store.append(player)
    return to_store


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="WC 2026 Transfermarkt Scraper")
    parser.add_argument("--teams", type=str, default=None,
                        help="Comma-separated FIFA codes to scrape (e.g. ARG,BRA). Default: all 48.")
    parser.add_argument("--teams-only", action="store_true",
                        help="Only store team metadata (skip player profiles)")
    parser.add_argument("--limit", type=int, default=None,
                        help="Cap players per team (smoke-test convenience)")
    parser.add_argument("--resume", action="store_true",
                        help="Skip players already in wc_raw_transfermarkt_players")
    parser.add_argument("--snapshot", action="store_true",
                        help="LIGHT pass: record current squad membership + shirt "
                             "numbers to wc_raw_transfermarkt_squad (no profile visits)")
    args = parser.parse_args()

    only = {c.strip().upper() for c in args.teams.split(",")} if args.teams else None
    asyncio.run(main(only=only, teams_only=args.teams_only,
                     limit=args.limit, resume=args.resume, snapshot=args.snapshot))
