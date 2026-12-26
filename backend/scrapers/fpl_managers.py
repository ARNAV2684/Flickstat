"""
Lens Data Platform — FPL Manager History
==========================================
Saves one linked FPL manager's season into the tables from migration 0151:

    fpl_manager_gameweeks          squad, captain, chip, points, rank per gameweek
    fpl_manager_transfers          every transfer this season
    fpl_manager_seasons            the gameweek they started in
    fpl_manager_past_seasons       final points and rank in earlier seasons
    fpl_manager_league_standings   mini-league rank, latest gameweek only
    fpl_manager_memberships        opened as 'linked' the first time we see them
    fpl_ingest_runs / _failures    what this run did, and what it could not get

Meant to run WEEKLY. Each run saves every settled gameweek that is not saved
yet, so the first run backfills the season, later runs add one gameweek, and a
missed or half-failed run is repaired by the next.

ONLY SETTLED GAMEWEEKS (finished AND data_checked). Before that, points are
provisional, and rows here are written once and never updated.

NEVER OVERWRITES. Writes are ON CONFLICT DO NOTHING, so re-running is safe (DB5
in FPL_MANAGER_DATASET_DB_DESIGN.md). Points FPL corrects after data_checked are
therefore not picked up.

MINI-LEAGUE RANKS CANNOT BE BACKFILLED. FPL serves only the rank as it is now,
so it is saved for the latest settled gameweek, and only while no later
gameweek has started. A missed week stays missing.

PLAYERS ARE STORED BY `code`, NOT `id`. Picks and transfers carry FPL's element
id, which is reassigned every season.

The team page does not read these tables. It calls FPL directly
(frontend/lib/fpl), so a user who links today sees their team before this runs.

Usage:
    python -m scrapers.fpl_managers --manager-id 1234567 --dry-run
    python -m scrapers.fpl_managers --manager-id 1234567
"""

import argparse
import sys
from datetime import datetime, timezone

from db.client import supabase
from fantasy.api.client import FplApiError
from fantasy.services.master import (
    get_bootstrap,
    get_manager,
    get_manager_history,
    get_manager_transfers,
    get_picks,
)
from scrapers.fpl import _season_start_year
from utils.logger import get_logger

log = get_logger(__name__)

_SQUAD_SIZE = 15


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


# ─── Payload -> rows ─────────────────────────────────────────────────

def settled_events(events: list[dict]) -> list[int]:
    """Gameweeks whose points are final, oldest first."""
    return sorted(e["id"] for e in events
                  if e.get("finished") and e.get("data_checked"))


def gameweek_row(manager_id: int, season: int, history: dict, picks: dict,
                 codes: dict[int, int]) -> dict:
    """One fpl_manager_gameweeks row, without run_id.

    `history` is that gameweek's entry in history.current. Raises on a squad
    that is not 15 players with a captain and a vice: the table refuses those
    too, and a clear message here beats a constraint name.
    """
    squad = sorted(picks.get("picks") or [], key=lambda p: p["position"])
    captain = [i for i, p in enumerate(squad, 1) if p.get("is_captain")]
    vice = [i for i, p in enumerate(squad, 1) if p.get("is_vice_captain")]
    if len(squad) != _SQUAD_SIZE or len(captain) != 1 or len(vice) != 1:
        raise ValueError(
            f"GW{history['event']}: unexpected squad — {len(squad)} players, "
            f"{len(captain)} captains, {len(vice)} vice-captains"
        )
    subs = picks.get("automatic_subs") or []
    return {
        "manager_id":        manager_id,
        "season_start_year": season,
        "event":             history["event"],
        "points":            history.get("points"),
        "total_points":      history.get("total_points"),
        "gw_rank":           history.get("rank"),
        "overall_rank":      history.get("overall_rank"),
        "points_on_bench":   history.get("points_on_bench"),
        "bank":              history.get("bank"),
        "team_value":        history.get("value"),
        "event_transfers":   history.get("event_transfers"),
        "transfers_cost":    history.get("event_transfers_cost"),
        "active_chip":       picks.get("active_chip"),
        "captain_slot":      captain[0],
        "vice_slot":         vice[0],
        "pick_codes":        [codes[p["element"]] for p in squad],
        "multipliers":       [p["multiplier"] for p in squad],
        "autosub_in":        [codes[s["element_in"]] for s in subs] or None,
        "autosub_out":       [codes[s["element_out"]] for s in subs] or None,
    }


def transfer_row(manager_id: int, season: int, t: dict,
                 codes: dict[int, int]) -> dict:
    return {
        "manager_id":        manager_id,
        "season_start_year": season,
        "event":             t["event"],
        "transfer_time":     t["time"],
        "code_in":           codes[t["element_in"]],
        "code_out":          codes[t["element_out"]],
        "price_in":          t["element_in_cost"],
        "price_out":         t["element_out_cost"],
    }


def past_season_row(manager_id: int, p: dict) -> dict:
    return {
        "manager_id":   manager_id,
        "season_name":  p["season_name"],
        "total_points": p.get("total_points"),
        "overall_rank": p.get("rank"),
    }


def league_rows(manager_id: int, season: int, latest: int,
                entry: dict) -> list[dict]:
    """Ranks in classic mini-leagues, or nothing once a later gameweek starts.

    `league_type` 's' is a league FPL puts everyone in (overall, country,
    supported club), not one the manager joined, so those are left out.
    """
    if entry.get("current_event") != latest:
        return []
    return [{
        "manager_id":        manager_id,
        "season_start_year": season,
        "event":             latest,
        "league_id":         lg["id"],
        "entry_rank":        lg.get("entry_rank"),
        "entry_last_rank":   lg.get("entry_last_rank"),
    } for lg in (entry.get("leagues") or {}).get("classic", [])
        if lg.get("league_type") != "s"]


# ─── Database ────────────────────────────────────────────────────────

def _insert_new(table: str, rows: list[dict], key: str) -> None:
    """Insert, silently skipping rows whose key is already stored."""
    if rows:
        supabase.table(table).upsert(
            rows, on_conflict=key, ignore_duplicates=True
        ).execute()


def _is_linked(manager_id: int) -> bool:
    return bool(supabase.table("profiles").select("fpl_manager_id")
                .eq("fpl_manager_id", manager_id).limit(1).execute().data)


def _saved_events(manager_id: int, season: int) -> set[int]:
    rows = (supabase.table("fpl_manager_gameweeks").select("event")
            .eq("manager_id", manager_id).eq("season_start_year", season)
            .execute().data)
    return {r["event"] for r in rows}


def _open_membership(manager_id: int, season: int, event: int) -> None:
    """Record why we track this manager, if no open 'linked' row says so.

    fpl_reconcile_linked_memberships() does this for EVERY linked profile at
    once, so it is not used while the script covers a single manager. A row
    closed in this same gameweek is reopened, as that function does.
    """
    table = supabase.table("fpl_manager_memberships")
    if (table.select("manager_id").eq("manager_id", manager_id)
            .eq("cohort", "linked").is_("to_season", "null")
            .limit(1).execute().data):
        return
    supabase.table("fpl_manager_memberships").upsert({
        "manager_id":   manager_id,
        "cohort":       "linked",
        "drawn_season": season,
        "from_season":  season,
        "from_event":   event,
        "to_season":    None,
        "to_event":     None,
    }, on_conflict="manager_id,cohort,drawn_season,from_season,from_event").execute()


def _record_failures(manager_id: int, season: int, failed: dict[int, str],
                     captured: list[int]) -> None:
    table = "fpl_ingest_failures"
    if failed:
        before = {r["event"]: r["attempts"] for r in
                  supabase.table(table).select("event,attempts")
                  .eq("manager_id", manager_id).eq("season_start_year", season)
                  .in_("event", list(failed)).execute().data}
        supabase.table(table).upsert([{
            "manager_id":        manager_id,
            "season_start_year": season,
            "event":             event,
            "last_error":        error[:500],
            "last_attempt_at":   _now(),
            "attempts":          before.get(event, 0) + 1,
            "resolved_at":       None,
        } for event, error in failed.items()],
            on_conflict="season_start_year,event,manager_id").execute()
    if captured:
        (supabase.table(table).update({"resolved_at": _now()})
         .eq("manager_id", manager_id).eq("season_start_year", season)
         .in_("event", captured).is_("resolved_at", "null").execute())


# ─── Run ─────────────────────────────────────────────────────────────

def run(manager_id: int, dry_run: bool = False) -> dict:
    if not _is_linked(manager_id):
        raise RuntimeError(
            f"Manager {manager_id} is not linked on any profile. Only linked "
            f"managers are stored."
        )

    bootstrap = get_bootstrap()
    season = _season_start_year(bootstrap["events"])
    settled = settled_events(bootstrap["events"])
    if not settled:
        log.info("No settled gameweek yet this season — nothing to save")
        return {"saved": 0, "failed": 0, "written": False}
    latest = settled[-1]
    codes = {p["id"]: p["code"] for p in bootstrap["elements"]}

    entry = get_manager(manager_id)
    history = get_manager_history(manager_id)
    transfers = [transfer_row(manager_id, season, t, codes)
                 for t in get_manager_transfers(manager_id)]
    past = [past_season_row(manager_id, p) for p in history.get("past", [])]
    leagues = league_rows(manager_id, season, latest, entry)

    # history.current holds only gameweeks they played, so a late joiner is not
    # chased for the weeks before they started.
    played = {h["event"]: h for h in history.get("current", [])}
    saved = _saved_events(manager_id, season)
    missing = [e for e in settled if e in played and e not in saved]
    log.info(f"Manager {manager_id} | season {season}/{(season + 1) % 100:02d} | "
             f"latest settled GW{latest} | {len(saved)} gameweeks already saved, "
             f"{len(missing)} to fetch")

    rows: list[dict] = []
    failed: dict[int, str] = {}
    for event in missing:
        try:
            rows.append(gameweek_row(manager_id, season, played[event],
                                     get_picks(manager_id, event), codes))
        except (FplApiError, ValueError, KeyError) as e:
            # One bad gameweek must not lose the others; the next run retries it.
            log.warning(f"  GW{event} failed: {e!r}")
            failed[event] = repr(e)

    log.info(f"  {len(rows)} gameweeks | {len(transfers)} transfers | "
             f"{len(past)} past seasons | {len(leagues)} mini-league ranks | "
             f"{len(failed)} failed")
    if not leagues and entry.get("current_event") != latest:
        log.info(f"  mini-league ranks skipped: GW{entry.get('current_event')} "
                 f"has started, so FPL no longer serves the GW{latest} ranks")

    result = {"saved": len(rows), "failed": len(failed), "written": not dry_run}
    if dry_run:
        for r in rows:
            log.info(f"    GW{r['event']}: {r['points']} pts, total "
                     f"{r['total_points']}, rank {r['overall_rank']}, "
                     f"chip {r['active_chip'] or '-'}")
        log.info("DRY RUN — nothing written")
        return result

    _open_membership(manager_id, season, latest)
    _insert_new("fpl_manager_seasons", [{
        "manager_id":        manager_id,
        "season_start_year": season,
        "started_event":     entry.get("started_event"),
    }], "manager_id,season_start_year")
    _insert_new("fpl_manager_past_seasons", past, "manager_id,season_name")
    _insert_new("fpl_manager_transfers", transfers,
                "manager_id,season_start_year,transfer_time,code_in")
    _insert_new("fpl_manager_league_standings", leagues,
                "manager_id,season_start_year,event,league_id")

    if missing:
        # expected/captured/failed count manager-gameweeks.
        run_id = supabase.table("fpl_ingest_runs").insert({
            "season_start_year": season,
            "event":             latest,
            "kind":              "weekly" if missing == [latest] else "backfill",
            "expected":          len(missing),
        }).execute().data[0]["run_id"]
        _insert_new("fpl_manager_gameweeks",
                    [{**r, "run_id": run_id} for r in rows],
                    "manager_id,season_start_year,event")
        _record_failures(manager_id, season, failed, [r["event"] for r in rows])
        supabase.table("fpl_ingest_runs").update({
            "finished_at": _now(),
            "captured":    len(rows),
            "failed":      len(failed),
        }).eq("run_id", run_id).execute()

    log.info("FPL manager history saved")
    return result


def main() -> None:
    ap = argparse.ArgumentParser(description="Save one linked FPL manager's season")
    ap.add_argument("--manager-id", type=int, required=True, help="FPL team id")
    ap.add_argument("--dry-run", action="store_true", help="Fetch, write nothing")
    args = ap.parse_args()
    result = run(args.manager_id, dry_run=args.dry_run)
    # Everything that could be saved has been. The exit code is so that a
    # scheduled run with a gap shows up red.
    if result["failed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
