"""
Lens Data Platform — BSD league shots (the Understat fallback)
================================================================
Target:  Premier League and La Liga matches that have no shots because
         Understat did not deliver them.
Output:  raw_bsd_league_matches + raw_bsd_league_shots + raw_bsd_league_players
Method:  Plain HTTPS against https://sports.bzzoiro.com/api/v2, through the
         client in scrapers/bsd.py (auth, polite delay, retries).

Plan: docs/BSD_SHOTS_FALLBACK_PLAN.md. The pipeline calls this from daily
step 8 for the matches that need it; the command line is for backfills.

Raw stays raw: rows are stored in BSD's own vocabulary and coordinates. The
club_shots view (migration 0156) converts them to Understat's shape, and is
the only place that does. The conversion rules and the evidence for them are
in that migration's header.

Usage (from backend/)
---------------------
    # Every finished match in a window (events, shots, lineups):
    python -m scrapers.bsd_league --competition EPL --since 2026-10-25

    # One match:
    python -m scrapers.bsd_league --competition LALIGA --event-id 213630

    # List BSD's league ids:
    python -m scrapers.bsd_league --discover-leagues

Cost: two requests per match (stats, lineups) plus one squad request per
team, one second apart. BSD's cold /stats/ responses can take 25-45 s.
"""

from __future__ import annotations

import argparse
import sys
from datetime import date, datetime, timezone

from config.settings import BSD_BATCH_SIZE, DEFAULT_SEASON_START_YEAR, bsd_league_id
from db.client import supabase
from scrapers.bsd import BSDError, _get, _paginate
from utils.logger import get_logger

logger = get_logger("scrapers.bsd_league")

SHOTS_TABLE = "raw_bsd_league_shots"
NATURAL_KEY = ("bsd_event_id", "minute", "is_home", "pos_x", "pos_y")


# ─── ROW BUILDERS (pure, tested in tests/test_bsd_fallback.py) ─────────

def shot_row(event_id: int, s: dict) -> dict:
    """One BSD shot-map entry, untouched apart from flattening.

    Same fields as wc/scrapers/bsd.py::_shot_row. The shooter is `player_id`;
    `pid` is the old name, still read in case an older payload turns up.
    """
    pos = s.get("pos") or {}
    gm = s.get("gm") or {}
    blk = s.get("block") or {}
    return {
        "bsd_event_id": event_id,
        "minute":       s.get("min"),
        "added_time":   s.get("added"),
        "bsd_api_id":   s.get("player_id") or s.get("pid"),
        "is_home":      s.get("home"),
        "xg":           s.get("xg"),
        "xgot":         s.get("xgot"),
        "shot_type":    s.get("type"),
        "goal_type":    s.get("gtype"),
        "situation":    s.get("sit"),
        "body_part":    s.get("body"),
        "pos_x":        pos.get("x"),
        "pos_y":        pos.get("y"),
        "pos_z":        pos.get("z"),
        "gm_x":         gm.get("x"),
        "gm_y":         gm.get("y"),
        "gm_z":         gm.get("z"),
        "gm_label":     s.get("gml"),
        "block_x":      blk.get("x"),
        "block_y":      blk.get("y"),
        "block_z":      blk.get("z"),
        "raw_payload":  s,
    }


def dedupe_shots(rows: list[dict]) -> list[dict]:
    """Keep one row per natural key (the table's unique constraint).

    The shooter id is not part of the key, so a later payload that fills it
    in replaces the row instead of adding a second one.
    """
    out: dict[tuple, dict] = {}
    for r in rows:
        out[tuple(r[k] for k in NATURAL_KEY)] = r
    return list(out.values())


def event_row(ev: dict, competition_code: str, season_start_year: int) -> dict:
    return {
        "bsd_event_id":      ev["id"],
        "competition_code":  competition_code,
        "season_start_year": season_start_year,
        "bsd_league_id":     ev.get("league_id"),
        "bsd_season_id":     ev.get("season_id"),
        "home_team_id":      ev.get("home_team_id"),
        "away_team_id":      ev.get("away_team_id"),
        "home_team":         ev.get("home_team"),
        "away_team":         ev.get("away_team"),
        "event_date":        ev.get("event_date"),
        "status":            ev.get("status"),
        "home_score":        ev.get("home_score"),
        "away_score":        ev.get("away_score"),
        "raw_payload":       ev,
    }


def lineup_players(payload: dict) -> list[dict]:
    """Every player in an events/{id}/lineups/ response, with his team id.

    Shape (checked 19 Nov 2026): {"lineups": {"home": {"team_id", "players",
    "substitutes", ...}, "away": {...}}}. A lineup player's `id` is the same
    number a shot carries as `player_id`.
    """
    teams = (payload or {}).get("lineups") or {}
    out = []
    for side in ("home", "away"):
        t = teams.get(side) or {}
        for p in (t.get("players") or []) + (t.get("substitutes") or []):
            if isinstance(p, dict) and p.get("id") is not None:
                out.append({**p, "_team_id": t.get("team_id")})
    return out


def player_row(p: dict, dob: str | None) -> dict:
    return {
        "bsd_api_id":    p["id"],
        "bsd_player_id": p["id"],
        "bsd_team_id":   p.get("_team_id"),
        "name":          p.get("name"),
        "short_name":    p.get("short_name"),
        "date_of_birth": dob,
        "position":      p.get("position"),
        "raw_payload":   {k: v for k, v in p.items() if k != "_team_id"},
    }


def is_finished(ev: dict) -> bool:
    return str(ev.get("status") or "").lower() == "finished"


# ─── NETWORK + DATABASE ──────────────────────────────────────────────

def fetch_league_events(competition_code: str, season_start_year: int,
                        date_from: str, date_to: str,
                        finished_only: bool = True) -> list[dict]:
    """BSD events in a date window, stored in raw_bsd_league_matches.

    Finished ones only by default (the shots fallback). finished_only=False
    stores the whole fixture list, which is what gives the match header a
    matchweek: BSD's round_number is the only round source for La Liga.

    BSD's date filter is inclusive by calendar day in UTC; the window is
    re-checked here because the filter is not documented.
    """
    league_id = bsd_league_id(competition_code)
    evs = _paginate("events/", params={"league_id": league_id,
                                       "date_from": date_from, "date_to": date_to})
    lo, hi = date.fromisoformat(date_from), date.fromisoformat(date_to)
    kept = [e for e in evs
            if (is_finished(e) or not finished_only) and e.get("league_id") == league_id
            and e.get("event_date")
            and lo <= date.fromisoformat(str(e["event_date"])[:10]) <= hi]
    rows = [event_row(e, competition_code, season_start_year) for e in kept]
    for i in range(0, len(rows), BSD_BATCH_SIZE):
        supabase.table("raw_bsd_league_matches").upsert(
            rows[i:i + BSD_BATCH_SIZE], on_conflict="bsd_event_id").execute()
    logger.info(f"  BSD {competition_code}: {len(kept)} {'finished ' if finished_only else ''}events "
                f"{date_from}..{date_to} ({len(evs)} listed)")
    return kept


def scrape_event_shots(event_id: int) -> int:
    """Replace one event's shots with what BSD sends now. Returns the count.

    Replace, not merge: BSD can correct a shot's position after the match,
    and with position in the natural key a merge would keep the old copy as
    well. An empty shot map changes nothing, so a match BSD has not finished
    processing keeps whatever it had and is tried again next run.
    """
    stats = _get(f"events/{event_id}/stats/") or {}
    shotmap = stats.get("shotmap") or []
    rows = dedupe_shots([shot_row(event_id, s) for s in shotmap])
    if not rows:
        logger.warning(f"  event {event_id}: BSD has no shot map yet")
        return 0
    supabase.table(SHOTS_TABLE).delete().eq("bsd_event_id", event_id).execute()
    for i in range(0, len(rows), BSD_BATCH_SIZE):
        supabase.table(SHOTS_TABLE).insert(rows[i:i + BSD_BATCH_SIZE]).execute()
    return len(rows)


def fetch_event_lineups(event_id: int) -> list[dict]:
    """Players in one event's lineups, each with `_team_id`. Stored by the
    caller once every team's squad has given the dates of birth."""
    return lineup_players(_get(f"events/{event_id}/lineups/") or {})


def fetch_events_by_id(competition_code: str, season_start_year: int,
                       event_ids: list[int]) -> list[dict]:
    """Store the event rows for ids given by hand (the resolver needs them)."""
    evs = [_get(f"events/{eid}/") for eid in event_ids]
    evs = [e for e in evs if e and e.get("id") is not None]
    if evs:
        supabase.table("raw_bsd_league_matches").upsert(
            [event_row(e, competition_code, season_start_year) for e in evs],
            on_conflict="bsd_event_id").execute()
    return evs


def fetch_squad_dobs(team_id: int) -> dict[int, str | None]:
    """player id -> date of birth, from one teams/{id}/squad/ call."""
    try:
        sq = _get(f"teams/{team_id}/squad/")
    except BSDError as e:
        logger.warning(f"  squad {team_id}: {e}")
        return {}
    players = sq.get("players", []) if isinstance(sq, dict) else (sq or [])
    return {p["id"]: p.get("date_of_birth") for p in players if p.get("id") is not None}


def store_players(players: list[dict], dobs: dict[int, str | None]) -> int:
    rows = {p["id"]: player_row(p, dobs.get(p["id"])) for p in players}
    rows_l = list(rows.values())
    for i in range(0, len(rows_l), BSD_BATCH_SIZE):
        supabase.table("raw_bsd_league_players").upsert(
            rows_l[i:i + BSD_BATCH_SIZE], on_conflict="bsd_api_id").execute()
    return len(rows_l)


def run(event_ids: list[int]) -> dict:
    """Shots and lineups for the given events. One failing event does not
    stop the rest; the failures are returned so the caller can report them."""
    shots_total, failed, players = 0, [], []
    covered = []
    for eid in event_ids:
        try:
            n = scrape_event_shots(eid)
            players += fetch_event_lineups(eid)
            shots_total += n
            if n:
                covered.append(eid)
            logger.info(f"  event {eid}: {n} shots")
        except BSDError as e:
            logger.warning(f"  event {eid} failed: {e}")
            failed.append(eid)

    dobs: dict[int, str | None] = {}
    for team_id in sorted({p["_team_id"] for p in players if p.get("_team_id")}):
        dobs.update(fetch_squad_dobs(team_id))
    stored = store_players(players, dobs) if players else 0
    logger.info(f"  BSD: {shots_total} shots in {len(covered)} events, "
                f"{stored} players stored, {len(failed)} events failed")
    return {"shots": shots_total, "covered": covered, "failed": failed,
            "players": stored}


def discover_leagues() -> None:
    for lg in _paginate("leagues/"):
        name = str(lg.get("name", ""))
        if any(k in name.lower() for k in ("premier league", "laliga", "la liga")):
            logger.info(f"  id={lg.get('id'):>5}  {name}  ({lg.get('country')})")


def main() -> int:
    ap = argparse.ArgumentParser(description="BSD league shots (Understat fallback)")
    ap.add_argument("--competition", default="EPL")
    ap.add_argument("--season", type=int, default=DEFAULT_SEASON_START_YEAR)
    ap.add_argument("--since", help="YYYY-MM-DD: every finished match from this date")
    ap.add_argument("--until", help="YYYY-MM-DD, default today")
    ap.add_argument("--event-id", type=int, action="append", default=[])
    ap.add_argument("--discover-leagues", action="store_true")
    ap.add_argument("--fixtures", action="store_true",
                    help="store the season's whole fixture list (round numbers), no shots")
    args = ap.parse_args()

    if args.discover_leagues:
        discover_leagues()
        return 0
    if args.fixtures:
        evs = fetch_league_events(args.competition, args.season,
                                  f"{args.season}-07-01", f"{args.season + 1}-06-30",
                                  finished_only=False)
        return 0 if evs else 1

    event_ids = list(args.event_id)
    if event_ids:
        fetch_events_by_id(args.competition, args.season, event_ids)
    if args.since:
        until = args.until or datetime.now(timezone.utc).date().isoformat()
        evs = fetch_league_events(args.competition, args.season, args.since, until)
        event_ids += [e["id"] for e in evs]
    if not event_ids:
        ap.error("give --since or --event-id")
    result = run(sorted(set(event_ids)))
    return 1 if result["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
