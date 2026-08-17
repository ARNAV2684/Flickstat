"""
Lens Data Platform — Script 2b: WhoScored Match Events Scraper
==============================================================
Target:  Premier League match events (2025/26 season)
Output:  raw_whoscored_events_players table ONLY

Method:
  soccerdata library → WhoScored internal API (UC browser, bypasses Cloudflare)
  Same approach confirmed working in Lens v1 for EPL, La Liga, Bundesliga.

Architecture (v2 changes from v1):
  - NO player mapping — store raw player_id_ws only (resolver handles this later)
  - Inserts into whoscored_matches (not matches)
  - Inserts into raw_whoscored_events_players (not match_events)
  - match_id_ws is the raw WhoScored integer — no UUID FK

Resume protection:
  Checks whoscored_matches for already-processed match IDs before scraping.
  Safe to re-run at any time — skips completed matches.

Usage:
    python -m scrapers.whoscored_events

Notes:
  - Future fixtures return 0 events → skipped automatically
  - soccerdata fetches schedule once and caches it (no_cache=False)
  - Sleep 4-7s between matches, 90s retry on rate limit block
"""

import time
import random
from datetime import date

import pandas as pd
import soccerdata as sd

from db.client import supabase
from utils.logger import get_logger
from config.settings import competition_for_soccerdata

logger = get_logger("scrapers.whoscored_events")

# ─── CONFIG ─────────────────────────────────────────────────────────────────

COMPETITION = "Premier League"
SEASON      = "2025"           # soccerdata season key for 2025/26
LEAGUE      = "ENG-Premier League"
# Our competition code for whatever LEAGUE is set to above.
# Raises at import if LEAGUE is not a registered competition.
COMPETITION_CODE = competition_for_soccerdata(LEAGUE)

BATCH_SIZE    = 500            # events per Supabase upsert call
SLEEP_RANGE   = (4, 7)         # seconds between matches
RETRY_SLEEP   = 90             # seconds to wait after rate limit block

# ─── SOCCERDATA INIT ────────────────────────────────────────────────────────

ws = sd.WhoScored(
    leagues=LEAGUE,
    seasons=SEASON,
    no_cache=False   # cache schedule after first fetch
)

# ─── HELPERS ────────────────────────────────────────────────────────────────

def _clean(val):
    """Return None for NaN/NA, otherwise return value as-is."""
    if pd.isna(val):
        return None
    return val


def _safe_float(val):
    if pd.isna(val):
        return None
    try:
        return float(val)
    except Exception:
        return None


def _safe_int(val):
    if pd.isna(val):
        return None
    try:
        return int(val)
    except Exception:
        return None


# ─── LOAD SCHEDULE ──────────────────────────────────────────────────────────

def load_schedule() -> tuple[list[int], dict]:
    """
    Fetch full season schedule via soccerdata.
    Returns (match_id_list, schedule_map).
    schedule_map: { game_id: schedule_row }
    """
    logger.info("Fetching schedule...")

    try:
        schedule = ws.read_schedule(force_cache=False).reset_index()
    except Exception as e:
        logger.warning(f"Schedule fetch failed: {e} — retrying in 60s...")
        time.sleep(60)
        schedule = ws.read_schedule(force_cache=False).reset_index()

    schedule_map = {
        int(row["game_id"]): row
        for _, row in schedule.iterrows()
    }

    logger.info(f"Found {len(schedule_map)} matches in schedule")
    return list(schedule_map.keys()), schedule_map


# ─── INSERT MATCH ────────────────────────────────────────────────────────────

def insert_match(match_row) -> None:
    """
    Upsert a match row into raw_whoscored_matches.
    Returns nothing — we use whoscored_match_id directly as FK in events,
    not a UUID.
    """
    payload = {
        "whoscored_match_id": int(match_row["game_id"]),
        "competition":        COMPETITION,
        "season":             SEASON,
        "match_date":         match_row["date"].isoformat()
                              if pd.notna(match_row["date"]) else None,
        "home_team":          str(match_row["home_team"])
                              if pd.notna(match_row["home_team"]) else None,
        "away_team":          str(match_row["away_team"])
                              if pd.notna(match_row["away_team"]) else None,
    }

    supabase.table("raw_whoscored_matches") \
        .upsert(payload, on_conflict="whoscored_match_id") \
        .execute()


# ─── RESUME PROTECTION ──────────────────────────────────────────────────────

def get_existing_matches() -> set[int]:
    """
    Return set of whoscored_match_ids that have EVENTS in raw_whoscored_events_players.
    A match is only "done" if it has events — not just metadata in raw_whoscored_matches.
    This ensures half-processed matches (metadata saved, events empty) are retried.

    Uses an RPC to get distinct match IDs efficiently (avoids pulling 400K+ rows).
    Falls back to checking raw_whoscored_matches if the RPC doesn't exist yet.
    """
    # Fast path: get distinct match IDs from the events table
    try:
        res = supabase.rpc("get_scraped_match_ids").execute()
        existing = {int(m["match_id_ws"]) for m in res.data}
        logger.info(f"Already processed: {len(existing)} matches (with events)")
        return existing
    except Exception:
        logger.warning("RPC get_scraped_match_ids not found — falling back to metadata check")

    # Fallback: check raw_whoscored_matches (old behavior)
    existing = set()
    offset = 0

    while True:
        res = supabase.table("raw_whoscored_matches") \
            .select("whoscored_match_id") \
            .range(offset, offset + 999) \
            .execute()

        if not res.data:
            break

        for m in res.data:
            existing.add(int(m["whoscored_match_id"]))

        if len(res.data) < 1000:
            break

        offset += 1000

    logger.info(f"Already processed: {len(existing)} matches (metadata only — fallback)")
    return existing


# ─── PROCESS MATCH ──────────────────────────────────────────────────────────

def process_match(game_id: int, match_row) -> None:
    """
    Fetch all events for a match and insert into raw_whoscored_events_players.
    Stores raw player_id_ws only — no player mapping (resolver handles that).
    """
    logger.info(f"Processing match {game_id} "
                f"({match_row.get('home_team', '?')} vs {match_row.get('away_team', '?')})")

    # ── Always record match metadata (so upcoming fixtures section works) ──
    insert_match(match_row)

    # ── Skip future fixtures: don't waste 2-3 min loading an empty page ──
    match_date = match_row.get("date")
    if pd.notna(match_date) and match_date.date() > date.today():
        logger.info(f"Future fixture {game_id} — metadata saved, skipping event fetch")
        return

    # ── Fetch events with retry ──
    try:
        events = ws.read_events(match_id=[game_id]).reset_index(drop=True)
    except Exception:
        logger.warning("Rate limited — sleeping 90s...")
        time.sleep(RETRY_SLEEP)
        try:
            events = ws.read_events(match_id=[game_id]).reset_index(drop=True)
        except Exception:
            logger.error(f"Failed to fetch events for {game_id} — skipping")
            return

    # ── Skip if events came back empty (safety net for edge cases) ──
    if len(events) == 0:
        logger.info(f"No events for {game_id} — skipping")
        return

    has_real_events = events["player_id"].notna().any() if "player_id" in events.columns else False
    if not has_real_events:
        logger.info(f"No real events for {game_id} — all player_id null, skipping")
        return

    # ── Completeness guard: reject matches scraped mid-game ───────────────
    # If the scraper is run while a match is live (e.g. halftime, 80'), WhoScored
    # serves only the events played so far. Persisting this leaves the DB with
    # partial data that the normal resume check can't detect — the match
    # looks "scraped" and is never retried.
    #
    # A truly completed match has:
    #   - max minute >= 90 (full time + stoppage)
    #   - a "PostGame" period present in the events feed
    #
    # If either signal is missing, skip persist and log a warning. The next
    # pipeline run (or a manual retry) will re-fetch once WhoScored has
    # updated to full-time data.
    max_min = (
        int(events["minute"].max())
        if "minute" in events.columns and events["minute"].notna().any()
        else 0
    )
    periods = (
        set(events["period"].dropna().astype(str).unique())
        if "period" in events.columns
        else set()
    )
    if max_min < 90 or "PostGame" not in periods:
        logger.warning(
            f"Match {game_id} looks incomplete "
            f"(max_min={max_min}, periods={sorted(periods)}) — skipping persist. "
            f"Will retry on next pipeline run."
        )
        return

    # ── Build events payload ──
    payload = []

    for idx, e in events.iterrows():

        # Raw WhoScored player ID — no mapping, resolver does this later
        player_id_ws = (
            str(int(e["player_id"]))
            if pd.notna(e.get("player_id"))
            else None
        )

        # Qualifiers — detect key pass
        quals = e.get("qualifiers", []) or []
        is_key_pass = any(
            q.get("type", {}).get("displayName") == "KeyPass"
            for q in quals
            if isinstance(q, dict)
        )

        # Progressive pass — moves ball 75%+ closer to goal
        is_progressive = False
        if e.get("type") == "Pass" and pd.notna(e.get("end_x")):
            try:
                start_dist = ((100 - e["x"])**2 + (50 - e["y"])**2) ** 0.5
                end_dist   = ((100 - e["end_x"])**2 + (50 - e["end_y"])**2) ** 0.5
                if end_dist < (0.75 * start_dist):
                    is_progressive = True
            except Exception:
                pass

        payload.append({
            "whoscored_event_id": f"{game_id}_{idx}",
            "match_id_ws":        str(game_id),
            "player_id_ws":       player_id_ws,
            "team_name_ws":       _clean(e.get("team")),
            "minute":             _safe_int(e.get("minute")),
            "second":             _safe_int(e.get("second")),
            "period":             _clean(str(e["period"])) if pd.notna(e.get("period")) else None,
            "event_type":         _clean(e.get("type")),
            "outcome":            _clean(e.get("outcome_type")),
            "x":                  _safe_float(e.get("x")),
            "y":                  _safe_float(e.get("y")),
            "end_x":              _safe_float(e.get("end_x")),
            "end_y":              _safe_float(e.get("end_y")),
            "is_goal":            bool(e["is_goal"]) if pd.notna(e.get("is_goal")) else False,
            "card_type":          _clean(e.get("card_type")),
            "is_key_pass":        is_key_pass,
            "is_progressive":     is_progressive,
            "is_shot_assist":     is_key_pass,
            # Derived from this module's own LEAGUE/SEASON constants rather
            # than passed in, so the tag always matches the data the
            # soccerdata reader was actually built for. Denormalized in
            # migration 0047 to avoid a 3-table join on a multi-million-row
            # table for every league-filtered visualization query.
            "competition_code":   COMPETITION_CODE,
            "season_start_year":  int(SEASON),
        })

    # ── Batch upsert into raw_whoscored_events_players ──
    for i in range(0, len(payload), BATCH_SIZE):
        supabase.table("raw_whoscored_events_players") \
            .upsert(
                payload[i:i + BATCH_SIZE],
                on_conflict="whoscored_event_id"
            ) \
            .execute()

    logger.info(f"Inserted {len(payload)} events for match {game_id}")

    # ── Rate limiting ──
    sleep_time = random.uniform(*SLEEP_RANGE)
    logger.info(f"Sleeping {sleep_time:.1f}s...")
    time.sleep(sleep_time)


# ─── MAIN ───────────────────────────────────────────────────────────────────

def main(since_date: str | None = None):
    """
    Scrape WhoScored match events.

    Args:
        since_date: Optional ISO date string "YYYY-MM-DD".
                    When provided, only matches played AFTER this date
                    are scraped. Matches on or before this date are
                    skipped (assumed already in DB).
                    If None, all unscraped matches are processed.
    """
    mode = f"since {since_date}" if since_date else "full season"
    logger.info("=" * 60)
    logger.info(f"  LENS SCRAPER — WhoScored Events ({COMPETITION} {SEASON})")
    logger.info(f"  Mode: {mode}")
    logger.info("=" * 60)

    match_ids, schedule_map = load_schedule()
    existing = get_existing_matches()

    # Filter 1: skip already-scraped matches
    remaining = [m for m in match_ids if m not in existing]

    # Filter 2: skip matches on or before since_date
    if since_date:
        before = len(remaining)
        remaining = [
            m for m in remaining
            if (
                pd.notna(schedule_map[m].get("date"))
                and schedule_map[m]["date"].isoformat() > since_date
            )
        ]
        skipped = before - len(remaining)
        logger.info(f"Skipped {skipped} matches on/before {since_date}")

    logger.info(f"Matches to scrape: {len(remaining)}")

    if not remaining:
        logger.info("No new matches to scrape.")
        return

    for game_id in remaining:
        process_match(game_id, schedule_map[game_id])

    logger.info("=" * 60)
    logger.info(f"  DONE — {len(remaining)} matches ingested")
    logger.info("=" * 60)


if __name__ == "__main__":
    import argparse as _ap
    _parser = _ap.ArgumentParser(description="WhoScored events scraper")
    _parser.add_argument("--since", type=str, default=None,
                         help="Only scrape matches after this date (YYYY-MM-DD)")
    _args = _parser.parse_args()
    main(since_date=_args.since)