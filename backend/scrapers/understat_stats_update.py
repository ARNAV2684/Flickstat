"""
Lens Data Platform — Understat Stats Update (League JSON Endpoint)
===================================================================
DAILY UPDATE SCRAPER — Fast alternative to understat.py Phase 1

Instead of launching a full Playwright session (~15-20 min), this script
hits Understat's single JSON endpoint that returns all player season totals
for the entire league in ~10 seconds.

What it updates (UPSERT on player_id_us):
  - goals_us, assists_us, xa_us, npg_us, npxg_us
  - xg_chain_us, xg_buildup_us, key_passes_us
  - games_us, minutes_us
  - yellow_cards_us, red_cards_us
  - team_name_us  (handles mid-season transfers)

What it does NOT touch (set during initial full scrape):
  - player_id_us (the key)

Multi-league ready: pass --league flag (default: EPL)

Usage:
    python -m scrapers.understat_stats_update              # EPL (default)
    python -m scrapers.understat_stats_update --league EPL
    python -m scrapers.understat_stats_update --league La_Liga
    python -m scrapers.understat_stats_update --league Bundesliga
"""

import argparse
import asyncio
from datetime import datetime, timezone
import html
import json
import re

from playwright.async_api import async_playwright

from db.client import supabase
from utils.logger import get_logger
from utils.page_retry import goto_with_retry
from config.settings import (
    COMPETITIONS,
    DEFAULT_SEASON_START_YEAR,
    competition,
)

log = get_logger("scrapers.understat_stats_update")

# ─── MULTI-LEAGUE CONFIG ─────────────────────────────────────────────────────
#
# Understat league slugs and season years.
# Season year = starting year (2025/26 → "2025")
#
# League config now comes from config.settings.COMPETITIONS — the single
# registry shared by every scraper. This file used to carry its own LEAGUES
# dict keyed 'La_Liga'/'Serie_A', which drifted from the Transfermarkt and
# WhoScored scrapers' own copies.

US_BASE_URL = "https://understat.com"
USER_AGENT  = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/120.0.0.0 Safari/537.36"
)


# ─── FETCH PLAYER STATS FROM LEAGUE PAGE ────────────────────────────────────

async def fetch_league_player_stats(league_cfg: dict) -> list[dict]:
    """
    Load the Understat league page and extract playersData JSON.

    Understat embeds all player season stats as a hex-encoded JSON string:
        var playersData = JSON.parse('\\x7b\\x22...')

    This is the same variable used by the full understat.py scraper (Phase 1),
    but we only load one page instead of processing each player individually.

    Returns list of raw player dicts from Understat.
    """
    url = f"{US_BASE_URL}/league/{league_cfg['slug']}/{league_cfg['season']}"
    log.info(f"  Loading: {url}")

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(user_agent=USER_AGENT)
        page    = await context.new_page()

        try:
            # Retried: a single 30 s timeout here failed the whole EPL run on
            # 2026-10-18 (see utils/page_retry.py).
            await goto_with_retry(page, url, logger=log)
            await asyncio.sleep(3)

            players_raw = await page.evaluate("""
                () => {
                    // Try direct JS variable first
                    if (typeof playersData !== 'undefined') return playersData;

                    // Fallback: regex on script tags for hex-encoded JSON
                    const scripts = document.querySelectorAll('script');
                    for (const s of scripts) {
                        const m = s.textContent.match(
                            /playersData\\s*=\\s*JSON\\.parse\\('(.+?)'/
                        );
                        if (m) {
                            try {
                                const decoded = m[1].replace(
                                    /\\\\x([0-9a-fA-F]{2})/g,
                                    (_, hex) => String.fromCharCode(parseInt(hex, 16))
                                );
                                return JSON.parse(decoded);
                            } catch(e) { return null; }
                        }
                    }
                    return null;
                }
            """)

            if not players_raw:
                log.error("Could not extract playersData from league page")
                return []

            log.info(f"  Extracted {len(players_raw)} players from league page")
            return players_raw

        finally:
            await browser.close()


# ─── PARSE INTO DB ROWS ──────────────────────────────────────────────────────

def _safe_int(val) -> int | None:
    if val is None:
        return None
    try:
        return int(val)
    except (ValueError, TypeError):
        return None


def _safe_float(val) -> float | None:
    if val is None:
        return None
    try:
        return float(val)
    except (ValueError, TypeError):
        return None


def parse_player_rows(players_raw: list[dict]) -> list[dict]:
    """
    Parse raw Understat player dicts into rows for raw_understat_player_profiles.
    Only stat columns are included — player_id_us is the upsert key.
    """
    rows = []
    for p in players_raw:
        try:
            player_id = str(p.get("id", "")).strip()
            if not player_id:
                continue

            name = html.unescape(str(p.get("player_name", ""))).strip()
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
                "scraped_at":      datetime.now(timezone.utc).isoformat(),
            })
        except Exception as e:
            log.warning(f"  Skipping malformed player entry: {e}")
            continue

    return rows


# ─── UPSERT TO SUPABASE ──────────────────────────────────────────────────────

def upsert_player_stats(rows: list[dict], competition_code: str,
                         season_start_year: int) -> int:
    """Upsert all rows into raw_understat_player_profiles in batches of 500."""
    if not rows:
        return 0

    saved = 0
    for i in range(0, len(rows), 500):
        chunk = rows[i:i + 500]
        for r in chunk:
            r["competition_code"]  = competition_code
            r["season_start_year"] = season_start_year
        supabase.table("raw_understat_player_profiles").upsert(
            chunk, on_conflict="player_id_us,season_start_year,competition_code"
        ).execute()
        saved += len(chunk)

    return saved


# ─── MAIN ────────────────────────────────────────────────────────────────────

async def run_async(competition_code: str, season_start_year: int):
    comp = competition(competition_code)
    if comp['understat'] is None:
        log.error(f"{competition_code} has no Understat coverage — use BSD for its xG.")
        return
    league_cfg = {'name': comp['name'], 'slug': comp['understat'],
                  'season': str(season_start_year)}

    log.info("=" * 60)
    log.info(f"  Understat Stats Update — {league_cfg['name']} {league_cfg['season']}")
    log.info("=" * 60)

    # Fetch from Understat league page (single page load)
    players_raw = await fetch_league_player_stats(league_cfg)
    if not players_raw:
        log.error("No data fetched. Aborting.")
        return

    # Parse into DB rows
    rows = parse_player_rows(players_raw)
    log.info(f"  Parsed {len(rows)} player stat rows")

    # Upsert to Supabase
    saved = upsert_player_stats(rows, competition_code, season_start_year)
    log.info(f"  Upserted {saved} rows to raw_understat_player_profiles")

    log.info("=" * 60)
    log.info(f"  DONE — {saved} players updated")
    log.info("=" * 60)


def main(competition_code: str = "EPL",
         season_start_year: int = DEFAULT_SEASON_START_YEAR):
    asyncio.run(run_async(competition_code, season_start_year))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Understat Stats Update — fast daily stats refresh via league JSON endpoint"
    )
    parser.add_argument("--competition", type=str, default="EPL",
                        choices=sorted(COMPETITIONS.keys()),
                        help="Competition code (default: EPL)")
    parser.add_argument("--season", type=int, default=DEFAULT_SEASON_START_YEAR,
                        help="Season starting year, e.g. 2026 for 2026/27")
    args = parser.parse_args()
    main(competition_code=args.competition, season_start_year=args.season)
