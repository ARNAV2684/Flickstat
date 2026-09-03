"""
Lens Data Platform — FPL Daily Pipeline
=========================================
    1. scrapers.fpl            bootstrap-static + fixtures -> raw_fpl_*
    2. resolver.resolver_fpl   FPL ids -> canonical players/teams + DOB audit

Deliberately NOT a step inside scripts/run_pipeline.py. That pipeline runs
per-league on matchdays and carries a browser stack; this one is EPL-only,
runs daily whether or not anybody played, and needs nothing but HTTPS. The
repo already splits scheduled work by cadence rather than by subject --
scheduled-wc-live vs scheduled-wc-analysis exist for the same reason.

WHEN THIS RUNS. Once a day, after FPL's price-change window (~01:30 UTC).
Prices move once per day at a known time, so a single well-placed run captures
every change exactly once. Injury news moves continuously and a daily snapshot
is what we chose to accept; a second intra-day pass is a later decision, not a
missing piece.

Run from backend/:
    python -m scripts.run_fpl_pipeline
    python -m scripts.run_fpl_pipeline --dry-run
    python -m scripts.run_fpl_pipeline --skip-resolver
"""

import argparse
import sys
import time

from utils.logger import get_logger

log = get_logger(__name__)


def main() -> int:
    ap = argparse.ArgumentParser(description="FPL daily pipeline")
    ap.add_argument("--dry-run", action="store_true",
                    help="Fetch and report; write nothing")
    ap.add_argument("--skip-resolver", action="store_true",
                    help="Ingest only, leave identity mapping alone")
    args = ap.parse_args()

    started = time.time()
    log.info("=" * 62)
    log.info("FPL PIPELINE" + ("  (DRY RUN)" if args.dry_run else ""))
    log.info("=" * 62)

    # Imported here rather than at module scope so --help works without
    # database credentials present.
    from scrapers import fpl
    from resolver import resolver_fpl

    log.info("[1/2] Ingest")
    try:
        ingest = fpl.run(dry_run=args.dry_run)
    except Exception as e:
        # A failed fetch must not leave the resolver mapping against a
        # half-written table, and must fail the CI job loudly rather than
        # logging DONE over a silent no-op.
        log.error(f"  ingest FAILED: {e}")
        return 1

    if args.skip_resolver:
        log.info("[2/2] Resolver skipped")
        resolved = None
    else:
        log.info("[2/2] Resolve identity")
        try:
            resolved = resolver_fpl.run(dry_run=args.dry_run)
        except Exception as e:
            log.error(f"  resolver FAILED: {e}")
            return 1

    log.info("-" * 62)
    log.info(f"  players {ingest['elements']} | clubs {ingest['teams']} | "
             f"gameweeks {ingest['events']} | fixtures {ingest['fixtures']}")
    log.info(f"  changes: {ingest['price_changes']} price, "
             f"{ingest['status_changes']} availability")
    log.info(f"  daily series: {ingest['daily_rows']} player rows | "
             f"{ingest['total_players']:,} FPL managers")
    if resolved:
        p = resolved["players"]
        log.info(f"  mapped {p['mapped']} new, {p['skipped']} existing, "
                 f"{p['unmatched_active']} unmatched active "
                 f"({p['unmatched_gone']} left the league)")
        if resolved["audit_wrong"]:
            log.warning(f"  DOB audit dropped {resolved['audit_wrong']} wrong mapping(s)")
    log.info(f"  done in {time.time() - started:.1f}s")
    log.info("=" * 62)
    return 0


if __name__ == "__main__":
    sys.exit(main())
