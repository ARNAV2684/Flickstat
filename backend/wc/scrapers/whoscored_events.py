"""
World Cup 2026 — WhoScored Match Events Scraper
================================================
Ported from `scrapers/whoscored_events.py` (EPL). Writes ONLY `wc_` tables:
    wc_raw_whoscored_matches, wc_raw_whoscored_events_players

Method:
  soccerdata library → WhoScored internal API (seleniumbase UC browser,
  bypasses Cloudflare). Run WARP OFF — WhoScored challenges WARP IPs.

Architecture: raw player_id_ws only (no canonical resolution at scrape time).

WC-specific notes:
  - The WhoScored WC stageId only exists POST-KICKOFF. Pre-kickoff the schedule
    fetch returns empty; the scraper is a no-op. First useful run is after
    matches start (~Jun 11 2026).
  - LEAGUE / SEASON identifiers below match soccerdata's WC convention; if
    they shift in soccerdata they're the only two constants to update.

Usage:
    python -m wc.scrapers.whoscored_events                  # all unscraped
    python -m wc.scrapers.whoscored_events --since 2026-06-15
    python -m wc.scrapers.whoscored_events --match-id 1234567   # one match
"""

import argparse
import random
import time
from datetime import date

import pandas as pd
import soccerdata as sd

from db.client import supabase
from utils.logger import get_logger

logger = get_logger("wc.scrapers.whoscored_events")

# ─── CONFIG ─────────────────────────────────────────────────────────────────

COMPETITION = "FIFA World Cup"
SEASON      = "2026"               # soccerdata season key
LEAGUE      = "INT-World Cup"       # soccerdata league code

BATCH_SIZE  = 500
SLEEP_RANGE = (4, 7)
RETRY_SLEEP = 90

# The resume check (get_scraped_match_ids) only looks at the N most recently
# played matches — keeps it flat/cheap regardless of how many matches the
# tournament has played so far. A genuine gap older than this window is assumed
# already resolved; rerun with --match-id manually if not.
RESUME_WINDOW = 18


# ─── SOCCERDATA INIT (lazy — heavy import) ──────────────────────────────────

_ws: sd.WhoScored | None = None

def _ws_client() -> sd.WhoScored:
    global _ws
    if _ws is None:
        _ws = sd.WhoScored(leagues=LEAGUE, seasons=SEASON, no_cache=False)
    return _ws


# ─── HELPERS ────────────────────────────────────────────────────────────────

def _clean(val):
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


# ─── SCHEDULE ───────────────────────────────────────────────────────────────

def load_schedule() -> tuple[list[int], dict]:
    logger.info("Fetching WC schedule via soccerdata...")
    ws = _ws_client()
    try:
        schedule = ws.read_schedule(force_cache=False).reset_index()
    except Exception as e:
        logger.warning(f"Schedule fetch failed: {e} — retrying in 60s")
        time.sleep(60)
        schedule = ws.read_schedule(force_cache=False).reset_index()

    if schedule.empty:
        logger.info("Schedule is empty — WC competition not yet active in WhoScored. "
                    "Try again post-kickoff.")
        return [], {}

    schedule_map = {int(row["game_id"]): row for _, row in schedule.iterrows()}
    logger.info(f"Found {len(schedule_map)} matches in schedule")
    return list(schedule_map.keys()), schedule_map


# ─── METADATA UPSERT ────────────────────────────────────────────────────────

def insert_match(match_row) -> None:
    payload = {
        "whoscored_match_id": int(match_row["game_id"]),
        "competition":        COMPETITION,
        "season":             SEASON,
        "match_date":         match_row["date"].isoformat()
                              if pd.notna(match_row.get("date")) else None,
        "home_team":          str(match_row["home_team"])
                              if pd.notna(match_row.get("home_team")) else None,
        "away_team":          str(match_row["away_team"])
                              if pd.notna(match_row.get("away_team")) else None,
    }
    supabase.table("wc_raw_whoscored_matches") \
        .upsert(payload, on_conflict="whoscored_match_id") \
        .execute()


# ─── RESUME PROTECTION ──────────────────────────────────────────────────────

def get_scraped_match_ids(candidate_ids: list[int]) -> set[int]:
    """Which of `candidate_ids` already have events persisted in
    wc_raw_whoscored_events_players (a match counts as "done" only when it has
    events — the completeness guard skips partial / pre-FT data, so this is
    correct). Scoped to the given candidates via .in_() instead of paginating the
    entire events table (120k+ rows and climbing) just to derive a small
    "already done" set — the candidate list is expected to be a small recent
    window (see RESUME_WINDOW), so this stays a single cheap query.
    """
    if not candidate_ids:
        return set()
    res = (
        supabase.table("wc_raw_whoscored_events_players")
        .select("match_id_ws")
        .in_("match_id_ws", [str(m) for m in candidate_ids])
        .execute()
    )
    existing: set[int] = set()
    for r in (res.data or []):
        try:
            existing.add(int(r["match_id_ws"]))
        except (TypeError, ValueError):
            pass
    logger.info(f"Already scraped (has events): {len(existing)}/{len(candidate_ids)} in window")
    return existing


# ─── PROCESS MATCH ──────────────────────────────────────────────────────────

def process_match(game_id: int, match_row) -> None:
    home = match_row.get("home_team", "?")
    away = match_row.get("away_team", "?")
    logger.info(f"Processing match {game_id} ({home} vs {away})")

    insert_match(match_row)

    md = match_row.get("date")
    if pd.notna(md) and md.date() > date.today():
        logger.info(f"  future fixture — metadata saved, skipping event fetch")
        return

    ws = _ws_client()
    try:
        events = ws.read_events(match_id=[game_id]).reset_index(drop=True)
    except Exception:
        logger.warning(f"  rate limited — sleeping {RETRY_SLEEP}s")
        time.sleep(RETRY_SLEEP)
        try:
            events = ws.read_events(match_id=[game_id]).reset_index(drop=True)
        except Exception:
            logger.error(f"  failed to fetch events for {game_id} — skipping")
            return

    if len(events) == 0:
        logger.info(f"  no events for {game_id} — skipping")
        return

    has_real = "player_id" in events.columns and events["player_id"].notna().any()
    if not has_real:
        logger.info(f"  events have no player_id — skipping")
        return

    # Completeness guard: reject in-progress scrapes (mid-match / pre-FT).
    max_min = (
        int(events["minute"].max())
        if "minute" in events.columns and events["minute"].notna().any()
        else 0
    )
    periods = (
        set(events["period"].dropna().astype(str).unique())
        if "period" in events.columns else set()
    )
    if max_min < 90 or "PostGame" not in periods:
        logger.warning(
            f"  match {game_id} looks incomplete "
            f"(max_min={max_min}, periods={sorted(periods)}) — skipping persist"
        )
        return

    payload = []
    for idx, e in events.iterrows():
        player_id_ws = (
            str(int(e["player_id"])) if pd.notna(e.get("player_id")) else None
        )
        quals = e.get("qualifiers", []) or []
        is_key_pass = any(
            q.get("type", {}).get("displayName") == "KeyPass"
            for q in quals if isinstance(q, dict)
        )
        is_progressive = False
        if e.get("type") == "Pass" and pd.notna(e.get("end_x")):
            try:
                start_dist = ((100 - e["x"]) ** 2 + (50 - e["y"]) ** 2) ** 0.5
                end_dist   = ((100 - e["end_x"]) ** 2 + (50 - e["end_y"]) ** 2) ** 0.5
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
        })

    for i in range(0, len(payload), BATCH_SIZE):
        supabase.table("wc_raw_whoscored_events_players") \
            .upsert(
                payload[i:i + BATCH_SIZE],
                on_conflict="whoscored_event_id",
            ).execute()

    logger.info(f"  OK {len(payload)} events for match {game_id}")

    # Lineups come from the SAME matchCentreData JSON read_events just cached, so
    # extract them in this pass — no separate Step 4 / cross-host cache hop (which
    # previously left wc_raw_whoscored_lineups empty). Best-effort: never let a
    # lineup hiccup fail the events persist.
    try:
        from wc.scrapers.whoscored_lineups import persist_lineups_for_game
        n_lu = persist_lineups_for_game(game_id)
        if n_lu:
            logger.info(f"  + {n_lu} lineup rows for match {game_id}")
        else:
            logger.warning(f"  no lineups extracted for {game_id}")
    except Exception as e:
        logger.warning(f"  lineup extraction failed for {game_id}: {e}")

    time.sleep(random.uniform(*SLEEP_RANGE))


# ─── MAIN ───────────────────────────────────────────────────────────────────

def main(since_date: str | None = None, only_match_id: int | None = None,
         window: int = RESUME_WINDOW) -> int:
    logger.info("=" * 60)
    logger.info(f"  WC WhoScored events ({COMPETITION} {SEASON})")
    logger.info("=" * 60)

    match_ids, schedule_map = load_schedule()
    if not match_ids:
        return 0

    if only_match_id is not None:
        if only_match_id not in schedule_map:
            logger.error(f"match_id {only_match_id} not in WC schedule")
            return 1
        process_match(only_match_id, schedule_map[only_match_id])
        return 0

    # Future/dateless fixtures are always processed — cheap metadata-only
    # upserts (process_match returns early, no events fetch), no resume check
    # needed since a match that hasn't kicked off never has events yet. The
    # expensive resume check only applies to PLAYED matches, and is windowed to
    # the most recent `window` of them so it stays flat regardless of how many
    # matches the tournament has played so far.
    today = date.today()
    future = [
        m for m in match_ids
        if pd.isna(schedule_map[m].get("date")) or schedule_map[m]["date"].date() > today
    ]
    played = [
        m for m in match_ids
        if pd.notna(schedule_map[m].get("date")) and schedule_map[m]["date"].date() <= today
    ]
    played.sort(key=lambda m: schedule_map[m]["date"], reverse=True)
    candidates = played[:window]

    if since_date:
        before = len(candidates)
        candidates = [
            m for m in candidates
            if schedule_map[m]["date"].isoformat() > since_date
        ]
        logger.info(f"--since {since_date}: narrowed window {before} -> {len(candidates)}")

    existing = get_scraped_match_ids(candidates)
    remaining = [m for m in candidates if m not in existing] + future

    logger.info(f"Window: {len(candidates)} most recent played matches "
                f"({len(future)} future/dateless fixtures always included); "
                f"To scrape: {len(remaining)}")
    for game_id in remaining:
        process_match(game_id, schedule_map[game_id])

    logger.info("=" * 60)
    logger.info(f"  DONE — {len(remaining)} matches ingested")
    logger.info("=" * 60)
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="WC WhoScored events scraper")
    ap.add_argument("--since", type=str, default=None,
                    help="Only scrape matches after YYYY-MM-DD")
    ap.add_argument("--match-id", type=int, default=None,
                    help="Restrict to a single WhoScored match_id (for backfill)")
    args = ap.parse_args()
    raise SystemExit(main(since_date=args.since, only_match_id=args.match_id))
