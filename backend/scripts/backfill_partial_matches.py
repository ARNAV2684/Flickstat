"""
One-off backfill: re-scrape WhoScored events for matches that were
captured mid-game (partial event feeds).

Background
----------
On 2026-04-18, two matches were scraped BEFORE full-time, leaving the
`raw_whoscored_events_players` table with partial event feeds:

    - 1903365  Chelsea vs Manchester United   (events only up to minute 50)
    - 1903382  Tottenham vs Brighton           (events only up to minute 81)

Both are missing the `PostGame` period, and their event counts are far
below the ~1400-1500 that complete EPL matches have. Because the normal
scraper's resume guard (`get_scraped_match_ids`) considers any match with
events as "done", these matches will never be re-picked-up by
`scrapers.whoscored_events.main()` on their own.

This script
-----------
 1. Deletes the partial WhoScored event rows for the 2 target match IDs.
 2. Deletes `team_analytics_cache` rows for the 4 affected teams
    (Chelsea, Manchester United, Tottenham, Brighton) so stale JSONB
    built from the partial events is wiped.
 3. Re-scrapes the 2 matches via the existing
    `scrapers.whoscored_events.process_match()` function (which now sees
    them as unscraped thanks to step 1).
 4. Calls `public.refresh_all_caches()` to rebuild the 3 materialized views
    and truncate team_analytics_cache entirely.

After the script finishes, hit the Next.js `/api/revalidate` endpoint on
the deployed frontend with the match + team tags (see README at bottom).

Idempotency
-----------
Safe to re-run. The delete step + upsert semantics on
`whoscored_event_id` (`{game_id}_{idx}`) mean repeated runs converge on
the same final state.

Usage
-----
    cd backend
    python -m scripts.backfill_partial_matches

Understat / lineups / matches-table data is already complete for both
games — we do NOT touch those tables.
"""
from __future__ import annotations

import argparse
import sys

from db.client import supabase
from scrapers.whoscored_events import load_schedule, process_match
from utils.logger import get_logger

logger = get_logger("scripts.backfill_partial_matches")

# ─── TARGET MATCHES ────────────────────────────────────────────────────────
#
# Verified partial on 2026-04-19 via:
#   SELECT match_id_ws, COUNT(*), MIN(minute), MAX(minute),
#          string_agg(DISTINCT period, ',') AS periods
#   FROM raw_whoscored_events_players
#   WHERE match_id_ws IN ('1903365','1903382') GROUP BY 1;
#
#   1903365  Chelsea v Man Utd     768 events   0-50 min   FirstHalf,SecondHalf,PreMatch   (no PostGame)
#   1903382  Tottenham v Brighton 1193 events   0-81 min   FirstHalf,SecondHalf,PreMatch   (no PostGame)
#
TARGET_MATCH_IDS: list[int] = [1903365, 1903382]

# Substrings to match `teams.name` case-insensitively (team names are stored
# in their long canonical form, e.g. "Chelsea FC", "Brighton & Hove Albion",
# "Tottenham Hotspur"). We use ILIKE patterns so this works regardless of
# the full form. Mapping of team → match:
#   Chelsea, Manchester United → 1903365
#   Tottenham, Brighton        → 1903382
AFFECTED_TEAM_PATTERNS: list[str] = [
    "%chelsea%",
    "%manchester united%",
    "%tottenham%",
    "%brighton%",
]


# ─── STEP 1: DELETE PARTIAL ROWS ───────────────────────────────────────────

def delete_partial_events(match_ids: list[int]) -> None:
    """Wipe partial event rows for the given WhoScored match IDs."""
    ids_as_text = [str(mid) for mid in match_ids]
    logger.info(f"Deleting partial events for match_id_ws in {ids_as_text}...")
    res = (
        supabase.table("raw_whoscored_events_players")
        .delete()
        .in_("match_id_ws", ids_as_text)
        .execute()
    )
    deleted = len(res.data) if res.data else 0
    logger.info(f"Deleted {deleted} event rows")


def delete_team_analytics_cache(team_patterns: list[str]) -> None:
    """Wipe `team_analytics_cache` rows for any team whose name matches one
    of the given ILIKE patterns. Uses an RPC-free approach: collect
    lens_team_ids with one query per pattern, union them, then delete.

    We use ILIKE patterns so we don't have to hardcode the exact team-name
    string (e.g. "Chelsea FC" vs "Chelsea" vs "Chelsea F.C.").
    """
    logger.info(f"Resolving lens_team_id for patterns {team_patterns}...")

    lens_team_ids: set[str] = set()
    resolved_names: list[str] = []
    for pattern in team_patterns:
        res = (
            supabase.table("teams")
            .select("lens_team_id, name")
            .ilike("name", pattern)
            .execute()
        )
        for t in res.data or []:
            lens_team_ids.add(t["lens_team_id"])
            resolved_names.append(t["name"])

    if not lens_team_ids:
        logger.warning(f"No teams matched patterns {team_patterns} — skipping cache wipe")
        return

    logger.info(f"Resolved teams: {resolved_names}")

    unmatched = [
        p for p in team_patterns
        if not any(p.strip("%").lower() in n.lower() for n in resolved_names)
    ]
    if unmatched:
        logger.warning(f"Patterns with no match (check `teams.name`): {unmatched}")

    res = (
        supabase.table("team_analytics_cache")
        .delete()
        .in_("lens_team_id", list(lens_team_ids))
        .execute()
    )
    deleted = len(res.data) if res.data else 0
    logger.info(f"Deleted {deleted} team_analytics_cache rows")


# ─── STEP 2: RE-SCRAPE ─────────────────────────────────────────────────────

def rescrape(match_ids: list[int]) -> None:
    """Re-run process_match() for each target match."""
    logger.info("Loading WhoScored schedule (one-time fetch)...")
    _, schedule_map = load_schedule()

    for mid in match_ids:
        if mid not in schedule_map:
            logger.error(
                f"Match {mid} not in schedule_map — skipping. "
                f"(Is SEASON=2025 still correct in whoscored_events.py?)"
            )
            continue
        logger.info(f"--- Re-scraping match {mid} ---")
        try:
            process_match(mid, schedule_map[mid])
        except Exception as e:
            logger.exception(f"process_match({mid}) failed: {e}")


# ─── STEP 3: BUST DB CACHES ────────────────────────────────────────────────

def refresh_caches() -> None:
    """Call the Supabase RPC that refreshes matviews + truncates cache."""
    logger.info("Calling refresh_all_caches() RPC...")
    try:
        supabase.rpc("refresh_all_caches").execute()
        logger.info("refresh_all_caches() completed")
    except Exception as e:
        logger.warning(f"refresh_all_caches() failed: {e}")


# ─── STEP 4: POST-RUN VERIFICATION HINT ────────────────────────────────────

def print_verification_snippet() -> None:
    logger.info("=" * 70)
    logger.info("Backfill done. Run this SQL in Supabase to verify:")
    logger.info("")
    logger.info("  SELECT match_id_ws, COUNT(*) AS events,")
    logger.info("         MIN(minute) AS min_min, MAX(minute) AS max_min,")
    logger.info("         string_agg(DISTINCT period, ',') AS periods")
    logger.info("  FROM raw_whoscored_events_players")
    logger.info("  WHERE match_id_ws IN ('1903365','1903382')")
    logger.info("  GROUP BY match_id_ws;")
    logger.info("")
    logger.info("Expect: ~1400+ events, max_min >= 90, PostGame in periods.")
    logger.info("")
    logger.info("Then bust frontend caches by POSTing to /api/revalidate with")
    logger.info("tags: match, team, and the per-match slugs.")
    logger.info("=" * 70)


# ─── MAIN ──────────────────────────────────────────────────────────────────

def main(match_ids: list[int]) -> int:
    logger.info("=" * 70)
    logger.info("  BACKFILL — partial WhoScored matches re-scrape")
    logger.info(f"  Targets: {match_ids}")
    logger.info("=" * 70)

    delete_partial_events(match_ids)
    delete_team_analytics_cache(AFFECTED_TEAM_PATTERNS)
    rescrape(match_ids)
    refresh_caches()
    print_verification_snippet()
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--match-ids",
        type=int,
        nargs="+",
        default=TARGET_MATCH_IDS,
        help=(
            "WhoScored match IDs to re-scrape. "
            f"Default: {TARGET_MATCH_IDS}. "
            "Example: --match-ids 1903365"
        ),
    )
    args = parser.parse_args()
    sys.exit(main(args.match_ids))
