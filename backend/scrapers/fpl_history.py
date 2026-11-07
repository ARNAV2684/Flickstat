"""
Lens Data Platform — FPL Per-Gameweek History
===============================================
Sweeps element-summary/{id}/ for every player into:

    raw_fpl_element_history        one row per player per FIXTURE
    raw_fpl_element_history_past   one row per player per past season

SEPARATE FROM THE DAILY INGEST, ON PURPOSE.

scrapers/fpl.py is two requests and runs nightly because prices and injuries
move nightly. This is ~650 requests and the data behind it only changes when
matches are played, so running it daily would be several hundred requests a
day fetching yesterday's answer. It gets its own weekly workflow instead.

The split also contains the risk. FPL is an undocumented public API with no
key; two requests a night is unremarkable, 650 in a burst is the point where
rate limiting becomes plausible. Keeping it out of the nightly job means that
if this ever starts getting throttled, prices and injuries keep flowing.

WHY IT IS SAFE TO HAVE STARTED LATE. element-summary is RETROSPECTIVE: it
serves the full season to date on every call, so a sweep today still returns
gameweek 1. Nothing was lost by adding this after the daily series -- unlike
ownership, which is overwritten in place and gone if unread that day.

KEYED ON `code`, NOT `id`. The `element` field inside history is the
season-scoped id, so it is translated through raw_fpl_elements on the way in.
history_past already carries `element_code` and is used directly.

PK is (fpl_code, season_start_year, fixture_id), not (fpl_code, round). A
double gameweek gives a player two fixtures in one round; keying on round would
silently drop one. The season is there because FPL reuses fixture ids every
season (migration 0150).

Usage:
    python -m scrapers.fpl_history                # full sweep
    python -m scrapers.fpl_history --dry-run      # fetch a sample, write nothing
    python -m scrapers.fpl_history --limit 25     # first 25 players only
"""

import argparse
import json
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

from config.settings import FPL_BASE_URL
from db.client import supabase
from utils.logger import get_logger

log = get_logger(__name__)

_UA = "Mozilla/5.0 (compatible; FlickStat/1.0; +https://www.flickstat.com)"
_CHUNK = 500

# Politeness pause between player requests. ~650 players at 0.15s adds ~100s to
# a job that already takes ~4 minutes -- cheap insurance on an undocumented API
# we do not want to be rude to.
_DELAY = 0.15

# A single transient failure should not throw away a four-minute sweep.
_RETRIES = 3
_BACKOFF = 5.0


def _fetch(path: str) -> dict:
    url = f"{FPL_BASE_URL}{path.lstrip('/')}"
    req = urllib.request.Request(url, headers={"User-Agent": _UA})
    last = None
    for attempt in range(1, _RETRIES + 1):
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"HTTP {resp.status}")
                return json.loads(resp.read())
        except Exception as e:  # noqa: BLE001 - retried, then re-raised below
            last = e
            if attempt < _RETRIES:
                time.sleep(_BACKOFF * attempt)
    raise RuntimeError(f"{url} failed after {_RETRIES} attempts: {last}")


def _num(v):
    if v in (None, ""):
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _chunked_upsert(table: str, rows: list[dict], on_conflict: str) -> None:
    for i in range(0, len(rows), _CHUNK):
        supabase.table(table).upsert(
            rows[i:i + _CHUNK], on_conflict=on_conflict
        ).execute()


def _read_all(table: str, columns: str) -> list[dict]:
    out, start = [], 0
    while True:
        rows = (supabase.table(table).select(columns)
                .range(start, start + 999).execute().data)
        out += rows
        if len(rows) < 1000:
            return out
        start += 1000


def _current_season() -> int:
    """The newest season in raw_fpl_events, which scrapers.fpl stamps nightly.

    The same answer as SQL's fpl_current_season(), so the rows written here and
    the get_fpl_* RPCs that filter on it always agree. element-summary only ever
    serves the current season's history, so one value covers the whole sweep.
    """
    rows = (supabase.table("raw_fpl_events").select("season_start_year")
            .order("season_start_year", desc=True).limit(1).execute().data)
    if not rows:
        raise RuntimeError(
            "raw_fpl_events is empty — run scrapers.fpl first; this sweep takes "
            "its season from there."
        )
    return rows[0]["season_start_year"]


def _history_row(h: dict, code: int, season: int) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    return {
        "fpl_code":                        code,
        "season_start_year":               season,
        "fixture_id":                      h["fixture"],
        "fpl_element_id":                  h.get("element"),
        "round":                           h.get("round"),
        "opponent_team_id":                h.get("opponent_team"),
        "was_home":                        h.get("was_home"),
        "kickoff_time":                    h.get("kickoff_time") or None,
        "team_h_score":                    h.get("team_h_score"),
        "team_a_score":                    h.get("team_a_score"),
        "total_points":                    h.get("total_points"),
        "minutes":                         h.get("minutes"),
        "starts":                          h.get("starts"),
        "goals_scored":                    h.get("goals_scored"),
        "assists":                         h.get("assists"),
        "clean_sheets":                    h.get("clean_sheets"),
        "goals_conceded":                  h.get("goals_conceded"),
        "own_goals":                       h.get("own_goals"),
        "penalties_saved":                 h.get("penalties_saved"),
        "penalties_missed":                h.get("penalties_missed"),
        "yellow_cards":                    h.get("yellow_cards"),
        "red_cards":                       h.get("red_cards"),
        "saves":                           h.get("saves"),
        "bonus":                           h.get("bonus"),
        "bps":                             h.get("bps"),
        "influence":                       _num(h.get("influence")),
        "creativity":                      _num(h.get("creativity")),
        "threat":                          _num(h.get("threat")),
        "ict_index":                       _num(h.get("ict_index")),
        "expected_goals":                  _num(h.get("expected_goals")),
        "expected_assists":                _num(h.get("expected_assists")),
        "expected_goal_involvements":      _num(h.get("expected_goal_involvements")),
        "expected_goals_conceded":         _num(h.get("expected_goals_conceded")),
        "defensive_contribution":          h.get("defensive_contribution"),
        "tackles":                         h.get("tackles"),
        "recoveries":                      h.get("recoveries"),
        "clearances_blocks_interceptions": h.get("clearances_blocks_interceptions"),
        "value":                           h.get("value"),
        "selected":                        h.get("selected"),
        "transfers_in":                    h.get("transfers_in"),
        "transfers_out":                   h.get("transfers_out"),
        "transfers_balance":               h.get("transfers_balance"),
        "raw_json":                        h,
        "scraped_at":                      now,
    }


def _past_row(h: dict) -> dict:
    return {
        "fpl_code":         h["element_code"],
        "season_name":      h["season_name"],
        "start_cost":       h.get("start_cost"),
        "end_cost":         h.get("end_cost"),
        "total_points":     h.get("total_points"),
        "minutes":          h.get("minutes"),
        "starts":           h.get("starts"),
        "goals_scored":     h.get("goals_scored"),
        "assists":          h.get("assists"),
        "clean_sheets":     h.get("clean_sheets"),
        "goals_conceded":   h.get("goals_conceded"),
        "own_goals":        h.get("own_goals"),
        "penalties_saved":  h.get("penalties_saved"),
        "penalties_missed": h.get("penalties_missed"),
        "yellow_cards":     h.get("yellow_cards"),
        "red_cards":        h.get("red_cards"),
        "saves":            h.get("saves"),
        "bonus":            h.get("bonus"),
        "bps":              h.get("bps"),
        "influence":        _num(h.get("influence")),
        "creativity":       _num(h.get("creativity")),
        "threat":           _num(h.get("threat")),
        "ict_index":        _num(h.get("ict_index")),
        "raw_json":         h,
        "scraped_at":       datetime.now(timezone.utc).isoformat(),
    }


def run(dry_run: bool = False, limit: int | None = None) -> dict:
    log.info("FPL history sweep starting")

    players = _read_all("raw_fpl_elements", "fpl_code, fpl_element_id, web_name")
    if not players:
        raise RuntimeError(
            "raw_fpl_elements is empty — run scrapers.fpl first; this sweep "
            "translates season-scoped element ids through it."
        )
    players.sort(key=lambda p: p["fpl_element_id"])
    if limit:
        players = players[:limit]
    season = _current_season()

    log.info(f"  {len(players)} players to sweep (~{len(players) * (_DELAY + 0.4) / 60:.1f} min)"
             f" | season {season}/{(season + 1) % 100:02d}")

    hist_rows: list[dict] = []
    past_rows: list[dict] = []
    failed: list[int] = []
    started = time.time()

    for i, p in enumerate(players, 1):
        try:
            data = _fetch(f"element-summary/{p['fpl_element_id']}/")
        except Exception as e:  # noqa: BLE001
            # One player's failure must not lose the other 651. Collected and
            # reported; the weekly re-run picks them up.
            log.warning(f"  {p['web_name']} ({p['fpl_element_id']}) failed: {e}")
            failed.append(p["fpl_element_id"])
            continue

        for h in data.get("history", []):
            hist_rows.append(_history_row(h, p["fpl_code"], season))
        for h in data.get("history_past", []):
            past_rows.append(_past_row(h))

        if i % 100 == 0:
            log.info(f"    {i}/{len(players)} — {len(hist_rows)} gameweek rows so far")
        time.sleep(_DELAY)

    elapsed = time.time() - started
    log.info(f"  swept {len(players) - len(failed)}/{len(players)} players in {elapsed:.0f}s")
    log.info(f"  {len(hist_rows)} gameweek rows | {len(past_rows)} past-season rows"
             f" | {len(failed)} failed")

    if dry_run:
        log.info("DRY RUN — nothing written")
    else:
        if hist_rows:
            _chunked_upsert("raw_fpl_element_history", hist_rows,
                            "fpl_code,season_start_year,fixture_id")
        if past_rows:
            _chunked_upsert("raw_fpl_element_history_past", past_rows, "fpl_code,season_name")
        log.info("FPL history sweep complete")

    # A handful of failures is tolerable; a wholesale failure is not, and
    # should fail the job rather than look like a successful thin sweep.
    if failed and len(failed) > max(10, len(players) // 20):
        raise RuntimeError(
            f"{len(failed)}/{len(players)} players failed — treating as a "
            f"blocked or broken sweep rather than a partial success."
        )

    return {"players": len(players), "history_rows": len(hist_rows),
            "past_rows": len(past_rows), "failed": len(failed),
            "written": not dry_run}


def main() -> None:
    ap = argparse.ArgumentParser(description="FPL per-gameweek history sweep")
    ap.add_argument("--dry-run", action="store_true", help="Fetch, write nothing")
    ap.add_argument("--limit", type=int, help="Only the first N players")
    args = ap.parse_args()
    run(dry_run=args.dry_run, limit=args.limit)


if __name__ == "__main__":
    main()
