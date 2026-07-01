"""
World Cup 2026 — WhoScored Lineups & Formations Scraper
========================================================
Ported from `scrapers/whoscored_lineups.py` (EPL). Writes ONLY `wc_` tables:
    wc_raw_whoscored_lineups

Method:
  Reads soccerdata's cached matchCentreData JSON files (populated by the
  events scraper). For matches not yet cached, triggers a fetch via
  read_events() to populate the cache, then reads the JSON.

  Extracts:
    - Formation per team (WhoScored "4231" → "4-2-3-1")
    - All players with match-specific position codes (GK, DC, DMC, AMR, FW…)
    - isFirstEleven (starter vs sub)
    - Shirt numbers
    - lineup_index (preserves source order so the formation grid lays out
      correctly downstream — same convention as BSD lineups)

WC table differences vs EPL: bare column names (`formation`, `position`,
`shirt_number`), plus `lineup_index`. Now also stores `player_name_ws` (the
name WhoScored carries in matchCentreData) so the match page can label the
~7 players/match that aren't in wc_player_external_ids. Unique key is
(match_id_ws, player_id_ws).

Resume protection:
  Skip matches already in wc_raw_whoscored_lineups.

WARP OFF for WhoScored Cloudflare. Pre-kickoff the WC competition has no
WhoScored data — first useful run is post-Jun-11 2026.

Usage:
    python -m wc.scrapers.whoscored_lineups
    python -m wc.scrapers.whoscored_lineups --limit 10
    python -m wc.scrapers.whoscored_lineups --match-id 1234567
"""

import argparse
import json
import os
import random
import time
from datetime import date
from pathlib import Path

import soccerdata as sd

from db.client import supabase
from utils.logger import get_logger

logger = get_logger("wc.scrapers.whoscored_lineups")

# ─── CONFIG ─────────────────────────────────────────────────────────────────

COMPETITION = "FIFA World Cup"
SEASON      = "2026"
LEAGUE      = "INT-World Cup"

# soccerdata cache path. For EPL it's "ENG-Premier League_2526" (start+end
# year of a cross-year season). WC 2026 is a single-year tournament, so
# soccerdata's exact subdir name is best confirmed by inspecting
# `~/soccerdata/data/WhoScored/events/` after the events scraper's first
# run. If it differs, override via env var WC_WS_CACHE_DIR.
DEFAULT_CACHE_SUBDIR = f"{LEAGUE}_2526"
CACHE_ROOT = Path(os.path.expanduser("~")) / "soccerdata" / "data" / "WhoScored" / "events"
CACHE_DIR = Path(os.environ.get("WC_WS_CACHE_DIR", str(CACHE_ROOT / DEFAULT_CACHE_SUBDIR)))


def _find_cache_file(game_id: int) -> Path | None:
    """Locate soccerdata's matchCentreData JSON for a game. soccerdata's WC season
    subdir name isn't stable (single-year tournament), so try the configured dir
    first, then glob every league subdir — robust to the exact name."""
    direct = CACHE_DIR / f"{game_id}.json"
    if direct.exists():
        return direct
    hits = sorted(CACHE_ROOT.glob(f"*/{game_id}.json"))
    return hits[0] if hits else None

BATCH_SIZE  = 500
SLEEP_RANGE = (4, 7)
RETRY_SLEEP = 90

# Resume checks only look at the N most recently played matches — keeps them
# flat/cheap regardless of tournament progress, consistent with the other
# resume-check windows in this pipeline.
RESUME_WINDOW = 18


# ─── SOCCERDATA INIT (lazy) ─────────────────────────────────────────────────

_ws: sd.WhoScored | None = None

def _ws_client() -> sd.WhoScored:
    global _ws
    if _ws is None:
        _ws = sd.WhoScored(leagues=LEAGUE, seasons=SEASON, no_cache=False)
    return _ws


# ─── HELPERS ────────────────────────────────────────────────────────────────

def normalize_formation(raw: str | None) -> str | None:
    """WhoScored "4231" → "4-2-3-1"; already-hyphenated strings pass through."""
    if not raw:
        return None
    if "-" in raw:
        return raw
    return "-".join(raw)


def _safe_str(val):
    return None if val is None else str(val)


def _safe_int(val):
    if val is None:
        return None
    try:
        return int(val)
    except (ValueError, TypeError):
        return None


# ─── PLAYED MATCHES (from wc_raw_whoscored_matches) ─────────────────────────

def load_played_matches(window: int = RESUME_WINDOW) -> list[dict]:
    """Most recent `window` played matches (by date). Windowed for consistency
    with the other resume checks in this pipeline — this table is small (one row
    per match) so it was never a major cost on its own, but capping it here keeps
    every step bounded the same way and avoids re-checking matches long since
    confirmed done."""
    today = date.today().isoformat()
    res = (
        supabase.table("wc_raw_whoscored_matches")
        .select("whoscored_match_id, match_date, home_team, away_team")
        .lte("match_date", today)
        .order("match_date", desc=True)
        .order("whoscored_match_id", desc=True)  # stable tiebreaker for same-day matches
        .limit(window)
        .execute()
    )
    out = res.data or []
    logger.info(f"Found {len(out)} played matches in DB (most recent {window})")
    return out


# ─── RESUME PROTECTION ──────────────────────────────────────────────────────

def get_existing_lineup_match_ids(candidate_ids: list[str]) -> set[str]:
    """Which of `candidate_ids` already have lineup rows in
    wc_raw_whoscored_lineups. Scoped via .in_() instead of paginating the whole
    table, consistent with the other resume checks in this pipeline."""
    if not candidate_ids:
        return set()
    res = (
        supabase.table("wc_raw_whoscored_lineups")
        .select("match_id_ws")
        .in_("match_id_ws", candidate_ids)
        .execute()
    )
    existing = {str(r["match_id_ws"]) for r in (res.data or [])}
    logger.info(f"Already have lineups for {len(existing)}/{len(candidate_ids)} in window")
    return existing


# ─── READ MATCH JSON (cache-first) ──────────────────────────────────────────

def _read_cache(cache_file: Path | None) -> dict | None:
    if not cache_file or not cache_file.exists():
        return None
    try:
        with open(cache_file, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict) and "home" in data:
            return data
    except (json.JSONDecodeError, OSError) as e:
        logger.warning(f"  bad cache {cache_file}: {e}")
    return None


def read_match_json(game_id: int) -> dict | None:
    """Read matchCentreData JSON from soccerdata's cache. Triggers a fetch
    via read_events() if the cache is empty/stale."""
    data = _read_cache(_find_cache_file(game_id))
    if data is not None:
        return data

    logger.info(f"  fetching {game_id} via soccerdata")
    ws = _ws_client()
    try:
        ws.read_events(match_id=[game_id])
    except Exception:
        logger.warning(f"  rate limited on {game_id} — sleeping {RETRY_SLEEP}s")
        time.sleep(RETRY_SLEEP)
        try:
            ws.read_events(match_id=[game_id])
        except Exception as e:
            logger.error(f"  failed to fetch {game_id}: {e}")
            return None

    return _read_cache(_find_cache_file(game_id))


def persist_lineups_for_game(game_id: int) -> int:
    """Read the cached matchCentreData JSON for game_id and upsert its lineups;
    returns rows written (0 if no cache/data). Reused by the events scraper —
    which caches the same JSON as a side effect of read_events — so lineups land
    in the SAME pass as events, removing the separate-step / cross-host local-
    cache dependency that previously left wc_raw_whoscored_lineups empty."""
    match_data = read_match_json(game_id)
    if not match_data:
        return 0
    rows = extract_lineups(game_id, match_data)
    if not rows:
        return 0
    for i in range(0, len(rows), BATCH_SIZE):
        supabase.table("wc_raw_whoscored_lineups").upsert(
            rows[i:i + BATCH_SIZE], on_conflict="match_id_ws,player_id_ws",
        ).execute()
    return len(rows)


# ─── EXTRACT LINEUPS ────────────────────────────────────────────────────────

def extract_lineups(game_id: int, match_data: dict) -> list[dict]:
    """Flatten home + away into wc_raw_whoscored_lineups rows."""
    rows: list[dict] = []
    for side in ("home", "away"):
        team_data = match_data.get(side)
        if not team_data:
            logger.warning(f"  no {side} data for {game_id}")
            continue
        team_name = team_data.get("name", "Unknown")

        formation = None
        formations = team_data.get("formations") or []
        if formations:
            formation = normalize_formation(formations[0].get("formationName"))

        players = team_data.get("players") or []
        if not players:
            logger.warning(f"  no players for {team_name} ({game_id})")
            continue

        # lineup_index preserves source order — WhoScored lists tactically
        # (GK → defence → midfield → attack), and downstream rendering needs
        # that order to lay out a formation diagram correctly. Per-side index.
        for idx, p in enumerate(players):
            rows.append({
                "match_id_ws":   str(game_id),
                "team_name_ws":  team_name,
                "formation":     formation,
                "player_id_ws":  _safe_str(p.get("playerId")),
                # player_name_ws closes the frontend "Unknown" gap: ~7 fringe/late-
                # call-up players per match feature here but aren't in
                # wc_player_external_ids (no TM profile to resolve against), so the
                # match page falls back to this WhoScored-carried name.
                "player_name_ws": p.get("name"),
                "position":      p.get("position"),
                "is_starter":    bool(p.get("isFirstEleven", False)),
                "shirt_number":  _safe_int(p.get("shirtNo")),
                "lineup_index":  idx,
            })
    return rows


# ─── PROCESS MATCH ──────────────────────────────────────────────────────────

def process_match(game_id: int, home: str, away: str) -> bool:
    logger.info(f"Processing {game_id} ({home} vs {away})")
    n = persist_lineups_for_game(game_id)
    if not n:
        logger.info(f"  no data for {game_id} — skipping")
        return False
    logger.info(f"  {n} lineup rows")
    return True


# ─── MAIN ───────────────────────────────────────────────────────────────────

def main(limit: int | None = None, only_match_id: int | None = None,
         window: int = RESUME_WINDOW) -> int:
    logger.info("=" * 60)
    logger.info(f"  WC WhoScored lineups ({COMPETITION} {SEASON})")
    logger.info("=" * 60)

    if only_match_id is not None:
        process_match(only_match_id, "?", "?")
        return 0

    matches = load_played_matches(window)
    candidate_ids = [str(m["whoscored_match_id"]) for m in matches]
    existing = get_existing_lineup_match_ids(candidate_ids)
    remaining = [m for m in matches if str(m["whoscored_match_id"]) not in existing]
    if limit:
        remaining = remaining[:limit]
    logger.info(f"Window: {len(matches)} most recent played matches; To process: {len(remaining)}")

    success = failed = cached = 0
    for m in remaining:
        gid = m["whoscored_match_id"]
        cache_file = CACHE_DIR / f"{gid}.json"
        was_cached = cache_file.exists()
        ok = process_match(gid, m.get("home_team", "?"), m.get("away_team", "?"))
        if ok:
            success += 1
            if was_cached:
                cached += 1
        else:
            failed += 1
        if not was_cached:
            time.sleep(random.uniform(*SLEEP_RANGE))

    logger.info("=" * 60)
    logger.info(f"  DONE -- {success} processed ({cached} from cache), {failed} skipped")
    logger.info("=" * 60)
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="WC WhoScored lineups scraper")
    ap.add_argument("--limit", type=int, default=None,
                    help="Max matches (most recent first)")
    ap.add_argument("--match-id", type=int, default=None,
                    help="Restrict to a single WhoScored match_id (backfill)")
    args = ap.parse_args()
    raise SystemExit(main(limit=args.limit, only_match_id=args.match_id))
