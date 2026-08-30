"""
Put a kickoff time on matches that were scraped before kickoff_utc existed.

WHY THIS IS NOT JUST "RE-RUN STEP 3"

Step 3's resume guard treats a match with events and a score as done and never
revisits it, so the rows most in need of a kickoff time — the ones already
scraped — are exactly the ones it skips. It also scrapes events, which is
~30-60 minutes per league for data we already hold.

This walks the same schedule the scraper walks and calls the same
insert_match(), so there is one definition of how a schedule row becomes a
database row. It fetches no events and touches no scores: insert_match() only
writes a score when one is handed to it, and we hand it none.

WHERE THE TIME COMES FROM

soccerdata's read_schedule()["date"] is datetime64[ns, UTC] — it has already
converted WhoScored's Europe/London startTime. See 0084_kickoff_utc.sql for the
evidence that the raw feed really is London and not UTC.

AFTER THIS, RUN THE RESOLVER

This fills raw_whoscored_matches only. matches.kickoff_utc is populated by
resolver.match_resolver, which now fills it for already-mapped rows:

    python -m scripts.backfill_kickoff_times --competition EPL
    python -m scripts.backfill_kickoff_times --competition LALIGA
    python -m resolver.match_resolver --competition EPL
    python -m resolver.match_resolver --competition LALIGA
"""

import argparse
import sys

import pandas as pd

from config.settings import DEFAULT_SEASON_START_YEAR
from db.client import supabase
from scrapers.whoscored_events import configure, load_schedule, insert_match
from utils.logger import get_logger

log = get_logger("scripts.backfill_kickoff_times")


def backfill(competition_code: str, season_start_year: int,
             dry_run: bool = False) -> None:
    cfg = configure(competition_code, season_start_year)
    log.info(f"Backfilling kickoff times for {cfg.competition_name} "
             f"{cfg.season} ({cfg.league})")

    _, schedule_map = load_schedule()

    missing_date = 0
    written = 0

    for game_id, row in schedule_map.items():
        if pd.isna(row.get("date")):
            # A schedule row with no date at all. Rare, but it must not be
            # written as a null over a date we already hold.
            missing_date += 1
            log.warning(f"  No date in schedule for game {game_id} "
                        f"({row.get('home_team', '?')} vs {row.get('away_team', '?')})")
            continue

        if dry_run:
            written += 1
            continue

        insert_match(row)
        written += 1

    log.info("")
    log.info(f"{'DRY RUN — would write' if dry_run else 'Wrote'}: {written}")
    if missing_date:
        log.info(f"Skipped (no date in schedule):  {missing_date}")

    if not dry_run:
        # Report what actually landed rather than what we attempted. A count
        # short of the schedule means rows failed to upsert, which is worth
        # seeing here instead of discovering as blank cards later.
        res = (supabase.table("raw_whoscored_matches")
               .select("whoscored_match_id", count="exact")
               .eq("competition", cfg.competition_name)
               .eq("season", cfg.season)
               .not_.is_("kickoff_utc", "null")
               .execute())
        log.info(f"raw_whoscored_matches with a kickoff time: {res.count}")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--competition", default="EPL",
                    help="Competition code, e.g. EPL or LALIGA")
    ap.add_argument("--season", type=int, default=DEFAULT_SEASON_START_YEAR,
                    help="Season start year")
    ap.add_argument("--dry-run", action="store_true",
                    help="Report what would be written without writing")
    args = ap.parse_args()

    try:
        backfill(args.competition, args.season, args.dry_run)
    except ValueError as e:
        log.error(str(e))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
