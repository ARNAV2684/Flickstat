"""
Lens Data Platform — Script 1: Transfermarkt Scraper
=====================================================
Target:  Squad + player identity for any competition in the registry
Output:  raw_transfermarkt_players + raw_transfermarkt_teams
Method:  Playwright (async) — competition page -> club pages -> player profiles

Usage:
    python -m scrapers.transfermarkt --competition EPL
    python -m scrapers.transfermarkt --competition LALIGA --season 2026
    python -m scrapers.transfermarkt --competition EPL --squads-only   # transfer refresh
    python -m scrapers.transfermarkt --competition EPL --teams-only
    python -m scrapers.transfermarkt --competition LALIGA --discover-only
    python -m scrapers.transfermarkt --verify-discovery      # self-test, no DB writes

Requires:
    pip install -r requirements.txt
    playwright install chromium
"""

import argparse
import asyncio
import re
from datetime import datetime, timezone
from playwright.async_api import async_playwright

from config.settings import (
    TM_BASE_URL,
    TM_PAGE_DELAY,
    TM_HEADLESS,
    USER_AGENT,
    DEFAULT_SEASON_START_YEAR,
    competition,
    tm_competition_url,
)
from db.client import supabase
from utils.helpers import (parse_dob_age, parse_market_value, parse_tm_date,
                           safe_text)
from utils.logger import get_logger

logger = get_logger("scrapers.transfermarkt")


# ─── HELPERS ────────────────────────────────────────────

def extract_club_id_from_url(club_url: str) -> str | None:
    """Extract the TM club ID from a club URL.
    Example: .../verein/11/saison_id/2024 -> '11'
    """
    match = re.search(r"/verein/(\d+)", club_url)
    return match.group(1) if match else None


# A club link on a TM competition page looks like:
#   /fc-barcelona/startseite/verein/131/saison_id/2026
# Slug and id are captured from the SAME href in one match — which is the
# whole point (see discover_clubs).
CLUB_HREF_RE = re.compile(r"^/([^/]+)/startseite/verein/(\d+)")


def club_squad_url(slug: str, club_id: str, season_start_year: int) -> str:
    return f"{TM_BASE_URL}/{slug}/startseite/verein/{club_id}/saison_id/{season_start_year}"


async def accept_consent(page) -> None:
    """Dismiss Transfermarkt's Sourcepoint consent modal.

    Ported from wc/scrapers/transfermarkt.py, where it's proven against the
    same site. This scraper never needed it before: club discovery was
    hardcoded, so it went straight to squad pages with a human watching
    (TM_HEADLESS = False) to dismiss anything that appeared. Discovery loads
    the competition page first, and a fresh context gets gated there — so
    the modal has to be handled in code.
    """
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


# ─── PHASE 1: DISCOVER CLUBS FROM THE COMPETITION PAGE ──

async def discover_clubs(page, competition_code: str,
                          season_start_year: int) -> list[dict]:
    """Read the competition page and return its clubs.

    Why this is safe where the original wasn't (TM-001):

    The old version collected every `td.hauptlink a` on the page into one
    flat list and deduped by club_id. Rows contain several anchors, so the
    first link seen for a given club_id could come from a different row's
    context — which is how eight clubs ended up rotated into each other.
    The name came from one place and the id from another, and nothing tied
    them together.

    Here, both the slug and the club_id are parsed out of a SINGLE href, in
    a single regex match, scoped to one row. There is no pairing step, so
    there is nothing to desync: if the href is right, both fields are right,
    and if it's wrong we skip the row entirely. Dedup happens only after
    the id has been derived from the href it belongs to.
    """
    url = tm_competition_url(competition_code, season_start_year)
    logger.info(f"Discovering clubs: {url}")
    await page.goto(url, wait_until="domcontentloaded", timeout=60000)
    await accept_consent(page)
    await asyncio.sleep(TM_PAGE_DELAY)

    rows = await page.locator("table.items > tbody > tr").all()
    clubs: list[dict] = []
    seen: set[str] = set()

    for row in rows:
        try:
            # Scan this row's anchors only. Don't assume which cell holds
            # the club link — TM's column layout differs between domestic
            # league and cup competition pages.
            anchors = await row.locator("a").all()
            for a in anchors:
                href = await a.get_attribute("href")
                if not href:
                    continue
                m = CLUB_HREF_RE.match(href)
                if not m:
                    continue

                slug, club_id = m.group(1), m.group(2)
                if club_id in seen:
                    break          # already have this club — next row

                # Prefer the anchor's title (TM puts the full club name
                # there); inner_text is empty for crest-image links.
                name = (await a.get_attribute("title")) or ""
                name = name.strip() or (await a.inner_text()).strip()
                if not name:
                    continue

                seen.add(club_id)
                clubs.append({
                    "club_id": club_id,
                    "club_name": name,
                    "slug": slug,
                    "url": club_squad_url(slug, club_id, season_start_year),
                })
                break

        except Exception as e:
            logger.warning(f"Club row parse error: {e}")
            continue

    logger.info(f"Discovered {len(clubs)} clubs for {competition_code}")
    return clubs


def _norm_club_name(name: str) -> str:
    """Loose club-name key. Transfermarkt renders the same club with varying
    affixes across pages ('Arsenal' / 'Arsenal FC', 'AFC Bournemouth' /
    'Bournemouth'), so compare on the distinctive part only."""
    s = re.sub(r"[^a-z0-9 ]", " ", name.lower())
    drop = {"fc", "afc", "cf", "sc", "ac", "club", "united", "city", "and", "the"}
    return " ".join(w for w in s.split() if w not in drop).strip()


async def verify_discovery(page, competition_code: str,
                            season_start_year: int) -> bool:
    """Cross-check every discovered club against Transfermarkt itself.

    For each club, navigate to the club profile BY ID ONLY
    (/x/startseite/verein/<id>) and confirm the page Transfermarkt serves is
    the club discovery paired that id with. Two independent code paths — a
    league-table parse versus a direct id lookup — so agreement is real
    evidence, not the parser marking its own homework.

    This replaced a static known-good fixture. The fixture was the previous
    hardcoded club list, and it turned out to encode the TM-001 club-id
    corruption itself: it claimed 405 = Crystal Palace where Transfermarkt
    says 405 = Aston Villa. Checking against live Transfermarkt has no such
    problem, and works for leagues we have no fixture for.

    Touches no database.
    """
    logger.info(f"Verifying discovery for {competition_code} {season_start_year}...")
    found = await discover_clubs(page, competition_code, season_start_year)
    if not found:
        logger.error("  FAIL — discovery returned no clubs")
        return False

    async def probe_title(club_id: str) -> str:
        """Club name Transfermarkt serves for this id alone. Empty string
        means the probe didn't land (rate limit / block), NOT a wrong club —
        the two must not be conflated."""
        # Deliberately a junk slug: we're testing what the ID alone resolves
        # to. Transfermarkt honours the slug when it's present, which is
        # exactly how the original id/name drift stayed hidden.
        probe = f"{TM_BASE_URL}/x/startseite/verein/{club_id}"
        for attempt in range(3):
            try:
                await page.goto(probe, wait_until="domcontentloaded", timeout=45000)
                await asyncio.sleep(TM_PAGE_DELAY)
                title = (await page.title()).split("|")[0].split("-")[0].strip()
                if title:
                    return title
            except Exception:
                pass
            # Empty title in a run of otherwise-fine probes is TM throttling.
            # Back off progressively rather than reporting a false mismatch.
            await asyncio.sleep(5 * (attempt + 1))
        return ""

    mismatches: list[str] = []
    inconclusive: list[str] = []

    for i, c in enumerate(found):
        title = await probe_title(c["club_id"])
        label = f"  [{i+1}/{len(found)}] "

        if not title:
            logger.warning(f"{label}?? {c['club_id']:>6}  {c['club_name']} "
                            f"— could not reach club page (rate limited?)")
            inconclusive.append(f"{c['club_id']} ({c['club_name']})")
            continue

        a, b = _norm_club_name(c["club_name"]), _norm_club_name(title)
        if a and b and (a in b or b in a):
            logger.info(f"{label}ok  {c['club_id']:>6}  {c['club_name']}")
        else:
            logger.error(f"{label}MISMATCH  {c['club_id']:>6}  "
                          f"discovery said {c['club_name']!r}, id resolves to {title!r}")
            mismatches.append(f"{c['club_id']}: {c['club_name']!r} vs {title!r}")

    verified = len(found) - len(mismatches) - len(inconclusive)

    if mismatches:
        logger.error(f"  FAIL — {len(mismatches)} club(s) mispaired, "
                      f"{verified} verified, {len(inconclusive)} unreachable")
        return False

    if inconclusive:
        # Nothing was wrong; some clubs just couldn't be reached. Report it
        # honestly instead of claiming a clean pass or a false failure.
        logger.warning(f"  PARTIAL — {verified}/{len(found)} verified, no mismatches. "
                        f"Unreachable: {', '.join(inconclusive)}")
        logger.warning("  Re-run to check the remainder before trusting a new league.")
        return False

    logger.info(f"  PASS — all {len(found)} clubs verified against Transfermarkt")
    return True


# ─── PHASE 2: GET PLAYER LIST FROM CLUB SQUAD PAGE ─────

async def get_squad_players(page, club: dict) -> list[dict]:
    """Visit a club's squad page and extract basic player info."""
    await page.goto(club["url"], wait_until="domcontentloaded", timeout=60000)
    await asyncio.sleep(TM_PAGE_DELAY)

    rows = await page.locator("table.items > tbody > tr").all()
    players = []

    for row in rows:
        try:
            link = row.locator("td.hauptlink a").first
            if await link.count() == 0:
                continue

            href = await link.get_attribute("href")
            if not href or "profil/spieler" not in href:
                continue

            player_id_tm = href.split("/")[-1]
            name_tm = (await link.inner_text()).strip()

            pos_locator = row.locator("table.inline-table tr:nth-child(2) td")
            position_tm = await safe_text(pos_locator, default=None)

            value_locator = row.locator("td.rechts.hauptlink")
            market_value_tm = parse_market_value(await safe_text(value_locator))

            players.append({
                "player_id_tm": player_id_tm,
                "name_tm": name_tm,
                "position_tm": position_tm,
                "market_value_tm": market_value_tm,
                "club_id_tm": club["club_id"],
                "profile_path": href,
            })

        except Exception as e:
            logger.warning(f"Row parse error: {e}")
            continue

    return players


# ─── PHASE 3: GET DETAILED DATA FROM PLAYER PROFILE ────

async def enrich_from_profile(page, player: dict) -> dict:
    """Visit a player's profile page and extract DOB, age, height,
    citizenship, current international team and contract expiry."""
    profile_url = f"{TM_BASE_URL}{player['profile_path']}"

    try:
        await page.goto(profile_url, wait_until="domcontentloaded", timeout=30000)
        await asyncio.sleep(TM_PAGE_DELAY)

        items = await page.locator(".info-table__content").all()
        texts = []
        for item in items:
            t = await item.inner_text()
            texts.append(t.strip() if t else "")

        for i, text in enumerate(texts):
            next_val = texts[i + 1] if i + 1 < len(texts) else None

            if "Date of birth" in text and next_val:
                dob, age = parse_dob_age(next_val)
                player["dob_tm"] = dob
                player["age_tm"] = age

            elif text.startswith("Height") and next_val:
                player["height_tm"] = next_val

            elif text.startswith("Citizenship") and next_val:
                player["citizenship_tm"] = next_val

            elif text.startswith("Current international") and next_val:
                player["current_international_tm"] = next_val

            # Contract expiry. Unlike the rest of this block, this is NOT
            # biographical — it changes on every renewal — so it does not
            # belong with the fields a squad refresh is allowed to skip.
            # See CONTRACT_FIELDS in the store layer.
            elif text.startswith("Contract expires") and next_val:
                player["contract_expires_tm"] = parse_tm_date(next_val)

    except Exception as e:
        logger.warning(f"Profile error for {player['name_tm']}: {e}")

    return player


# ─── PHASE 4: STORE IN SUPABASE ────────────────────────

def store_teams(clubs: list[dict], competition_code: str,
                season_start_year: int) -> int:
    """Upsert clubs into raw_transfermarkt_teams, keyed by competition-season.

    League and country come from the competition registry rather than
    EPL-shaped defaults. country is None for continental competitions —
    UCL clubs span many countries, so it can't be derived from the
    competition itself.

    The competition-season is part of the key, not decoration. Keying on
    club_id_tm alone meant a relegated club's row survived into the next
    season's lookup: after the 2026/27 discovery ran, Wolves, Burnley and
    West Ham were still in the table under their 2025/26 pairings, where the
    player resolver read them as current. Each season now owns its own club
    list, and a club that leaves simply isn't in it.

    scraped_at is written explicitly. It used to be omitted, so an upsert
    conflict kept the previous run's timestamp and a freshly re-discovered
    club still read as months old — which made the table look stale when it
    wasn't, and cost real time to untangle.
    """
    comp = competition(competition_code)
    now = datetime.now(timezone.utc).isoformat()
    rows = [
        {
            "club_id_tm": c["club_id"],
            "name_tm": c["club_name"],
            "league_tm": comp["name"],
            "country_tm": comp.get("country"),
            "competition_code": competition_code,
            "season_start_year": season_start_year,
            "scraped_at": now,
        }
        for c in clubs
    ]
    if rows:
        supabase.table("raw_transfermarkt_teams").upsert(
            rows, on_conflict="club_id_tm,competition_code,season_start_year"
        ).execute()
    return len(rows)


# Fields available from a club's squad page alone — these are what change
# when a player transfers.
SQUAD_FIELDS = ("player_id_tm", "name_tm", "market_value_tm",
                "position_tm", "club_id_tm")

# Fields that require visiting the player's own profile page. Biographical,
# so they effectively never change once captured — which is exactly why a
# squad refresh can skip them.
PROFILE_FIELDS = ("dob_tm", "age_tm", "citizenship_tm",
                  "current_international_tm", "height_tm",
                  "contract_expires_tm")

# Contract expiry is the exception to the sentence above, and it is worth
# stating plainly: it is NOT biographical. It changes whenever a player signs
# an extension, and it is only readable from the profile page — which a
# squad refresh deliberately skips for players it already knows.
#
# So a --squads-only run keeps contract data frozen at whatever it was when
# the player was first seen. New signings get it (they are new, so their
# profile IS visited); everyone else needs a full run to refresh it.
# Anything presenting contract data should be honest about that staleness
# rather than implying it is live.
CONTRACT_FIELDS = ("contract_expires_tm",)


def store_players(players: list[dict], competition_code: str,
                  season_start_year: int, include_profile: bool = True) -> int:
    """Upsert players into raw_transfermarkt_players.

    include_profile=False writes ONLY the squad-page fields. This matters:
    an upsert built with p.get() for every column would send
    dob_tm=None/height_tm=None for a player we deliberately didn't
    re-enrich, and PostgREST puts every supplied column in the ON CONFLICT
    DO UPDATE SET — so a squad refresh would wipe the biographical data it
    was trying to preserve. Omitting the columns leaves them untouched.

    Every write stamps the competition-season the player was SEEN in, and
    refreshes scraped_at. This table is a current-state snapshot with one
    row per player and no history, so without that stamp there is no way to
    ask "is this row still true?" — and a player who left is
    indistinguishable from one who stayed.

    That gap is what let the resolver invent transfers. Wolves were
    relegated, so the 2026/27 scrape never revisited them; their players
    kept the club_id the previous run wrote, which under the old hardcoded
    club list was 762. 762 is genuinely Newcastle United, so 21 Wolves
    players were read as having signed for Newcastle. Nothing in the row
    said "this was true in March" — so nothing could object.

    Downstream, absence of the current stamp means DEPARTED, and a departed
    player keeps their last known club. It must never be read as a move to
    whichever club now owns their stale club_id_tm.
    """
    fields = SQUAD_FIELDS + (PROFILE_FIELDS if include_profile else ())
    now = datetime.now(timezone.utc).isoformat()
    rows = [
        {
            **{f: p.get(f) for f in fields},
            "last_seen_competition_code": competition_code,
            "last_seen_season_year": season_start_year,
            "scraped_at": now,
        }
        for p in players
    ]

    if rows:
        supabase.table("raw_transfermarkt_players").upsert(
            rows, on_conflict="player_id_tm"
        ).execute()

    return len(rows)


def existing_player_ids() -> set[str]:
    """player_id_tm values already stored, so a squad refresh can tell a
    genuinely new signing from someone we already have biography for."""
    ids: set[str] = set()
    offset = 0
    while True:
        res = (supabase.table("raw_transfermarkt_players")
               .select("player_id_tm")
               .range(offset, offset + 999)
               .execute())
        if not res.data:
            break
        ids.update(str(r["player_id_tm"]) for r in res.data)
        if len(res.data) < 1000:
            break
        offset += 1000
    return ids


# ─── MAIN PIPELINE ─────────────────────────────────────

async def main(competition_code: str = "EPL",
               season_start_year: int = DEFAULT_SEASON_START_YEAR,
               teams_only: bool = False,
               discover_only: bool = False,
               verify: bool = False,
               squads_only: bool = False):
    comp = competition(competition_code) if not verify else None

    logger.info("=" * 60)
    if verify:
        logger.info("  LENS SCRAPER — Transfermarkt (discovery self-test)")
    else:
        logger.info(f"  LENS SCRAPER — Transfermarkt ({comp['name']} {season_start_year}/"
                     f"{str(season_start_year + 1)[-2:]})")
    logger.info("=" * 60)

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=TM_HEADLESS)
        context = await browser.new_context(user_agent=USER_AGENT)
        page = await context.new_page()

        try:
            # Self-test mode: prove the rewritten discovery reproduces the
            # hand-verified EPL 2025/26 list. No database writes.
            if verify:
                ok = await verify_discovery(page, competition_code, season_start_year)
                logger.info("=" * 60)
                return 0 if ok else 1

            # Phase 1: discover clubs from the competition page
            clubs = await discover_clubs(page, competition_code, season_start_year)
            if not clubs:
                logger.error("No clubs discovered — aborting before any DB write.")
                return 1

            # Discovery preview: print what we found and stop. Worth running
            # once per new competition before committing to a multi-hour
            # scrape, given TM-001's history.
            if discover_only:
                logger.info("-" * 60)
                for c in clubs:
                    logger.info(f"  {c['club_id']:>6}  {c['club_name']:<32} {c['slug']}")
                logger.info("-" * 60)
                logger.info(f"  {len(clubs)} clubs — no data written (--discover-only)")
                logger.info("=" * 60)
                return 0

            # Always store team metadata
            teams_saved = store_teams(clubs, competition_code, season_start_year)
            logger.info(f"Saved {teams_saved} teams to raw_transfermarkt_teams")

            if teams_only:
                logger.info("=" * 60)
                logger.info(f"  DONE (teams-only) — {teams_saved} teams saved")
                # raw_transfermarkt_teams now holds this run's club ids while
                # raw_transfermarkt_players still holds the previous run's.
                # The player resolver reads team names from the former and
                # club ids from the latter, so running it against this state
                # would mislabel squads. Only an issue if the two runs
                # disagree on ids — which is exactly the case right after the
                # discovery fix.
                logger.warning("  teams-only leaves teams/players out of step — "
                                "run a full scrape before the player resolver.")
                logger.info("=" * 60)
                return 0

            total_saved = 0
            known_ids: set[str] = set()
            new_signings = 0

            if squads_only:
                known_ids = existing_player_ids()
                logger.info(f"Squad refresh: {len(known_ids)} players already known — "
                            f"profiles will be visited only for new signings")

            # Clubs we failed to read at all. Tracked because a player COUNT
            # cannot reveal a missing club: 410 players looks perfectly
            # healthy whether 20 clubs were read or 17.
            skipped_clubs: list[str] = []

            # Phase 2+3: For each club, scrape squad + profiles
            for idx, club in enumerate(clubs):
                logger.info(
                    f"[{idx+1}/{len(clubs)}] {club['club_name']} (ID: {club['club_id']})"
                )

                try:
                    players = await get_squad_players(page, club)
                except Exception as e:
                    logger.error(f"   Squad page failed for {club['club_name']}: {e} — skipping club")
                    skipped_clubs.append(club["club_name"])
                    continue

                if not players:
                    logger.warning(f"   No players found for {club['club_name']} — skipping")
                    skipped_clubs.append(club["club_name"])
                    continue

                # A squad refresh only needs to know WHERE each player is now,
                # which the squad page already told us. Biography (DOB, height,
                # nationality) doesn't change, so re-visiting ~25 profile pages
                # per club to re-read it is the entire cost of a full scrape
                # for no new information. Only genuinely new names get enriched.
                to_enrich = ([p for p in players if p["player_id_tm"] not in known_ids]
                             if squads_only else players)

                if squads_only:
                    new_signings += len(to_enrich)
                    logger.info(f"   {len(players)} in squad, {len(to_enrich)} new "
                                f"— skipping {len(players) - len(to_enrich)} profile visits")
                else:
                    logger.info(f"   Found {len(players)} players. Visiting profiles...")

                for pidx, player in enumerate(to_enrich):
                    await enrich_from_profile(page, player)

                    dob_ok = "+" if player.get("dob_tm") else "-"
                    height_ok = "+" if player.get("height_tm") else "-"
                    intl_ok = "+" if player.get("current_international_tm") else "-"
                    logger.info(
                        f"      [{pidx+1}/{len(to_enrich)}] {player['name_tm']}  "
                        f"[DOB:{dob_ok} HT:{height_ok} INTL:{intl_ok}]"
                    )

                if squads_only:
                    # Two writes on purpose. Enriched players carry the profile
                    # columns; the rest must be written WITHOUT them, or the
                    # upsert would null out biography we chose not to re-read.
                    enriched_ids = {p["player_id_tm"] for p in to_enrich}
                    squad_only_rows = [p for p in players
                                       if p["player_id_tm"] not in enriched_ids]
                    saved = 0
                    if to_enrich:
                        saved += store_players(to_enrich, competition_code,
                                               season_start_year, include_profile=True)
                    if squad_only_rows:
                        saved += store_players(squad_only_rows, competition_code,
                                               season_start_year, include_profile=False)
                else:
                    saved = store_players(players, competition_code, season_start_year)

                total_saved += saved
                logger.info(f"   Saved {saved} players to raw_transfermarkt_players")

            logger.info("=" * 60)
            done = len(clubs) - len(skipped_clubs)
            if squads_only:
                logger.info(f"  {done}/{len(clubs)} clubs — {total_saved} players touched, "
                            f"{new_signings} new signings enriched")
                logger.info("  Run the team + player resolvers next so transfers "
                            "reach player_external_ids.")
            else:
                logger.info(f"  {done}/{len(clubs)} clubs — {total_saved} total players saved")
            logger.info("=" * 60)
            # A SKIPPED CLUB FAILS THE RUN.
            #
            # This used to log the error and still exit 0. On 2026-09-04 an
            # EPL run reported "410 total players saved" while Ipswich,
            # Coventry and Hull had all timed out and been skipped: a green
            # exit, a cheerful summary, three squads missing. Those were
            # promoted clubs whose players then failed to resolve downstream,
            # and it was only caught because somebody read the log instead of
            # the exit code. This runs from _pipeline-club.yml, where a green
            # job is the only signal anyone sees.
            #
            # Recovery is cheap once you know: --squads-only re-reads squad
            # pages and visits profiles only for players not already stored,
            # so a failed club costs minutes rather than hours.
            if skipped_clubs:
                logger.error("=" * 60)
                logger.error(f"  FAILED: {len(skipped_clubs)} club(s) skipped: "
                             f"{', '.join(skipped_clubs)}")
                logger.error("  Re-run with --squads-only to recover them.")
                logger.error("=" * 60)
                return 1

            return 0

        except Exception as e:
            logger.error(f"Critical error: {e}")
            return 1

        finally:
            await browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Transfermarkt Scraper")
    parser.add_argument("--competition", default="EPL",
                        help="Competition code from the settings registry (EPL, LALIGA, ...)")
    parser.add_argument("--season", type=int, default=DEFAULT_SEASON_START_YEAR,
                        help="Season starting year, e.g. 2026 for 2026/27")
    parser.add_argument("--teams-only", action="store_true",
                        help="Only scrape team metadata (skip player profiles)")
    parser.add_argument("--squads-only", action="store_true",
                        help="Transfer refresh: re-read squad pages, visiting profiles "
                             "only for players we don't already have. Minutes instead "
                             "of hours — run this during a transfer window.")
    parser.add_argument("--discover-only", action="store_true",
                        help="Print the discovered clubs and exit — no DB writes")
    parser.add_argument("--verify-discovery", action="store_true",
                        help="Self-test discovery against the EPL 2025/26 known-good list")
    args = parser.parse_args()
    raise SystemExit(asyncio.run(main(
        competition_code=args.competition,
        season_start_year=args.season,
        teams_only=args.teams_only,
        discover_only=args.discover_only,
        verify=args.verify_discovery,
        squads_only=args.squads_only,
    )) or 0)
