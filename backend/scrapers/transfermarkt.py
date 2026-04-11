"""
Lens Data Platform — Script 1: Transfermarkt Scraper
=====================================================
Target:  Premier League players (all clubs)
Output:  raw_transfermarkt_players + raw_transfermarkt_teams
Method:  Playwright (async) — club pages + individual player profiles

Usage:
    python -m scrapers.transfermarkt              # Full run (teams + players)
    python -m scrapers.transfermarkt --teams-only  # Just scrape team metadata

Requires:
    pip install -r requirements.txt
    playwright install chromium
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

logger = get_logger("scrapers.transfermarkt")


# ─── HARDCODED CLUB LIST (EPL 2025/26) ─────────────────
# TM club IDs are stable and never change. Hardcoding avoids the bug where
# scraping td.hauptlink links from the league page produced mismatched
# club_id ↔ squad page pairings (see knownissues.md — TM-001).
#
# To update for a new season: add/remove promoted/relegated clubs,
# verify club_id on transfermarkt.com (URL contains /verein/{club_id}/).

TM_SEASON = "2025"  # Starting year of 2025/26 season

EPL_CLUBS = [
    {"club_id": "11",   "club_name": "Arsenal",              "slug": "arsenal"},
    {"club_id": "873",  "club_name": "Aston Villa",          "slug": "aston-villa"},
    {"club_id": "931",  "club_name": "AFC Bournemouth",      "slug": "afc-bournemouth"},
    {"club_id": "1132", "club_name": "Brentford FC",         "slug": "brentford-fc"},
    {"club_id": "1237", "club_name": "Brighton & Hove Albion","slug": "brighton-hove-albion"},
    {"club_id": "543",  "club_name": "Burnley FC",           "slug": "burnley-fc"},
    {"club_id": "631",  "club_name": "Chelsea FC",           "slug": "chelsea-fc"},
    {"club_id": "405",  "club_name": "Crystal Palace",       "slug": "crystal-palace"},
    {"club_id": "29",   "club_name": "Everton FC",           "slug": "everton-fc"},
    {"club_id": "1148", "club_name": "Fulham FC",            "slug": "fulham-fc"},
    {"club_id": "399",  "club_name": "Leeds United",         "slug": "leeds-united"},
    {"club_id": "31",   "club_name": "Liverpool FC",         "slug": "liverpool-fc"},
    {"club_id": "281",  "club_name": "Manchester City",      "slug": "manchester-city"},
    {"club_id": "985",  "club_name": "Manchester United",    "slug": "manchester-united"},
    {"club_id": "989",  "club_name": "Newcastle United",     "slug": "newcastle-united"},
    {"club_id": "703",  "club_name": "Nottingham Forest",    "slug": "nottingham-forest"},
    {"club_id": "289",  "club_name": "Sunderland AFC",       "slug": "sunderland-afc"},
    {"club_id": "148",  "club_name": "Tottenham Hotspur",    "slug": "tottenham-hotspur"},
    {"club_id": "379",  "club_name": "West Ham United",      "slug": "west-ham-united"},
    {"club_id": "762",  "club_name": "Wolverhampton Wanderers","slug": "wolverhampton-wanderers"},
]


# ─── HELPERS ────────────────────────────────────────────

def extract_club_id_from_url(club_url: str) -> str | None:
    """Extract the TM club ID from a club URL.
    Example: .../verein/11/saison_id/2024 -> '11'
    """
    match = re.search(r"/verein/(\d+)", club_url)
    return match.group(1) if match else None


# ─── PHASE 1: BUILD CLUB URLS FROM HARDCODED LIST ──────

def get_club_urls() -> list[dict]:
    """Build club URL list from the hardcoded EPL_CLUBS constant.
    Returns list of: [{ 'url': str, 'club_id': str, 'club_name': str }]

    Previously this scraped td.hauptlink links from the TM league page,
    but that produced mismatched club_id/squad pairings for 8 clubs.
    Hardcoding is bulletproof since TM club IDs are permanent.
    """
    clubs = []
    for c in EPL_CLUBS:
        url = f"{TM_BASE_URL}/{c['slug']}/startseite/verein/{c['club_id']}/saison_id/{TM_SEASON}"
        clubs.append({
            "url": url,
            "club_id": c["club_id"],
            "club_name": c["club_name"],
        })
    logger.info(f"Loaded {len(clubs)} clubs from hardcoded list")
    return clubs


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
    citizenship, current international team."""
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

    except Exception as e:
        logger.warning(f"Profile error for {player['name_tm']}: {e}")

    return player


# ─── PHASE 4: STORE IN SUPABASE ────────────────────────

def store_teams(clubs: list[dict], league: str = "Premier League", country: str = "England") -> int:
    """Upsert clubs into raw_transfermarkt_teams."""
    rows = [
        {
            "club_id_tm": c["club_id"],
            "name_tm": c["club_name"],
            "league_tm": league,
            "country_tm": country,
        }
        for c in clubs
    ]
    if rows:
        supabase.table("raw_transfermarkt_teams").upsert(
            rows, on_conflict="club_id_tm"
        ).execute()
    return len(rows)


def store_players(players: list[dict]) -> int:
    """Upsert a batch of players into raw_transfermarkt_players."""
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
        })

    if rows:
        supabase.table("raw_transfermarkt_players").upsert(
            rows, on_conflict="player_id_tm"
        ).execute()

    return len(rows)


# ─── MAIN PIPELINE ─────────────────────────────────────

async def main(teams_only: bool = False):
    logger.info("=" * 60)
    logger.info("  LENS SCRAPER — Transfermarkt (Premier League)")
    logger.info("=" * 60)

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=TM_HEADLESS)
        context = await browser.new_context(user_agent=USER_AGENT)
        page = await context.new_page()

        try:
            # Phase 1: Get all clubs (hardcoded — no scraping needed)
            clubs = get_club_urls()

            # Always store team metadata
            teams_saved = store_teams(clubs)
            logger.info(f"Saved {teams_saved} teams to raw_transfermarkt_teams")

            if teams_only:
                logger.info("=" * 60)
                logger.info(f"  DONE (teams-only) — {teams_saved} teams saved")
                logger.info("=" * 60)
                return

            total_saved = 0

            # Phase 2+3: For each club, scrape squad + profiles
            for idx, club in enumerate(clubs):
                logger.info(
                    f"[{idx+1}/{len(clubs)}] {club['club_name']} (ID: {club['club_id']})"
                )

                try:
                    players = await get_squad_players(page, club)
                except Exception as e:
                    logger.error(f"   Squad page failed for {club['club_name']}: {e} — skipping club")
                    continue

                if not players:
                    logger.warning(f"   No players found for {club['club_name']} — skipping")
                    continue

                logger.info(f"   Found {len(players)} players. Visiting profiles...")

                for pidx, player in enumerate(players):
                    player = await enrich_from_profile(page, player)

                    dob_ok = "+" if player.get("dob_tm") else "-"
                    height_ok = "+" if player.get("height_tm") else "-"
                    intl_ok = "+" if player.get("current_international_tm") else "-"
                    logger.info(
                        f"      [{pidx+1}/{len(players)}] {player['name_tm']}  "
                        f"[DOB:{dob_ok} HT:{height_ok} INTL:{intl_ok}]"
                    )

                # Store entire club batch
                saved = store_players(players)
                total_saved += saved
                logger.info(f"   Saved {saved} players to raw_transfermarkt_players")

            logger.info("=" * 60)
            logger.info(f"  DONE — {total_saved} total players saved")
            logger.info("=" * 60)

        except Exception as e:
            logger.error(f"Critical error: {e}")

        finally:
            await browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Transfermarkt Scraper")
    parser.add_argument("--teams-only", action="store_true",
                        help="Only scrape team metadata (skip player profiles)")
    args = parser.parse_args()
    asyncio.run(main(teams_only=args.teams_only))
