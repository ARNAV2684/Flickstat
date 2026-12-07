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
from functools import lru_cache

from db.client import supabase
from utils.logger import get_logger

log = get_logger("resolver.match_resolver")


# ─── COMPETITION / SEASON DIMENSION ─────────────────────
#
# `matches` gained competition_id/season_id FKs in migration 0045. They were
# backfilled from the legacy competition/season text columns, but nothing
# WROTE them — so every match inserted after that migration would have had
# null FKs while the text columns carried on as the real source of truth.
#
# Both columns are still written. The text ones stay authoritative until
# every reader has moved to the FKs; these are the forward path.


@lru_cache(maxsize=1)
def _competition_by_name() -> dict[str, str]:
    res = supabase.table("competitions").select("competition_id, name, code").execute()
    lookup: dict[str, str] = {}
    for r in (res.data or []):
        lookup[r["name"].strip().lower()] = r["competition_id"]
        lookup[r["code"].strip().lower()] = r["competition_id"]
    return lookup


@lru_cache(maxsize=1)
def _season_by_competition_year() -> dict[tuple[str, int], str]:
    res = supabase.table("seasons").select("season_id, competition_id, start_year").execute()
    return {(r["competition_id"], int(r["start_year"])): r["season_id"]
            for r in (res.data or [])}


def competition_season_ids(competition: str | None,
                            season: str | int | None) -> tuple[str | None, str | None]:
    """(competition_id, season_id) for a competition name/code and a season
    starting year. Returns (None, None) rather than raising: a missing
    dimension row must not abort a match insert, since the legacy text
    columns still carry the same information and can be backfilled later.
    """
    if not competition:
        return None, None
    comp_id = _competition_by_name().get(str(competition).strip().lower())
    if not comp_id:
        log.warning(f"  No competitions row for {competition!r} — leaving FKs null")
        return None, None
    try:
        year = int(str(season)[:4])
    except (TypeError, ValueError):
        return comp_id, None
    season_id = _season_by_competition_year().get((comp_id, year))
    if not season_id:
        log.warning(f"  No seasons row for {competition!r} {year} — leaving season_id null")
    return comp_id, season_id

# ─── TEAM NAME NORMALIZATION ────────────────────────────

# Understat -> WhoScored canonical form.
#
# Only the names that actually DIFFER between the two providers belong here.
# Every entry below was added because a real fixture failed to bridge and
# produced a duplicate canonical match, not from reading a squad list.
TEAM_ALIASES = {
    # England
    "wolverhampton wanderers": "wolves",
    "newcastle united": "newcastle",
    # Spain — WhoScored uses the fuller club names, Understat the short ones
    "alaves": "deportivo alaves",
    "deportivo la coruna": "deportivo de a coruna",
}


def normalize_team(name: str) -> str:
    """Normalize team name to WhoScored canonical form."""
    if not name:
        return ""
    low = name.lower().strip()
    return TEAM_ALIASES.get(low, low)


def lens_match_id_for(provider: str, external_id: str):
    """Canonical match a provider id already points at, or None."""
    res = (supabase.table("match_external_ids")
           .select("lens_match_id")
           .eq("provider", provider)
           .eq("external_id", external_id)
           .limit(1)
           .execute())
    return res.data[0]["lens_match_id"] if res.data else None


# ─── DATA LOADING ───────────────────────────────────────

def paginated_load(table: str, select: str = "*", **filters) -> list:
    """Load all rows from a table with pagination, optionally filtered."""
    rows = []
    offset = 0
    while True:
        q = supabase.table(table).select(select)
        for k, v in filters.items():
            q = q.eq(k, v)
        res = q.range(offset, offset + 999).execute()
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

def resolve_matches(dry_run: bool = False,
                    competition_name: str = "Premier League",
                    competition_code: str | None = None):
    log.info("Loading raw match data...")
    ws_matches = paginated_load("raw_whoscored_matches")

    # Scope the Understat side to the competition being resolved.
    #
    # Unscoped, Phase 2 treats EVERY Understat match with no WhoScored
    # counterpart as an orphan of THIS competition and stamps it accordingly.
    # Invoked as --competition EPL with La Liga data present, it wrote eleven
    # Spanish fixtures into the English league table — Espanyol vs Real
    # Madrid among them — and reported success.
    #
    # competition_code is optional so an un-migrated caller still runs, but
    # passing it is what makes a multi-league resolve correct.
    if competition_code:
        us_matches = paginated_load("raw_understat_matches",
                                    competition_code=competition_code)
        log.info(f"  Scoped Understat matches to {competition_code}")
    else:
        us_matches = paginated_load("raw_understat_matches")
        log.warning("  No competition_code given — Understat matches are "
                    "UNSCOPED and orphans will be tagged as "
                    f"{competition_name!r}. Pass competition_code.")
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
    ws_adopted = 0
    us_linked = 0
    us_orphan = 0
    scores_filled = 0
    kickoffs_filled = 0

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

            # --dry-run must not write. This branch inserts external ids and
            # updates scores, and it sits BEFORE the dry_run check that guards
            # match creation further down — so until now, asking the resolver
            # what it would do made it do some of it.
            #
            # The pop above still happens, so Phase 2's orphan count stays
            # honest about what a real run would find.
            if dry_run:
                continue

            lens_match_id = None

            # Link the Understat counterpart if it isn't linked yet.
            if us_match:
                us_ext_id = str(us_match["match_id_us"])
                if ("understat", us_ext_id) not in already_mapped:
                    lens_match_id = lens_match_id_for("whoscored", ws_ext_id)
                    if lens_match_id:
                        supabase.table("match_external_ids").insert({
                            "lens_match_id": lens_match_id,
                            "provider": "understat",
                            "external_id": us_ext_id,
                            "provider_home": us_match["home_team_us"],
                            "provider_away": us_match["away_team_us"],
                        }).execute()
                        us_linked += 1

            # Fill the score INDEPENDENTLY of that linking.
            #
            # This is the ordinary matchday path and it used to be the one
            # that did nothing: every fixture is created before kickoff, so
            # by the time it has a result it is already mapped and lands
            # here. The old code only filled a score while linking a
            # not-yet-linked Understat match, so a result went unwritten
            # whenever Understat was already linked — or, now, whenever
            # WhoScored has the score and Understat has not published yet.
            home_score = ws.get("home_score_ws")
            away_score = ws.get("away_score_ws")
            if home_score is None and us_match                     and us_match.get("home_goals_us") is not None:
                home_score = us_match["home_goals_us"]
                away_score = us_match["away_goals_us"]

            if home_score is not None:
                if lens_match_id is None:
                    lens_match_id = lens_match_id_for("whoscored", ws_ext_id)
                if lens_match_id:
                    # is_("home_score", "null") makes this idempotent: a score
                    # already recorded is never overwritten, so re-running is
                    # free and a manual correction survives.
                    res = supabase.table("matches").update({
                        "home_score": home_score,
                        "away_score": away_score,
                    }).eq("lens_match_id", lens_match_id)                       .is_("home_score", "null").execute()
                    # Count rows actually changed, not attempts — otherwise
                    # every re-run reports filling the same scores again.
                    if res.data:
                        scores_filled += 1

            # Kickoff time, on the same idempotent terms as the score above.
            #
            # This runs for matches that are ALREADY mapped, which is the only
            # reason the existing 1,140 canonical rows ever get a time: they
            # were inserted before kickoff_utc existed, so nothing else in this
            # function would ever revisit them. is_("kickoff_utc", "null")
            # means a re-run costs nothing and never overwrites a correction.
            if ws.get("kickoff_utc"):
                if lens_match_id is None:
                    lens_match_id = lens_match_id_for("whoscored", ws_ext_id)
                if lens_match_id:
                    res = supabase.table("matches").update({
                        "kickoff_utc": ws["kickoff_utc"],
                    }).eq("lens_match_id", lens_match_id) \
                      .is_("kickoff_utc", "null").execute()
                    if res.data:
                        kickoffs_filled += 1
            continue

        # Try to find matching US match
        ws_home_norm = normalize_team(ws["home_team"])
        us_key = (ws["match_date"], ws_home_norm)
        us_match = us_lookup.pop(us_key, None)

        # Score: WhoScored first, Understat second.
        #
        # WhoScored publishes the score within minutes of full time;
        # Understat lands hours later. Understat as the ONLY source left
        # finished matches rendering as fixtures for the rest of the evening
        # — three of them on 2026-08-24 alone, each with 1,400+ events
        # already stored.
        #
        # Both are full-time scores for the same fixture, so they agree
        # wherever both exist. This only decides who answers first, and
        # Understat still answers for anything scraped before 0075.
        home_score = ws.get("home_score_ws")
        away_score = ws.get("away_score_ws")
        if home_score is None and us_match:
            home_score = us_match["home_goals_us"]
            away_score = us_match["away_goals_us"]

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

        comp_id, season_id = competition_season_ids(
            ws.get("competition"), ws.get("season"))

        # If the Understat counterpart is already mapped, it has a canonical
        # match of its own — created by an earlier run that saw Understat
        # before WhoScored. ADOPT that row rather than inserting a second one.
        #
        # This branch is not hypothetical: skipping it duplicated all eleven
        # played La Liga matches on 2026-08-24, and the run reported them as
        # "US cross-linked: 9" because the old code counted the link it had
        # just declined to make. Repaired by migration 0074.
        #
        # WhoScored is master, so the adopted row is overwritten with its
        # names, competition and season — Understat's naming ("Deportivo La
        # Coruna") is not what the rest of the pipeline resolves against.
        adopted_id = None
        if us_match:
            us_ext_id = str(us_match["match_id_us"])
            if ("understat", us_ext_id) in already_mapped:
                adopted_id = lens_match_id_for("understat", us_ext_id)

        if adopted_id:
            supabase.table("matches").update({
                "match_date": ws["match_date"],
                "kickoff_utc": ws.get("kickoff_utc"),
                "home_team": ws["home_team"],
                "away_team": ws["away_team"],
                "competition": ws.get("competition"),
                "season": ws.get("season"),
                "competition_id": comp_id,
                "season_id": season_id,
                "home_score": home_score,
                "away_score": away_score,
            }).eq("lens_match_id", adopted_id).execute()

            supabase.table("match_external_ids").insert({
                "lens_match_id": adopted_id,
                "provider": "whoscored",
                "external_id": ws_ext_id,
                "provider_home": ws["home_team"],
                "provider_away": ws["away_team"],
            }).execute()

            log.info(f"  Adopted existing canonical match for "
                     f"{ws['home_team']} vs {ws['away_team']} "
                     f"({ws['match_date']}) instead of duplicating it")
            ws_adopted += 1
            us_linked += 1
            if home_score is not None:
                scores_filled += 1
            continue

        # Insert canonical match
        match_row = supabase.table("matches").insert({
            "match_date": ws["match_date"],
            "kickoff_utc": ws.get("kickoff_utc"),
            "home_team": ws["home_team"],
            "away_team": ws["away_team"],
            "competition": ws.get("competition"),
            "season": ws.get("season"),
            "competition_id": comp_id,
            "season_id": season_id,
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
                # Already mapped AND no WhoScored counterpart was found for it.
                # That combination means the two providers spell this fixture's
                # home team differently, so its canonical row will sit alongside
                # the WhoScored one as a duplicate. Silence here is what let
                # eleven La Liga duplicates through, so it is now loud: the fix
                # is a TEAM_ALIASES entry, then re-run this step.
                log.warning(
                    f"  UNBRIDGED: {us['match_date_us']} "
                    f"{us['home_team_us']} vs {us['away_team_us']} — mapped to a "
                    f"canonical match but no WhoScored fixture matched on "
                    f"(date, {normalize_team(us['home_team_us'])!r}). "
                    f"Add a TEAM_ALIASES entry or this is a duplicate.")
                continue

            if dry_run:
                log.info(f"  ORPHAN US: {us['match_date_us']} {us['home_team_us']} vs {us['away_team_us']}")
                us_orphan += 1
                continue

            # Understat-only orphans. The competition used to be hardcoded
            # to "Premier League" here, which silently mislabels every
            # orphan once we cover more than one league — so it now comes
            # from the caller.
            comp_id, season_id = competition_season_ids(
                competition_name, us.get("season_us"))
            match_row = supabase.table("matches").insert({
                "match_date": us["match_date_us"],
                "home_team": us["home_team_us"],
                "away_team": us["away_team_us"],
                "competition": competition_name,
                "season": us.get("season_us"),
                "competition_id": comp_id,
                "season_id": season_id,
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

    # Phase 3: rescheduled fixtures.
    #
    # The score and kickoff fills above only ever write into NULL, so a
    # fixture created with its placeholder date kept it after the league moved
    # it: 151 played matches sat on the wrong date until migration 0170, two of
    # them 67 days out. sync_match_dates_from_whoscored() moves a match to
    # WhoScored's date and kickoff where BSD agrees or has no link, and holds
    # a disagreement for a later run. Old match URLs redirect to the new date.
    log.info("")
    log.info("Phase 3: Syncing rescheduled match dates from WhoScored...")
    rows = supabase.rpc("sync_match_dates_from_whoscored",
                        {"p_dry_run": dry_run}).execute().data or []
    dates_moved = 0
    dates_held = 0
    for r in rows:
        what = (f"{r['home_team']} vs {r['away_team']}: "
                f"{r['old_date']} {r['old_kickoff'] or ''} -> "
                f"{r['new_date']} {r['new_kickoff'] or ''}")
        if r["applied"]:
            dates_moved += 1
            log.info(f"  MOVED {what}")
        elif dry_run:
            log.info(f"  [dry-run] {what}")
        else:
            dates_held += 1
            log.info(f"  HELD (BSD disagrees) {what}")

    # Summary
    log.info("")
    log.info("=" * 60)
    log.info("MATCH RESOLVER SUMMARY")
    log.info("=" * 60)
    log.info(f"  WS canonical created:  {ws_created}")
    log.info(f"  WS adopted existing:   {ws_adopted}")
    log.info(f"  WS skipped (already):  {ws_skipped}")
    log.info(f"  US cross-linked:       {us_linked}")
    log.info(f"  US orphans (no WS):    {us_orphan}")
    log.info(f"  Scores filled from US: {scores_filled}")
    log.info(f"  Kickoff times filled:  {kickoffs_filled}")
    log.info(f"  Rescheduled (moved):   {dates_moved}")
    log.info(f"  Rescheduled (held):    {dates_held}")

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
