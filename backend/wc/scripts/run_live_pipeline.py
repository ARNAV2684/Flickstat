"""
World Cup 2026 — Live Pipeline Runner
======================================
One command that runs every WC scraper + resolver + cache refresh in
dependency order. Mirrors the EPL `scripts/run_pipeline.py` pattern.

STEPS (run in order; each is independent — a failure logs + continues):
  Step 1 → Knockout resolve + BSD bridge + match-state sync
                                         (wc_matches: knockout team ids +
                                          bsd_event_id + kickoff + status/scores)
  Step 2 → BSD detail scrape             (wc_raw_bsd_* + live/odds snapshots)
  Step 3 → WhoScored events              (wc_raw_whoscored_matches + events)
  Step 4 → WhoScored lineups             (wc_raw_whoscored_lineups)
  Step 5 → Recompute standings           (wc_group_standings)
  Step 6 → Resolver pass                 (wc_player_external_ids[bsd] + wc_match_external_ids[whoscored])
  Step 7 → Revalidate frontend           (POST /api/revalidate, tag "wc")

Usage:
  python -m wc.scripts.run_live_pipeline                        # full cycle
  python -m wc.scripts.run_live_pipeline --steps 1,2,3          # subset
  python -m wc.scripts.run_live_pipeline --dry-run              # preview, no writes
  python -m wc.scripts.run_live_pipeline --revalidate-only      # bust frontend cache
  python -m wc.scripts.run_live_pipeline --stats                # table counts only
  python -m wc.scripts.run_live_pipeline --bsd-league-id 123    # override BSD league id

ENV:
  BSD_WC_LEAGUE_ID    — BSD's league_id for WC 2026 (found at kickoff)
  BSD_WC_DATE_FROM    — ISO date floor for BSD discovery (default 2026-06-11)
  REVALIDATE_SECRET   — bearer for /api/revalidate
  FRONTEND_URL        — base URL (default https://www.flickstat.com)

Run WARP OFF for the WhoScored steps (3, 4) — Cloudflare challenges WARP IPs.
"""

import argparse
import os
import sys
import time
from datetime import datetime

import httpx

from db.client import supabase
from utils.logger import get_logger

log = get_logger("wc.pipeline")


STEP_NAMES = {
    1: "Resolve knockout teams + BSD bridge + match-state sync",
    2: "BSD detail scrape",
    3: "WhoScored events",
    4: "WhoScored lineups",
    5: "Recompute standings",
    6: "Resolver pass (BSD players + WS matches + WS lineups)",
    7: "Ingest WC media + refresh radar MV + revalidate frontend",
}

DEPENDENCIES = {
    2: [1],      # detail scrape needs match-state for linked event ids
    5: [1],      # standings need final scores
    6: [2, 3],   # BSD bridge needs lineups (2); WS match bridge needs ws matches (3)
    7: [1, 2, 3, 4, 5, 6],
}


# ─── HELPERS ─────────────────────────────────────────────────────────────────

def _banner(step: int):
    log.info("")
    log.info("=" * 60)
    log.info(f"  STEP {step}: {STEP_NAMES[step]}")
    log.info("=" * 60)


def _success(step: int, elapsed: float):
    log.info(f"  OK Step {step} completed in {elapsed:.1f}s")


def _check_dependencies(steps: list[int]):
    for step in steps:
        missing = [d for d in DEPENDENCIES.get(step, []) if d not in steps]
        if missing:
            missing_names = ", ".join(f"{d} ({STEP_NAMES[d]})" for d in missing)
            log.warning(
                f"Step {step} usually follows: {missing_names} — proceeding"
            )


# ─── STEP RUNNERS ────────────────────────────────────────────────────────────

def run_step_1(bsd_league_id: int | None, date_from: str, dry_run: bool) -> list[int]:
    """Sync wc_matches state → resolve knockout teams → bridge BSD ids/kickoffs.

    Order matters, and it changed (July 2026): `sync_match_state` now runs FIRST
    so a match that just finished THIS cycle has its fresh status/score written
    before `resolve_knockout_teams` reads `wc_matches` — otherwise the knockout
    resolver was always one cycle behind (it saw last cycle's score), so a
    decisive Round-of-32 result didn't advance the winner into the next round's
    slot until the NEXT scrape cycle ran. `resolve_knockout_teams` then runs
    BEFORE the BSD bridge so a fixture that JUST got its team ids filled in this
    cycle can still be matched to its real BSD event + kickoff the SAME cycle
    (that ordering benefit is unaffected by moving the sync first).
    """
    if bsd_league_id is None:
        log.warning("  no BSD_WC_LEAGUE_ID — skipping match-state sync")
        return []
    if dry_run:
        log.info("  [dry-run] Would sync BSD events for league "
                 f"{bsd_league_id} from {date_from}, then resolve knockout teams "
                 "and bridge BSD ids/kickoffs")
        return []
    from wc.resolver.knockout import resolve_knockout_teams
    from wc.scripts.sync_bsd_matches import run as sync_bsd_matches
    from wc.scrapers.bsd import sync_match_state
    linked = sync_match_state(bsd_league_id, date_from)  # fresh scores/status first
    resolve_knockout_teams()      # now sees THIS cycle's result — no more 1-cycle lag
    sync_bsd_matches()            # bridge any newly-resolved fixture's bsd_event_id + kickoff
    return linked


def run_step_2(event_ids: list[int], dry_run: bool) -> None:
    """Per-event detail scrape (stats, shots, lineups, player-stats, odds), then a
    self-healing backfill that re-fetches any FINISHED match still missing
    player-stats (BSD's /player-stats/ is sometimes not ready right at FT)."""
    if dry_run:
        log.info(f"  [dry-run] Would detail-scrape {len(event_ids)} events + backfill gaps")
        return
    from wc.scrapers.bsd import BSDError, process_event_details, backfill_finished_gaps
    for eid in event_ids:
        try:
            process_event_details(eid)
        except BSDError as e:
            log.error(f"  FAIL event {eid}: {e}")
    if not event_ids:
        log.info("  no linked event_ids this cycle")
    backfill_finished_gaps()   # self-heal past gaps regardless of this cycle's events


def run_step_3(dry_run: bool) -> None:
    if dry_run:
        log.info("  [dry-run] Would scrape WhoScored events (all unscraped)")
        return
    from wc.scrapers.whoscored_events import main as ws_events_main
    ws_events_main()


def run_step_4(dry_run: bool) -> None:
    if dry_run:
        log.info("  [dry-run] Would scrape WhoScored lineups (all unscraped)")
        return
    from wc.scrapers.whoscored_lineups import main as ws_lineups_main
    ws_lineups_main()


def run_step_5(dry_run: bool) -> None:
    if dry_run:
        log.info("  [dry-run] Would recompute group standings")
        return
    from wc.seed.fixtures import recompute_standings
    recompute_standings()


def run_step_6(dry_run: bool) -> None:
    """Incremental resolver pass — two cheap, idempotent bridges:
    - phase_bsd: any NEW bsd_player_id that just appeared in a match lineup
      (late call-up / a player BSD only adds once they feature) → canonical via
      wc_player_external_ids. (Bulk pre-tournament bridge is wc.scrapers.bsd_squads.)
    - phase_matches: WhoScored match-id → canonical wc_matches via
      wc_match_external_ids(whoscored), so the match page's pass-network/heatmap
      readers can resolve the WhoScored events (otherwise orphaned)."""
    if dry_run:
        log.info("  [dry-run] Would run resolver pass (BSD players + WS matches + WS lineups)")
        return
    from wc.resolver.resolver import phase_bsd, phase_matches, phase_lineups
    phase_bsd()
    phase_matches()
    phase_lineups()   # bridge WhoScored lineup players missed by profile match (by shirt)


def run_step_7(dry_run: bool) -> None:
    if dry_run:
        log.info("  [dry-run] Would ingest WC YouTube media + POST /api/revalidate 'wc'")
        return

    # Ingest fresh YouTube highlights (FIFA channel) before busting the cache, so
    # the revalidate picks up newly-attributed match/nation clips. Non-fatal.
    sb_url = os.environ.get("SUPABASE_URL")
    sb_key = os.environ.get("SUPABASE_KEY")
    if sb_url and sb_key:
        # The function accepts the service-role key (SUPABASE_KEY here) or the
        # dedicated INGEST_SECRET; send the secret too when it is configured.
        headers = {"Authorization": f"Bearer {sb_key}"}
        ingest_secret = os.environ.get("INGEST_SECRET")
        if ingest_secret:
            headers["x-ingest-secret"] = ingest_secret
        try:
            with httpx.Client(timeout=180) as client:
                r = client.post(
                    f"{sb_url}/functions/v1/ingest-wc-trending-media?max=50",
                    headers=headers,
                )
            log.info(f"  WC media ingest: {r.status_code} {r.text[:200]}")
        except Exception as e:
            log.warning(f"  WC media ingest failed (non-fatal): {e}")
    else:
        log.warning("  SUPABASE_URL/KEY not set — skipping WC media ingest")

    # Refresh the player-radar materialized view (migration 0025) so the player
    # pages read up-to-date percentiles without computing them on each request.
    # CONCURRENTLY → never blocks reads; non-fatal so a refresh hiccup can't
    # abort the cache bust.
    try:
        supabase.rpc("refresh_wc_player_radar").execute()
        log.info("  OK Refreshed mv_wc_player_radar")
    except Exception as e:
        log.warning(f"  mv_wc_player_radar refresh failed (non-fatal): {e}")

    secret = os.environ.get("REVALIDATE_SECRET")
    base_url = os.environ.get("FRONTEND_URL", "https://www.flickstat.com")
    if not secret:
        log.warning("  REVALIDATE_SECRET not set — skipping revalidation")
        return
    url = f"{base_url}/api/revalidate"
    try:
        with httpx.Client(timeout=15) as client:
            resp = client.post(
                url,
                json={"tags": ["wc"]},
                headers={"Authorization": f"Bearer {secret}"},
            )
        if resp.status_code == 200:
            log.info(f"  OK Revalidated: {resp.json().get('revalidated', [])}")
        else:
            log.warning(f"  Revalidation failed ({resp.status_code}): {resp.text}")
    except Exception as e:
        log.warning(f"  Revalidation request failed: {e}")


# ─── STATS ───────────────────────────────────────────────────────────────────

def show_stats():
    tables = [
        ("wc_raw_bsd_matches",            "BSD"),
        ("wc_raw_bsd_shots",              "BSD"),
        ("wc_raw_bsd_player_stats",       "BSD"),
        ("wc_raw_bsd_lineups",            "BSD"),
        ("wc_live_snapshots",             "BSD-live"),
        ("wc_odds_snapshots",             "BSD-live"),
        ("wc_raw_whoscored_matches",      "WhoScored"),
        ("wc_raw_whoscored_events_players", "WhoScored"),
        ("wc_raw_whoscored_lineups",      "WhoScored"),
        ("wc_matches",                    "CANONICAL"),
        ("wc_group_standings",            "CANONICAL"),
    ]
    log.info("")
    log.info("=" * 60)
    log.info("  WC PIPELINE TABLE STATS")
    log.info("=" * 60)
    current_group = None
    for table, group in tables:
        if group != current_group:
            log.info(f"\n  [{group}]")
            current_group = group
        try:
            res = supabase.table(table).select("*", count="exact", head=True).execute()
            count = res.count if res.count is not None else "?"
        except Exception:
            count = "ERROR"
        log.info(f"    {table:<40} {count:>8} rows")
    log.info("")


# ─── DRIVER ──────────────────────────────────────────────────────────────────

def run_pipeline(
    steps: list[int],
    bsd_league_id: int | None,
    date_from: str,
    dry_run: bool,
) -> None:
    started_at = datetime.now()
    log.info("")
    log.info("=" * 60)
    log.info("  WC 2026 LIVE PIPELINE")
    log.info(f"  Started: {started_at:%Y-%m-%d %H:%M:%S}")
    log.info(f"  Steps:   {','.join(str(s) for s in steps)}")
    log.info(f"  Dry-run: {'YES' if dry_run else 'NO'}")
    log.info("=" * 60)

    _check_dependencies(steps)

    total_start = time.time()
    linked_events: list[int] = []

    for step in sorted(steps):
        _banner(step)
        t0 = time.time()
        try:
            if step == 1:
                linked_events = run_step_1(bsd_league_id, date_from, dry_run)
            elif step == 2:
                run_step_2(linked_events, dry_run)
            elif step == 3:
                run_step_3(dry_run)
            elif step == 4:
                run_step_4(dry_run)
            elif step == 5:
                run_step_5(dry_run)
            elif step == 6:
                run_step_6(dry_run)
            elif step == 7:
                run_step_7(dry_run)
            else:
                log.warning(f"  Unknown step {step} — skipping")
                continue
            _success(step, time.time() - t0)
        except KeyboardInterrupt:
            log.warning(f"\n  Pipeline interrupted at Step {step}.")
            sys.exit(1)
        except Exception as exc:
            log.error(f"  FAILED Step {step} ({STEP_NAMES[step]}): {exc}")
            log.error(f"  Resume with: python -m wc.scripts.run_live_pipeline --steps {step}")
            # Continue with subsequent steps — each is independent.

    total = time.time() - total_start
    log.info("")
    log.info("=" * 60)
    log.info(f"  WC PIPELINE COMPLETE in {total:.1f}s")
    log.info("=" * 60)


# ─── CLI ─────────────────────────────────────────────────────────────────────

def main() -> int:
    ap = argparse.ArgumentParser(description="WC 2026 live pipeline runner")
    ap.add_argument(
        "--steps", type=str,
        default=",".join(str(i) for i in range(1, 8)),
        help="Comma-separated step numbers (default: 1-7)",
    )
    ap.add_argument("--dry-run", action="store_true", help="Preview without writes")
    ap.add_argument("--revalidate-only", action="store_true", help="Only run step 7")
    ap.add_argument("--stats", action="store_true", help="Print table counts and exit")
    ap.add_argument(
        "--bsd-league-id", type=int,
        default=None,
        help="BSD league_id for WC (or set BSD_WC_LEAGUE_ID env var)",
    )
    ap.add_argument(
        "--date-from", type=str,
        default=os.environ.get("BSD_WC_DATE_FROM", "2026-06-11"),
        help="ISO date floor for BSD event discovery",
    )
    args = ap.parse_args()

    if args.stats:
        show_stats()
        return 0

    if args.revalidate_only:
        steps = [7]
    else:
        try:
            steps = [int(s.strip()) for s in args.steps.split(",")]
        except ValueError:
            log.error(f"Invalid --steps value: {args.steps!r}")
            return 1
        invalid = [s for s in steps if s not in STEP_NAMES]
        if invalid:
            log.error(f"Invalid step numbers: {invalid}. Valid: 1–7")
            return 1

    bsd_league_id = args.bsd_league_id
    if bsd_league_id is None:
        env_id = os.environ.get("BSD_WC_LEAGUE_ID")
        bsd_league_id = int(env_id) if env_id else None

    run_pipeline(
        steps=steps,
        bsd_league_id=bsd_league_id,
        date_from=args.date_from,
        dry_run=args.dry_run,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
