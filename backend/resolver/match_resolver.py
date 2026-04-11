"""
Lens Data Platform — Match Resolver
=====================================
Resolves match identity across WhoScored and Understat, populating:
  - matches (canonical)
  - match_external_ids (mapping)

WhoScored is master (has competition field). Understat cross-linked by
date + normalized home team. Scores pulled from Understat.

Usage:
    python -m resolver.match_resolver              # Full run
    python -m resolver.match_resolver --dry-run    # Preview without writing
    python -m resolver.match_resolver --stats      # Show current table counts
"""

import sys
import argparse

from db.client import supabase
from utils.logger import get_logger

log = get_logger("resolver.match_resolver")

# ─── TEAM NAME NORMALIZATION ────────────────────────────

# Understat → WhoScored canonical form
TEAM_ALIASES = {
    "wolverhampton wanderers": "wolves",
    "newcastle united": "newcastle",
}


def normalize_team(name: str) -> str:
    """Normalize team name to WhoScored canonical form."""
    if not name:
        return ""
    low = name.lower().strip()
    return TEAM_ALIASES.get(low, low)


# ─── DATA LOADING ───────────────────────────────────────

def paginated_load(table: str, select: str = "*") -> list:
    """Load all rows from a table with pagination."""
    rows = []
    offset = 0
    while True:
        res = supabase.table(table).select(select).range(offset, offset + 999).execute()
        if not res.data:
            break
        rows.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000
    return rows


def load_existing_match_externals() -> set:
    """Load already-mapped (provider, external_id) pairs to support idempotency."""
    rows = paginated_load("match_external_ids", "provider, external_id")
    return {(r["provider"], r["external_id"]) for r in rows}


# ─── MAIN RESOLVER ──────────────────────────────────────

def resolve_matches(dry_run: bool = False):
    log.info("Loading raw match data...")
    ws_matches = paginated_load("raw_whoscored_matches")
    us_matches = paginated_load("raw_understat_matches")
    already_mapped = load_existing_match_externals()

    log.info(f"  WhoScored matches: {len(ws_matches)}")
    log.info(f"  Understat matches: {len(us_matches)}")
    log.info(f"  Already mapped:    {len(already_mapped)}")

    # Build US lookup: (date, normalized_home) → US match row
    us_lookup = {}
    for us in us_matches:
        key = (us["match_date_us"], normalize_team(us["home_team_us"]))
        us_lookup[key] = us

    # Track stats
    ws_created = 0
    ws_skipped = 0
    us_linked = 0
    us_orphan = 0
    scores_filled = 0

    # Phase 1: WS matches → canonical + WS external IDs + US cross-link
    log.info("")
    log.info("Phase 1: Creating canonical matches from WhoScored (master)...")

    for ws in ws_matches:
        ws_ext_id = str(ws["whoscored_match_id"])

        # Idempotency: skip if already mapped — but still claim the US match
        # so it doesn't fall through as an orphan and create a duplicate
        if ("whoscored", ws_ext_id) in already_mapped:
            ws_skipped += 1
            # Claim the US counterpart to prevent it becoming a Phase 2 orphan
            ws_home_norm = normalize_team(ws["home_team"])
            us_key = (ws["match_date"], ws_home_norm)
            us_match = us_lookup.pop(us_key, None)
            if us_match:
                us_ext_id = str(us_match["match_id_us"])
                if ("understat", us_ext_id) not in already_mapped:
                    # Find the existing canonical match for this WS match and link the US ID
                    ext_res = (supabase.table("match_external_ids")
                               .select("lens_match_id")
                               .eq("provider", "whoscored")
                               .eq("external_id", ws_ext_id)
                               .limit(1)
                               .execute())
                    if ext_res.data:
                        lens_match_id = ext_res.data[0]["lens_match_id"]
                        supabase.table("match_external_ids").insert({
                            "lens_match_id": lens_match_id,
                            "provider": "understat",
                            "external_id": us_ext_id,
                            "provider_home": us_match["home_team_us"],
                            "provider_away": us_match["away_team_us"],
                        }).execute()
                        # Also fill in score if the canonical match is missing it
                        if us_match.get("home_goals_us") is not None:
                            supabase.table("matches").update({
                                "home_score": us_match["home_goals_us"],
                                "away_score": us_match["away_goals_us"],
                            }).eq("lens_match_id", lens_match_id).is_("home_score", "null").execute()
                        us_linked += 1
            continue

        # Try to find matching US match
        ws_home_norm = normalize_team(ws["home_team"])
        us_key = (ws["match_date"], ws_home_norm)
        us_match = us_lookup.pop(us_key, None)

        # Pull scores from US if available
        home_score = us_match["home_goals_us"] if us_match else None
        away_score = us_match["away_goals_us"] if us_match else None

        if dry_run:
            link_info = ""
            if us_match:
                link_info = f" + US:{us_match['match_id_us']} ({us_match['home_goals_us']}-{us_match['away_goals_us']})"
            log.info(f"  {ws['match_date']} {ws['home_team']:20s} vs {ws['away_team']:20s}{link_info}")
            ws_created += 1
            if us_match:
                us_linked += 1
                if home_score is not None:
                    scores_filled += 1
            continue

        # Insert canonical match
        match_row = supabase.table("matches").insert({
            "match_date": ws["match_date"],
            "home_team": ws["home_team"],
            "away_team": ws["away_team"],
            "competition": ws.get("competition"),
            "season": ws.get("season"),
            "home_score": home_score,
            "away_score": away_score,
        }).execute()

        lens_match_id = match_row.data[0]["lens_match_id"]

        # Insert WS external ID
        supabase.table("match_external_ids").insert({
            "lens_match_id": lens_match_id,
            "provider": "whoscored",
            "external_id": ws_ext_id,
            "provider_home": ws["home_team"],
            "provider_away": ws["away_team"],
        }).execute()

        ws_created += 1

        # Cross-link US match if found
        if us_match:
            us_ext_id = str(us_match["match_id_us"])
            if ("understat", us_ext_id) not in already_mapped:
                supabase.table("match_external_ids").insert({
                    "lens_match_id": lens_match_id,
                    "provider": "understat",
                    "external_id": us_ext_id,
                    "provider_home": us_match["home_team_us"],
                    "provider_away": us_match["away_team_us"],
                }).execute()
            us_linked += 1
            if home_score is not None:
                scores_filled += 1

    # Phase 2: Any remaining US matches not linked to WS (shouldn't happen for EPL)
    remaining_us = list(us_lookup.values())
    if remaining_us:
        log.info("")
        log.info(f"Phase 2: {len(remaining_us)} Understat matches with no WhoScored match...")
        for us in remaining_us:
            us_ext_id = str(us["match_id_us"])
            if ("understat", us_ext_id) in already_mapped:
                continue

            if dry_run:
                log.info(f"  ORPHAN US: {us['match_date_us']} {us['home_team_us']} vs {us['away_team_us']}")
                us_orphan += 1
                continue

            match_row = supabase.table("matches").insert({
                "match_date": us["match_date_us"],
                "home_team": us["home_team_us"],
                "away_team": us["away_team_us"],
                "competition": "Premier League",
                "season": us.get("season_us"),
                "home_score": us["home_goals_us"],
                "away_score": us["away_goals_us"],
            }).execute()

            lens_match_id = match_row.data[0]["lens_match_id"]

            supabase.table("match_external_ids").insert({
                "lens_match_id": lens_match_id,
                "provider": "understat",
                "external_id": us_ext_id,
                "provider_home": us["home_team_us"],
                "provider_away": us["away_team_us"],
            }).execute()

            us_orphan += 1

    # Summary
    log.info("")
    log.info("=" * 60)
    log.info("MATCH RESOLVER SUMMARY")
    log.info("=" * 60)
    log.info(f"  WS canonical created:  {ws_created}")
    log.info(f"  WS skipped (already):  {ws_skipped}")
    log.info(f"  US cross-linked:       {us_linked}")
    log.info(f"  US orphans (no WS):    {us_orphan}")
    log.info(f"  Scores filled from US: {scores_filled}")

    if dry_run:
        log.info("")
        log.info("Dry run complete. Pass without --dry-run to execute.")


def show_stats():
    """Show current state of matches + match_external_ids tables."""
    matches = paginated_load("matches", "lens_match_id, home_score")
    externals = paginated_load("match_external_ids", "lens_match_id, provider, external_id")

    total = len(matches)
    with_scores = sum(1 for m in matches if m.get("home_score") is not None)
    without_scores = total - with_scores

    ws_maps = sum(1 for e in externals if e["provider"] == "whoscored")
    us_maps = sum(1 for e in externals if e["provider"] == "understat")

    both = 0
    # Count matches with both providers
    by_match = {}
    for e in externals:
        mid = e.get("lens_match_id", "")
        if mid not in by_match:
            by_match[mid] = set()
        by_match[mid].add(e["provider"])
    both = sum(1 for providers in by_match.values() if len(providers) == 2)
    ws_only = sum(1 for providers in by_match.values() if providers == {"whoscored"})
    us_only = sum(1 for providers in by_match.values() if providers == {"understat"})

    log.info("")
    log.info("=" * 60)
    log.info("MATCH TABLES — CURRENT STATE")
    log.info("=" * 60)
    log.info(f"  Canonical matches:     {total}")
    log.info(f"    With scores:         {with_scores}")
    log.info(f"    Without scores:      {without_scores}")
    log.info(f"  External ID maps:      {len(externals)}")
    log.info(f"    WhoScored:           {ws_maps}")
    log.info(f"    Understat:           {us_maps}")
    log.info(f"  Coverage:")
    log.info(f"    Both providers:      {both}")
    log.info(f"    WS only:             {ws_only}")
    log.info(f"    US only:             {us_only}")


# ─── CLI ────────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Match Resolver")
    parser.add_argument("--dry-run", action="store_true", help="Preview without writing")
    parser.add_argument("--stats", action="store_true", help="Show current table counts")
    args = parser.parse_args()

    if args.stats:
        show_stats()
    else:
        resolve_matches(dry_run=args.dry_run)
