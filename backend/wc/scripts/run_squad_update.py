"""
World Cup 2026 — Squad-update runner (one command for squad churn)
==================================================================
When a squad changes (injury replacement, late call-up — e.g. Wesley out,
Ederson in for Brazil), run this. It chains the full idempotent re-resolution in
the correct order so adds/cuts/revivals reconcile automatically:

  1. transfermarkt  --resume     raw TM (additive — new player added, cuts kept)
  2. whoscored_profiles          WS profiles for new players (checkpoint = resume)
  3. dob-audit                   wrong-match backstop (warn-only)
  4. transfermarkt  --snapshot   record the CURRENT call-up (the finals gate)
  5. resolver       --phase all  promote new → wc_players, soft-delete cuts, map WS+BSD
  6. thesportsdb    --players-only   photo/cutout for the new player
  7. bsd_squads                  bridge the new player's bsd_player_id

WARP must be OFF (step 2 hits WhoScored's Cloudflare).

Usage (run from backend/):
  python -m wc.scripts.run_squad_update                 # all 48 (full, slow)
  python -m wc.scripts.run_squad_update --teams BRA     # just Brazil (fast — typical)
  python -m wc.scripts.run_squad_update --teams BRA,ARG
  python -m wc.scripts.run_squad_update --dry-run       # print the plan, run nothing
  python -m wc.scripts.run_squad_update --from 5        # resume at a step
  python -m wc.scripts.run_squad_update --continue-on-error
"""

import argparse
import subprocess
import sys
import time

from db.client import supabase
from utils.logger import get_logger

log = get_logger("wc.squad_update")


def _fetch_col(table: str, col: str, order_col: str) -> list:
    rows, start, step = [], 0, 1000
    while True:
        data = (supabase.table(table).select(col).order(order_col)
                .range(start, start + step - 1).execute().data or [])
        rows.extend(data)
        if len(data) < step:
            return rows
        start += step


def dob_audit() -> None:
    """Every stored WS profile was scraped FOR a TM player, so a correct match's
    dob_ws must equal some TM dob_tm. Rows that don't = candidate wrong matches.
    Warn-only — surfaces them for a human (see backend/CLAUDE.md dob-audit)."""
    tm_dobs = {r["dob_tm"] for r in _fetch_col(
        "wc_raw_transfermarkt_players", "dob_tm", "player_id_tm") if r.get("dob_tm")}
    ws = _fetch_col("wc_raw_whoscored_player_profiles",
                    "player_id_ws,name_ws,dob_ws", "player_id_ws")
    orphans = [w for w in ws if w.get("dob_ws") and w["dob_ws"] not in tm_dobs]
    if not orphans:
        log.info("  dob-audit clean (every WS dob matches a TM dob)")
        return
    log.warning(f"  dob-audit: {len(orphans)} WS profiles with no matching TM dob "
                f"(possible wrong matches — review):")
    for w in orphans[:20]:
        log.warning(f"    ws {w['player_id_ws']} {w.get('name_ws')!r} dob {w['dob_ws']}")
    if len(orphans) > 20:
        log.warning(f"    ... and {len(orphans)-20} more")


def build_steps(teams: str | None) -> list[dict]:
    t = (["--teams", teams] if teams else [])
    return [
        {"n": 1, "label": "Transfermarkt --resume", "argv": ["wc.scrapers.transfermarkt", "--resume", *t]},
        {"n": 2, "label": "WhoScored profiles (resume)", "argv": ["wc.scrapers.whoscored_profiles", *t]},
        {"n": 3, "label": "dob-audit", "audit": True},
        {"n": 4, "label": "Transfermarkt --snapshot", "argv": ["wc.scrapers.transfermarkt", "--snapshot", *t]},
        {"n": 5, "label": "Resolver --phase all", "argv": ["wc.resolver.resolver", "--phase", "all"]},
        {"n": 6, "label": "TheSportsDB --players-only", "argv": ["wc.enrichment.thesportsdb", "--players-only"]},
        {"n": 7, "label": "BSD squad harvest + resolve", "argv": ["wc.scrapers.bsd_squads"]},
    ]


def main() -> int:
    ap = argparse.ArgumentParser(description="WC squad-update runner")
    ap.add_argument("--teams", type=str, default=None,
                    help="Comma FIFA codes to scope steps 1/2/4 (e.g. BRA). Steps 5-7 are global.")
    ap.add_argument("--dry-run", action="store_true", help="Print the plan, run nothing")
    ap.add_argument("--from", dest="from_step", type=int, default=1, help="Start at step N")
    ap.add_argument("--skip", type=str, default="", help="Comma step numbers to skip")
    ap.add_argument("--continue-on-error", action="store_true",
                    help="Keep going if a step fails (default: stop)")
    args = ap.parse_args()

    skip = {int(s) for s in args.skip.split(",") if s.strip()}
    steps = build_steps(args.teams)

    log.info("=" * 60)
    log.info("  WC SQUAD UPDATE")
    log.info(f"  teams: {args.teams or 'ALL 48'} | from step {args.from_step}"
             f"{' | DRY-RUN' if args.dry_run else ''}")
    log.info("  (WARP must be OFF for step 2 — WhoScored Cloudflare)")
    log.info("=" * 60)

    t0 = time.time()
    for s in steps:
        if s["n"] < args.from_step or s["n"] in skip:
            log.info(f"  -- skip step {s['n']}: {s['label']}")
            continue
        log.info("")
        log.info(f"STEP {s['n']}: {s['label']}")
        if args.dry_run:
            log.info(f"  [dry-run] {'audit' if s.get('audit') else 'python -m ' + ' '.join(s['argv'])}")
            continue

        st = time.time()
        if s.get("audit"):
            try:
                dob_audit()
            except Exception as e:
                log.warning(f"  dob-audit failed (non-fatal): {e}")
        else:
            rc = subprocess.run([sys.executable, "-m", *s["argv"]]).returncode
            if rc != 0:
                log.error(f"  STEP {s['n']} FAILED (exit {rc})")
                if not args.continue_on_error:
                    log.error(f"  Stopping. Fix + resume:  --from {s['n']}"
                              + (f" --teams {args.teams}" if args.teams else ""))
                    return 1
        log.info(f"  OK step {s['n']} in {time.time()-st:.0f}s")

    log.info("")
    log.info("=" * 60)
    log.info(f"  SQUAD UPDATE COMPLETE in {time.time()-t0:.0f}s")
    log.info("=" * 60)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
