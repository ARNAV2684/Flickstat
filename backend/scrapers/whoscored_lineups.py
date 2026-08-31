"""
Lens Data Platform — WhoScored Lineup & Formation Scraper
==========================================================
Target:  Premier League match lineups + formations (2025/26 season)
Output:  raw_whoscored_lineups table

Method:
  Reads soccerdata's cached matchCentreData JSON files, which contain
  the full home/away formation + player lineup data that the events
  scraper fetches but doesn't extract.

  For matches not yet cached, triggers a fetch via soccerdata's
  read_events() which populates the cache, then reads the JSON.

  Extracts:
    - Formation string per team (e.g. "4-2-3-1")
    - All players with match-specific position codes (GK, DC, DMC, AMR, FW, etc.)
    - isFirstEleven flag (starter vs sub)
    - Shirt numbers

  Formation name format from WhoScored: "4231" → normalized to "4-2-3-1"

Resume protection:
  Checks raw_whoscored_lineups for already-processed match IDs.
  Safe to re-run at any time — skips completed matches.

Usage:
    python -m scrapers.whoscored_lineups             # All played matches
    python -m scrapers.whoscored_lineups --limit 50  # Latest 50 only
"""

import json
import os
import time
import random
from datetime import date
from pathlib import Path

import pandas as pd
import soccerdata as sd

from config.settings import competition, DEFAULT_SEASON_START_YEAR
from db.client import supabase
from utils.logger import get_logger

logger = get_logger("scrapers.whoscored_lineups")

# ─── CONFIG ─────────────────────────────────────────────────────────────────

BATCH_SIZE  = 500
SLEEP_RANGE = (4, 7)
RETRY_SLEEP = 90

# Competition and season are resolved at run time, not import time. As well
# as the reader, this drives the soccerdata CACHE PATH — which was hardcoded
# to "ENG-Premier League_2526". Left as-is it would have made every
# competition read the Premier League's cached event JSONs, which is worse
# than failing: the lineups would parse fine and be attributed to the wrong
# league entirely.
# Resume checks only look at the N most recently played matches -- keeps them
# flat/cheap as the season grows, mirroring the windows the WC pipeline adopted
# in #133 (its resume check went 19.9s/121 requests -> 0.22s/1 request).
#
# SIZE THIS FROM FIXTURE DENSITY, NOT FROM THE WC NUMBER. This started at 18,
# copied straight from the WC pipeline, where 18 covered several days of a
# 104-match tournament running ~4 matches/day. Club football is denser and
# lasts nine months. Measured on 2026/27, per competition (the query below
# filters by competition, so per-league density is what matters):
#
#     busiest 2-day span   EPL  8    LALIGA  6
#     busiest 4-day span   EPL 10    LALIGA 10
#     busiest 7-day span   EPL 10    LALIGA 14   (midweek round)
#
# A matchweek is ~10 per league, so 18 was barely 1.3 matchweeks: miss one
# weekend, let the next play, and 20 matches compete for 18 slots -- the two
# oldest drop out of the window and NEVER auto-retry, because the window is a
# cap on candidates considered, not on candidates still missing. 60 covers
# roughly six matchweeks, which is a real outage rather than a missed run.
#
# The cost of a bigger window is one larger LIMIT and a longer .in_() -- not
# measurable. Undersizing it loses data silently, so err high.
# A gap older than this still will not auto-retry; use --window 0 to sweep all.
RESUME_WINDOW = 60

_CFG: dict | None = None


def configure(competition_code: str, season_start_year: int) -> dict:
    """Resolve league, season, cache path and reader together."""
    global _CFG
    comp = competition(competition_code)
    league = comp.get("soccerdata")
    if not league:
        raise ValueError(
            f"{competition_code} has no soccerdata league key, so WhoScored "
            f"lineups cannot be scraped for it."
        )
    season = str(season_start_year)
    # soccerdata names its cache dir "<league>_<yy><yy+1>", e.g.
    # "ENG-Premier League_2627" for 2026/27.
    yy = season_start_year % 100
    cache_dir = (
        Path(os.path.expanduser("~"))
        / "soccerdata" / "data" / "WhoScored" / "events"
        / f"{league}_{yy:02d}{(yy + 1) % 100:02d}"
    )
    _CFG = {
        "competition_code": competition_code,
        "competition_name": comp["name"],
        "league": league,
        "season": season,
        "season_start_year": season_start_year,
        "cache_dir": cache_dir,
        "reader": None,
    }
    return _CFG


def cfg() -> dict:
    if _CFG is None:
        raise RuntimeError(
            "whoscored_lineups is not configured — call configure() or main()."
        )
    return _CFG

# ─── SOCCERDATA INIT (lazy — only used if we need to fetch uncached matches)
def get_ws():
    c = cfg()
    if c["reader"] is None:
        c["reader"] = sd.WhoScored(
            leagues=c["league"], seasons=c["season"], no_cache=False
        )
    return c["reader"]


# ─── HELPERS ────────────────────────────────────────────────────────────────

def normalize_formation(raw: str | None) -> str | None:
    """
    Convert WhoScored formation strings like "4231" → "4-2-3-1".
    Already-hyphenated strings pass through unchanged.
    """
    if not raw:
        return None
    # If already has dashes, return as-is
    if "-" in raw:
        return raw
    # Insert dashes between each digit
    return "-".join(raw)


def _safe_str(val):
    if val is None:
        return None
    return str(val)


def _safe_int(val):
    if val is None:
        return None
    try:
        return int(val)
    except (ValueError, TypeError):
        return None


# ─── LOAD PLAYED MATCHES FROM DB ───────────────────────────────────────────

def load_played_matches(window: int | None = RESUME_WINDOW) -> list[dict]:
    """
    The competition filter above is not optional. Without it this returned
    every played match in the table, so "--competition EPL" fed La Liga
    match ids to a reader configured for ENG-Premier League and every one
    failed with "No games found with the given IDs in the selected
    seasons" - at roughly seven minutes each, because soccerdata
    re-retrieves the full ten-page calendar before and after the retry
    sleep.

    Returns the most recent `window` played matches (match_date <= today)
    from raw_whoscored_matches, newest first. Windowed rather than paginated
    so the cost stays flat as the season grows -- matches older than the
    window are long since scraped, and a genuine gap there needs --window 0.

    Same-day matches must be eligible — when the daily pipeline runs in
    the evening of a match day, lineups for that day's fixtures need to be
    captured in the same run as the events. The previous `match_date <
    today` filter silently dropped them, leaving same-day matches with
    full event data but no lineups (e.g. all 4 Apr 19 2026 fixtures had
    1300+ events but 0 lineup rows). The events scraper already uses a
    "skip-future-only" filter — this matches that behaviour.
    """
    today = date.today().isoformat()
    q = (
        supabase.table("raw_whoscored_matches")
        .select("whoscored_match_id, match_date, home_team, away_team")
        .eq("competition", cfg()["competition_name"])
        .eq("season", cfg()["season"])
        .lte("match_date", today)
        .order("match_date", desc=True)
        .order("whoscored_match_id", desc=True)  # stable tiebreaker for same-day matches
    )
    # window=None means every played match -- needed for a first-run backfill,
    # where the newest 18 would leave the rest of the season permanently unseen.
    if window:
        q = q.limit(window)
    out = q.execute().data or []
    scope = f"most recent {window}" if window else "all played"
    logger.info(f"Found {len(out)} played matches in DB ({scope})")
    return out


# ─── RESUME PROTECTION ──────────────────────────────────────────────────────

def get_existing_lineup_matches(candidate_ids: list[str]) -> set[str]:
    """Which of `candidate_ids` already have lineup rows.

    Scoped with .in_() rather than paginating the whole table: that scan grows
    by one row per player per match forever, and only the window's matches can
    possibly be scraped this run, so everything outside it is dead weight.
    """
    if not candidate_ids:
        return set()
    res = (
        supabase.table("raw_whoscored_lineups")
        .select("match_id_ws")
        .in_("match_id_ws", candidate_ids)
        .execute()
    )
    existing = {str(r["match_id_ws"]) for r in (res.data or [])}
    logger.info(f"Already have lineups for {len(existing)}/{len(candidate_ids)} in window")
    return existing


# ─── READ MATCH JSON ────────────────────────────────────────────────────────

def _has_starters(data: dict) -> bool:
    """Whether a payload actually contains a starting eleven.

    Before kickoff WhoScored omits isFirstEleven entirely and marks every
    player as a Sub, so its presence is what separates a real lineup from a
    squad list.
    """
    for side in ("home", "away"):
        for p in (data.get(side) or {}).get("players", []) or []:
            if p.get("isFirstEleven"):
                return True
    return False


def read_match_json(game_id: int) -> dict | None:
    """
    Read the full matchCentreData JSON for a match.
    First tries the soccerdata cache. If not found, triggers a fetch.
    Returns None for future fixtures or failed fetches.
    """
    cache_file = cfg()["cache_dir"] / f"{game_id}.json"
    stale_cache = False

    # ── Try cache first ──
    if cache_file.exists():
        try:
            with open(cache_file, "r", encoding="utf-8") as f:
                data = json.load(f)
            if data is not None and isinstance(data, dict) and "home" in data:
                # A payload cached BEFORE kickoff carries a squad and no XI,
                # and it never expires on its own — so a match cached while
                # still upcoming stays lineup-less forever, however many
                # times this runs. Fulham v Chelsea was cached that way and
                # then played.
                #
                # Treat "no starter on either side" as stale rather than as
                # an answer, and go back to the source. If the match still
                # has not kicked off the fetch simply returns the same
                # thing, and the zero-starter guard downstream skips it.
                if _has_starters(data):
                    return data
                stale_cache = True
                logger.info(f"Cached payload for {game_id} predates kickoff "
                            f"(no starting eleven) — re-fetching...")
            # Cached None = future fixture that was fetched before
            elif data is None:
                logger.info(f"Cached None for {game_id} — re-fetching...")
        except (json.JSONDecodeError, Exception) as e:
            logger.warning(f"Bad cache for {game_id}: {e} — re-fetching...")

    # ── Fetch via soccerdata (triggers cache write) ──
    logger.info(f"Fetching match {game_id} via soccerdata...")
    ws = get_ws()
    try:
        # live=True bypasses soccerdata's cache. Without it a re-fetch reads
        # back the very file we just rejected as stale.
        ws.read_events(match_id=[game_id], live=stale_cache)
    except Exception as first:
        # "No games found" means this id is not in the configured league or
        # season - retrying cannot help, and the retry is expensive: each
        # attempt re-retrieves the whole calendar. Only a genuinely
        # transient failure is worth the 90 second sleep.
        if "no games found" in str(first).lower():
            logger.error(
                f"Match {game_id} is not in {cfg()['league']} "
                f"{cfg()['season']} - skipping without retry")
            return None

        logger.warning(f"Fetch failed on {game_id} — sleeping {RETRY_SLEEP}s...")
        time.sleep(RETRY_SLEEP)
        try:
            ws.read_events(match_id=[game_id], live=stale_cache)
        except Exception as e:
            logger.error(f"Failed to fetch {game_id}: {e}")
            return None

    # ── Re-read cache after fetch ──
    if cache_file.exists():
        try:
            with open(cache_file, "r", encoding="utf-8") as f:
                data = json.load(f)
            if data is not None and isinstance(data, dict) and "home" in data:
                return data
        except Exception:
            pass

    return None


# ─── EXTRACT LINEUPS FROM JSON ──────────────────────────────────────────────

def extract_lineups(game_id: int, match_data: dict) -> list[dict]:
    """
    Extract formation + players from matchCentreData JSON.

    Structure:
      {
        "home": {
          "name": "Newcastle",
          "formations": [{"formationName": "4231", ...}, ...],
          "players": [
            {"playerId": 123, "name": "Gordon", "position": "FW",
             "isFirstEleven": true, "shirtNo": 10, ...},
            ...
          ]
        },
        "away": { ... }
      }
    """
    rows = []

    for side in ("home", "away"):
        team_data = match_data.get(side)
        if not team_data:
            logger.warning(f"No {side} data for match {game_id}")
            continue

        team_name = team_data.get("name", "Unknown")

        # ── Formation ──
        formation = None
        formations = team_data.get("formations", [])
        if formations:
            formation = normalize_formation(formations[0].get("formationName"))

        # ── Players ──
        players = team_data.get("players", [])
        if not players:
            logger.warning(f"No players for {team_name} in match {game_id}")
            continue

        for p in players:
            rows.append({
                "match_id_ws":     str(game_id),
                "team_name_ws":    team_name,
                "formation_ws":    formation,
                "player_id_ws":    _safe_str(p.get("playerId")),
                "player_name_ws":  p.get("name"),
                "position_ws":     p.get("position"),
                "is_starter":      bool(p.get("isFirstEleven", False)),
                "shirt_number_ws": _safe_int(p.get("shirtNo")),
            })

    return rows


# ─── PROCESS MATCH ──────────────────────────────────────────────────────────

def process_match(game_id: int, home: str, away: str) -> bool:
    """Process one match. Returns True on success."""
    logger.info(f"Processing {game_id} ({home} vs {away})")

    match_data = read_match_json(game_id)
    if not match_data:
        logger.info(f"No data for {game_id} — skipping")
        return False

    rows = extract_lineups(game_id, match_data)
    if not rows:
        logger.warning(f"No lineup rows for {game_id}")
        return False

    starters = sum(1 for r in rows if r["is_starter"])

    # A lineup with no starters is not a lineup.
    #
    # Before kickoff WhoScored serves a SQUAD, not an XI: no isFirstEleven
    # key on any player, every position "Sub", empty ftScore and scores.
    # Stored as-is that becomes 40 rows asserting both entire squads were
    # substitutes, and the match page renders an empty eleven — a confident
    # wrong answer, which is worse than the missing one it replaces.
    #
    # Fulham v Chelsea did exactly this on 2026-08-25. Returning False
    # leaves the match unprocessed, so the next run picks it up once the
    # real lineup is published.
    if starters == 0:
        logger.warning(
            f"  {game_id} has {len(rows)} players and no starters — this is a "
            f"pre-kickoff squad, not a lineup. Skipping; a later run will "
            f"pick it up once WhoScored publishes the XI.")
        return False

    logger.info(f"  {starters} starters + {len(rows) - starters} subs")

    # Batch upsert
    for i in range(0, len(rows), BATCH_SIZE):
        supabase.table("raw_whoscored_lineups") \
            .upsert(
                rows[i:i + BATCH_SIZE],
                on_conflict="match_id_ws,team_name_ws,player_id_ws"
            ) \
            .execute()

    return True


# ─── MAIN ───────────────────────────────────────────────────────────────────

def main(limit: int | None = None,
         competition_code: str = "EPL",
         season_start_year: int = DEFAULT_SEASON_START_YEAR,
         window: int | None = RESUME_WINDOW):
    configure(competition_code, season_start_year)
    mode = (f"latest {limit}" if limit
            else f"newest {window} played" if window else "all played matches")
    logger.info("=" * 60)
    logger.info(f"  LENS SCRAPER — WhoScored Lineups "
                f"({cfg()['competition_name']} {cfg()['season']})")
    logger.info(f"  Mode: {mode}")
    logger.info("=" * 60)

    # Load played matches from DB (already sorted by date desc)
    matches = load_played_matches(window)
    existing = get_existing_lineup_matches([str(m['whoscored_match_id']) for m in matches])

    # Filter out already-done matches
    remaining = [
        m for m in matches
        if str(m["whoscored_match_id"]) not in existing
    ]

    # Apply limit
    if limit:
        remaining = remaining[:limit]

    logger.info(f"Matches to process: {len(remaining)}")

    if not remaining:
        logger.info("All matches already processed!")
        return

    success = 0
    failed = 0
    cached = 0

    for m in remaining:
        gid = m["whoscored_match_id"]
        cache_file = cfg()["cache_dir"] / f"{gid}.json"
        was_cached = cache_file.exists()

        ok = process_match(gid, m.get("home_team", "?"), m.get("away_team", "?"))

        if ok:
            success += 1
            if was_cached:
                cached += 1
        else:
            failed += 1

        # Only sleep if we had to fetch (not for cached reads)
        if not was_cached:
            sleep_time = random.uniform(*SLEEP_RANGE)
            logger.info(f"Sleeping {sleep_time:.1f}s...")
            time.sleep(sleep_time)

    logger.info("=" * 60)
    logger.info(f"  DONE -- {success} processed ({cached} from cache), {failed} skipped")
    logger.info("=" * 60)


if __name__ == "__main__":
    import argparse as _ap
    _parser = _ap.ArgumentParser(description="WhoScored lineup + formation scraper")
    _parser.add_argument("--limit", type=int, default=None,
                         help="Max matches to process (most recent first)")
    _parser.add_argument("--competition", type=str, default="EPL",
                         help="Competition code (default: EPL)")
    _parser.add_argument("--season", type=int, default=DEFAULT_SEASON_START_YEAR,
                         help="Season start year, e.g. 2026 for 2026/27")
    _parser.add_argument("--window", type=int, default=RESUME_WINDOW,
                         help=f"Only consider the newest N played matches "
                              f"(default {RESUME_WINDOW}). Use 0 for all -- "
                              f"needed to backfill a season.")
    _args = _parser.parse_args()
    main(limit=_args.limit,
         competition_code=_args.competition,
         season_start_year=_args.season,
         window=_args.window or None)
