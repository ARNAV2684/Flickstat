"""
Lens Data Platform — WhoScored Stats Update (League Stats Page)
================================================================
DAILY UPDATE SCRAPER — Fast alternative to whoscored_profiles.py

Instead of visiting 521 individual player pages (70 min), this script
visits ONE league stats page that returns all player season totals in
a single API call (~2 minutes).

What it updates (UPSERT on player_id_ws):
  - season_stats_ws    (goals, assists, rating, key passes, shots, tackles etc.)
  - overall_rating_ws
  - team_name_ws       (handles mid-season transfers)

What it does NOT touch (set during initial full scrape):
  - full_name_ws, dob_ws, age_ws, height_ws, nationality_ws, positions_ws

Multi-league ready: pass --league flag (default: EPL)

Usage:
    python -m scrapers.whoscored_stats_update              # EPL (default)
    python -m scrapers.whoscored_stats_update --league EPL
    python -m scrapers.whoscored_stats_update --league La_Liga
    python -m scrapers.whoscored_stats_update --league Bundesliga
"""

import argparse
import json
import random
import time
from datetime import datetime, timezone

from seleniumbase import Driver

from db.client import supabase
from utils.logger import get_logger

log = get_logger("scrapers.whoscored_stats_update")

# ─── MULTI-LEAGUE CONFIG ─────────────────────────────────────────────────────
#
# WhoScored league config:
#   region_id  → WhoScored's region number (252=England, 206=Spain, 81=Germany)
#   tournament_id → WhoScored's tournament number
#   season_id  → WhoScored's internal season ID (update each season)
#   stage_id   → WhoScored's stage ID (update each season)
#
# To find season_id + stage_id for a new season:
#   1. Open WhoScored league page in browser
#   2. Run: require.config.params['args'].stageId in console
#
LEAGUES = {
    "EPL": {
        "name":          "Premier League",
        "region_id":     252,
        "tournament_id": 2,
        "season_id":     10743,   # 2025/26 season — update each season
        "stage_id":      22706,   # 2025/26 stage  — update each season
        "team_ids": [             # All 20 teams in the league
            "13",  "24",  "183", "189", "211",
            "184", "15",  "162", "31",  "170",
            "19",  "26",  "167", "32",  "23",
            "174", "16",  "30",  "29",  "161",
        ],
    },
    "La_Liga": {
        "name":          "La Liga",
        "region_id":     206,
        "tournament_id": 4,
        "season_id":     None,    # Fill in when adding La Liga
        "stage_id":      None,
        "team_ids":      [],
    },
    "Bundesliga": {
        "name":          "Bundesliga",
        "region_id":     81,
        "tournament_id": 3,
        "season_id":     None,
        "stage_id":      None,
        "team_ids":      [],
    },
    "Serie_A": {
        "name":          "Serie A",
        "region_id":     108,
        "tournament_id": 5,
        "season_id":     None,
        "stage_id":      None,
        "team_ids":      [],
    },
    "Ligue_1": {
        "name":          "Ligue 1",
        "region_id":     74,
        "tournament_id": 22,
        "season_id":     None,
        "stage_id":      None,
        "team_ids":      [],
    },
}

WS_BASE_URL = "https://www.whoscored.com"


# ─── AUTO-DETECT STAGE ID ────────────────────────────────────────────────────

def _detect_stage_id(driver, league_cfg: dict) -> str | None:
    """
    Visit the WhoScored league page and extract stageId from the JS config.
    This avoids hardcoding stage_id which changes every season.

    Falls back to the hardcoded value in league_cfg if detection fails.
    """
    region_id     = league_cfg["region_id"]
    tournament_id = league_cfg["tournament_id"]
    league_url    = f"{WS_BASE_URL}/Regions/{region_id}/Tournaments/{tournament_id}/"

    log.info(f"  Auto-detecting stage_id from: {league_url}")
    driver.get(league_url)
    time.sleep(random.uniform(4, 6))

    # Try JS config first
    try:
        args = driver.execute_script("return require.config.params['args'] || null;")
        if args and args.get("stageId"):
            stage_id = str(args["stageId"])
            log.info(f"  Detected stage_id: {stage_id}")
            return stage_id
    except Exception:
        pass

    # Fallback: regex on page source
    import re
    match = re.search(r'stageId["\s:]+(\d+)', driver.page_source)
    if match:
        stage_id = match.group(1)
        log.info(f"  Detected stage_id (regex): {stage_id}")
        return stage_id

    # Last resort: use hardcoded value
    hardcoded = league_cfg.get("stage_id")
    if hardcoded:
        log.warning(f"  Could not detect stage_id — using hardcoded: {hardcoded}")
        return str(hardcoded)

    log.error("  Could not detect stage_id and no hardcoded fallback")
    return None


# ─── FETCH FROM STATISTICS FEED API ─────────────────────────────────────────

def _build_api_url(stage_id: str, page: int, category: str = "summary") -> str:
    """Build the WhoScored StatisticsFeed API URL."""
    return (
        f"https://www.whoscored.com/StatisticsFeed/1/GetPlayerStatistics"
        f"?category={category}&subcategory=all&statsAccumulationType=0"
        f"&isCurrent=true&playerId=&teamIds="
        f"&matchId=&stageId={stage_id}&s=&sortBy=Rating&sortAscending="
        f"&age=&ageComparisonType=&appearances=&appearancesComparisonType="
        f"&field=Overall&nationality=&positionOptions=&timeOfTheGameEnd="
        f"&timeOfTheGameStart=&isMinApp=false&page={page}"
        f"&includeZeroValues=true&numberOfPlayersToPick=100"
        # numberOfPlayersToPick=100 → max results per page (vs default 10 per player page)
    )


def _fetch_all_pages(driver, stage_id: str, category: str = "summary") -> list[dict]:
    """Fetch all pages of player stats for a given category."""
    all_rows = []
    page = 1

    while True:
        url = _build_api_url(stage_id, page, category)
        log.info(f"  [{category}] Fetching page {page}: {url[:80]}...")

        driver.get(url)
        time.sleep(random.uniform(2, 3))

        try:
            raw = driver.find_element("css selector", "pre, body").text
            data = json.loads(raw)
        except Exception as e:
            log.warning(f"  JSON parse failed on page {page}: {e}")
            break

        player_rows = data.get("playerTableStats", [])
        if not player_rows:
            log.info(f"  No more players on page {page}, stopping")
            break

        all_rows.extend(player_rows)

        total_pages = data.get("paging", {}).get("totalPages", 1)
        log.info(f"  Page {page}/{total_pages} — {len(player_rows)} players")

        if page >= total_pages:
            break

        page += 1
        time.sleep(random.uniform(1, 2))

    return all_rows


# ─── PARSE AND MERGE STATS ───────────────────────────────────────────────────

def _parse_summary_rows(rows: list[dict]) -> dict[str, dict]:
    """
    Parse summary category rows into player stat dicts.
    Returns dict keyed by player_id_ws.
    """
    players = {}

    for row in rows:
        pid = str(row.get("playerId", "")).strip()
        if not pid:
            continue

        apps_started = row.get("gameStarted", 0) or 0
        apps_sub     = row.get("subOn", 0) or 0
        apps_total   = apps_started + apps_sub

        stat = {
            "tournament":      row.get("tournamentName"),
            "season_id":       row.get("seasonId"),
            "apps":            f"{apps_started}({apps_sub})" if apps_sub else str(apps_started),
            "goals":           row.get("goals"),
            "assists":         row.get("assistTotal") or row.get("assists"),
            "yc":              row.get("yellowCard"),
            "rc":              row.get("redCard"),
            "spg":             round(row.get("shotsPerGame", 0) or 0, 2),
            "key_passes":      row.get("keyPassPerGame") and round(float(row.get("keyPassPerGame", 0)) * apps_total, 0),
            "total_passes":    None,  # not in summary feed totals
            "accurate_passes": None,
            "total_tackles":   row.get("tacklePerGame") and round(float(row.get("tacklePerGame", 0)) * apps_total, 0),
            "aerial_won":      row.get("aerialWonPerGame") and round(float(row.get("aerialWonPerGame", 0)) * apps_total, 0),
            "aerial_lost":     None,
            "dribbles":        row.get("dribbleWonPerGame") and round(float(row.get("dribbleWonPerGame", 0)) * apps_total, 0),
            "rating":          row.get("rating"),
        }

        players[pid] = {
            "player_id_ws":      pid,
            "name_ws":           row.get("name", "").strip(),
            "team_name_ws":      row.get("teamName", "").strip() or None,
            "overall_rating_ws": row.get("rating"),
            "season_stats":      [stat],   # list — will be serialised to JSON
        }

    return players


# ─── UPSERT TO SUPABASE ──────────────────────────────────────────────────────

def _upsert_players(players: dict[str, dict]) -> int:
    """
    Upsert stats into raw_whoscored_player_profiles.
    Only updates the stat columns — never touches dob_ws, height_ws etc.
    """
    if not players:
        return 0

    rows = []
    for pid, p in players.items():
        rows.append({
            "player_id_ws":      pid,
            "name_ws":           p["name_ws"],
            "team_name_ws":      p["team_name_ws"],
            "overall_rating_ws": p["overall_rating_ws"],
            "season_stats_ws":   json.dumps(p["season_stats"]),
            "scraped_at":        datetime.now(timezone.utc).isoformat(),
            # These columns intentionally NOT included — they stay from initial scrape:
            # full_name_ws, dob_ws, age_ws, height_ws, nationality_ws, positions_ws
        })

    # Upsert in batches of 100
    saved = 0
    for i in range(0, len(rows), 100):
        chunk = rows[i:i + 100]
        supabase.table("raw_whoscored_player_profiles").upsert(
            chunk, on_conflict="player_id_ws"
        ).execute()
        saved += len(chunk)

    return saved


# ─── MAIN ────────────────────────────────────────────────────────────────────

def main(league: str = "EPL"):
    league_cfg = LEAGUES.get(league)
    if not league_cfg:
        log.error(f"Unknown league '{league}'. Available: {list(LEAGUES.keys())}")
        return

    log.info("=" * 60)
    log.info(f"  WhoScored Stats Update — {league_cfg['name']}")
    log.info("=" * 60)

    # Launch UC browser (needed to bypass Cloudflare)
    log.info("Launching UC browser...")
    driver = Driver(uc=True, headless=False)

    try:
        # Warm up on homepage
        log.info("Warming up on WhoScored homepage...")
        driver.get(WS_BASE_URL)
        time.sleep(random.uniform(4, 6))

        # Check for Cloudflare block
        title = driver.title.lower()
        if "just a moment" in title or "checking your browser" in title:
            log.error(
                "Cloudflare block on homepage. "
                "Try: Toggle VPN/Warp off-on, ensure headless=False, wait and retry."
            )
            return

        log.info("Session warm OK")

        # Auto-detect stage_id from league page
        stage_id = _detect_stage_id(driver, league_cfg)
        if not stage_id:
            return

        log.info(f"Using stage_id: {stage_id}")

        # Fetch summary stats for all players
        log.info("Fetching summary stats (goals, assists, rating)...")
        summary_rows = _fetch_all_pages(driver, stage_id, category="summary")
        log.info(f"  Total rows fetched: {len(summary_rows)}")

        if not summary_rows:
            log.error("No player stats returned. Check stage_id or try again later.")
            return

        # Parse into player dicts
        players = _parse_summary_rows(summary_rows)
        log.info(f"  Unique players parsed: {len(players)}")

        # Upsert to Supabase
        saved = _upsert_players(players)
        log.info(f"  Upserted {saved} player profiles to raw_whoscored_player_profiles")

        log.info("=" * 60)
        log.info(f"  DONE — {saved} players updated in raw_whoscored_player_profiles")
        log.info("=" * 60)

    finally:
        driver.quit()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="WhoScored Stats Update — fast daily stats refresh via league stats page"
    )
    parser.add_argument(
        "--league",
        type=str,
        default="EPL",
        choices=list(LEAGUES.keys()),
        help="League to update (default: EPL)",
    )
    args = parser.parse_args()
    main(league=args.league)
