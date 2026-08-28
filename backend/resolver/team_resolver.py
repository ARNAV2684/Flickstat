"""
Lens Data Platform — Team Resolver (Dynamic)
==============================================
Discovers teams from raw provider data and resolves cross-provider identity.
No hardcoded team lists — reads from raw tables dynamically.

Populates:
  - teams (canonical)
  - team_external_ids (mapping)

Architecture (mirrors player resolver):
  Phase 1: TM master — read raw_transfermarkt_teams -> create canonical teams
  Phase 2: WS matching — match WS team names from profiles + matches
  Phase 3: US matching — match US team names from matches + profiles

Usage:
    python -m resolver.team_resolver              # Full run
    python -m resolver.team_resolver --dry-run    # Preview without writing
    python -m resolver.team_resolver --stats      # Show current table counts
    python -m resolver.team_resolver --reset      # Clear tables and re-run
"""

import argparse

from rapidfuzz import fuzz

from functools import lru_cache

from db.client import supabase
from utils.helpers import normalize_name
from utils.logger import get_logger
from config.settings import competition as competition_config

log = get_logger("resolver.team_resolver")


# ─── TEAM NAME NORMALIZATION ──────────────────────────

# Nicknames that no algorithm can resolve — only a handful exist
TEAM_NICKNAMES = {
    "wolves": "wolverhampton wanderers",
    "spurs": "tottenham hotspur",
}

# Common suffixes/prefixes to strip for matching
_SUFFIXES = (" fc", " afc", " cf", " sc")
_PREFIXES = ("afc ", "fc ")


def normalize_team(name: str) -> str:
    """Normalize a team name for matching.

    Steps:
        1. Lowercase + strip
        2. Remove FC/AFC/CF suffixes and AFC/FC prefixes
        3. Remove & and punctuation (via normalize_name)
        4. Resolve known nicknames
    """
    text = name.lower().strip()

    # Strip common suffixes
    for sfx in _SUFFIXES:
        if text.endswith(sfx):
            text = text[: -len(sfx)].strip()
            break

    # Strip common prefixes
    for pfx in _PREFIXES:
        if text.startswith(pfx):
            text = text[len(pfx) :].strip()
            break

    # Use the standard normalize_name for accent/punctuation handling
    text = normalize_name(text)

    # Resolve known nicknames
    if text in TEAM_NICKNAMES:
        text = normalize_name(TEAM_NICKNAMES[text])

    return text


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


def load_existing() -> tuple[dict, set]:
    """Load existing canonical teams and external ID mappings.

    Returns:
        (teams_by_norm, already_mapped)
        teams_by_norm: {normalized_name: {lens_team_id, name, ...}}
        already_mapped: set of (provider, external_id)
    """
    teams = paginated_load("teams", "lens_team_id, name, normalized_name")
    externals = paginated_load("team_external_ids", "provider, external_id")

    teams_by_norm = {t["normalized_name"]: t for t in teams}
    already_mapped = {(e["provider"], e["external_id"]) for e in externals}

    return teams_by_norm, already_mapped


def extract_ws_team_names(competition_name: str | None = None,
                          season: str | None = None,
                          competition_code: str | None = None) -> set[str]:
    """Unique WhoScored team names for one competition-season.

    Unscoped, this returned every WhoScored name in the table — both leagues,
    every season. Combined with the create_team() fallback below, which used
    to hardcode England / Premier League, resolving La Liga would have filed
    Spanish clubs as English ones.

    Arguments default to None so a caller can still ask for everything, but
    the pipeline always scopes.
    """
    names: set[str] = set()

    match_filter = {}
    if competition_name:
        match_filter["competition"] = competition_name
    if season:
        match_filter["season"] = season

    rows = paginated_load("raw_whoscored_matches",
                          "home_team, away_team", **match_filter)
    for r in rows:
        if r.get("home_team"):
            names.add(r["home_team"])
        if r.get("away_team"):
            names.add(r["away_team"])

    # Profiles carry the competition CODE and season year rather than the
    # display name, so they filter on different columns.
    # Both leagues share season_start_year=2026, so the year alone is not a
    # scope — the competition code has to come with it.
    prof_filter = {}
    if season:
        prof_filter["season_start_year"] = int(season)
    if competition_code:
        prof_filter["competition_code"] = competition_code
    rows = paginated_load("raw_whoscored_player_profiles",
                          "team_name_ws", **prof_filter)
    for r in rows:
        if r.get("team_name_ws"):
            names.add(r["team_name_ws"])

    return names


def extract_us_team_names(competition_code: str | None = None) -> set[str]:
    """Unique Understat team names for one competition.

    Scoped for the same reason as the WhoScored extractor: unscoped it
    returns both leagues, and an unmatched foreign name used to create a
    canonical club labelled England / Premier League.

    Handles comma-separated teams in profiles (transferred players).
    """
    names = set()

    scope = {"competition_code": competition_code} if competition_code else {}

    # From match home/away (clean, single names)
    rows = paginated_load("raw_understat_matches",
                          "home_team_us, away_team_us", **scope)
    for r in rows:
        if r.get("home_team_us"):
            names.add(r["home_team_us"])
        if r.get("away_team_us"):
            names.add(r["away_team_us"])

    # From player profiles — may have "Arsenal,Crystal Palace"
    rows = paginated_load("raw_understat_player_profiles", "team_name_us", **scope)
    for r in rows:
        if r.get("team_name_us"):
            for t in r["team_name_us"].split(","):
                t = t.strip()
                if t:
                    names.add(t)

    return names


# ─── MATCHING ENGINE ───────────────────────────────────

def find_team_match(
    name: str,
    teams_by_norm: dict,
    fuzzy_threshold: float = 0.75,
) -> tuple[dict | None, str]:
    """Find a matching canonical team for a provider team name.

    Returns (matched_team_dict | None, match_method).

    Pipeline:
        1. Exact normalized name match
        2. Token subset — all tokens of shorter name appear in longer
        3. Fuzzy match (token_sort_ratio)
    """
    norm = normalize_team(name)

    # Step 1: Exact match
    if norm in teams_by_norm:
        return teams_by_norm[norm], "exact"

    # Step 2: Token subset — handles "Bournemouth" ⊂ "AFC Bournemouth"
    norm_tokens = set(norm.split())
    for canon_norm, team in teams_by_norm.items():
        canon_tokens = set(canon_norm.split())
        # Check both directions: short ⊂ long
        if norm_tokens and canon_tokens:
            if norm_tokens <= canon_tokens or canon_tokens <= norm_tokens:
                return team, "token_subset"

    # Step 3: Fuzzy match
    best_score = 0
    best_team = None
    for canon_norm, team in teams_by_norm.items():
        score = fuzz.token_sort_ratio(norm, canon_norm) / 100.0
        if score > best_score:
            best_score = score
            best_team = team

    if best_score >= fuzzy_threshold:
        return best_team, f"fuzzy({best_score:.0%})"

    return None, "none"


# ─── SUPABASE HELPERS ──────────────────────────────────

def create_team(name: str, norm: str, country: str, league: str) -> str:
    """Insert a canonical team and return its lens_team_id."""
    row = supabase.table("teams").insert({
        "name": name,
        "normalized_name": norm,
        "country": country,
        "league": league,
    }).execute()
    return row.data[0]["lens_team_id"]


@lru_cache(maxsize=1)
def _season_lookup() -> dict[tuple[str, int], str]:
    """(competition_id, start_year) -> season_id."""
    res = supabase.table("seasons").select("season_id, competition_id, start_year").execute()
    return {(r["competition_id"], int(r["start_year"])): r["season_id"]
            for r in (res.data or [])}


@lru_cache(maxsize=1)
def _competition_lookup() -> dict[str, str]:
    """competition name OR code (lowercased) -> competition_id."""
    res = supabase.table("competitions").select("competition_id, name, code").execute()
    out: dict[str, str] = {}
    for r in (res.data or []):
        out[r["name"].strip().lower()] = r["competition_id"]
        out[r["code"].strip().lower()] = r["competition_id"]
    return out


def record_participation(lens_team_id: str, competition: str,
                          season_start_year: int) -> bool:
    """Record that a club competed in a competition-season.

    This is what makes the Champions League expressible: a club is in its
    domestic league AND the UCL in the same year, which `teams.league` (a
    single text column) cannot represent. It also makes team counts
    derivable rather than hardcoded — the Bundesliga and Ligue 1 have 18
    clubs, not 20.

    Idempotent: the table has a unique (lens_team_id, season_id), so a
    re-run is a no-op rather than a duplicate.
    """
    comp_id = _competition_lookup().get(str(competition).strip().lower())
    if not comp_id:
        log.warning(f"  No competitions row for {competition!r} — skipping participation")
        return False
    season_id = _season_lookup().get((comp_id, int(season_start_year)))
    if not season_id:
        log.warning(f"  No seasons row for {competition!r} {season_start_year} — "
                    f"skipping participation")
        return False
    supabase.table("team_competition_seasons").upsert(
        {"lens_team_id": lens_team_id, "season_id": season_id},
        on_conflict="lens_team_id,season_id",
    ).execute()
    return True


def create_mapping(lens_team_id: str, provider: str, external_id: str, provider_name: str):
    """Insert a team_external_ids row."""
    supabase.table("team_external_ids").insert({
        "lens_team_id": lens_team_id,
        "provider": provider,
        "external_id": external_id,
        "provider_name": provider_name,
    }).execute()


# ─── MAIN RESOLVER ──────────────────────────────────────

def resolve_teams(dry_run: bool = False,
                  season_start_year: int | None = None,
                  competition_code: str = "EPL"):
    log.info("Loading existing data...")
    teams_by_norm, already_mapped = load_existing()
    log.info(f"  Existing canonical teams: {len(teams_by_norm)}")
    log.info(f"  Existing external maps:   {len(already_mapped)}")

    stats = {"tm_created": 0, "tm_skipped": 0, "ws_matched": 0, "ws_new": 0,
             "us_matched": 0, "us_new": 0, "maps_created": 0, "maps_skipped": 0}

    # A club created from an unmatched provider name belongs to the league
    # being resolved. These used to be the literals "England" and "Premier
    # League", which is correct for exactly one competition and silently wrong
    # for every other — a Spanish club filed as English.
    _comp = competition_config(competition_code)
    comp_country = _comp.get("country") or ""
    comp_league  = _comp["name"]

    # ── Phase 1: TM Master ─────────────────────────────
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 1: Transfermarkt (master source)")
    log.info("=" * 60)

    # Scoped to the competition-season being resolved. Unscoped, this read
    # every row in raw_transfermarkt_teams — including relegated clubs left
    # over from previous seasons — and recorded each as a participant. That
    # is how EPL 2026/27 ended up with 23 teams in team_competition_seasons
    # for a 20-team league.
    #
    # The season columns exist since 0051; before that there was nothing to
    # filter on, which is why this was written unscoped in the first place.
    if season_start_year:
        tm_teams = paginated_load(
            "raw_transfermarkt_teams", "*",
            competition_code=competition_code,
            season_start_year=season_start_year,
        )
        log.info(f"  Found {len(tm_teams)} TM teams "
                 f"({competition_code} {season_start_year})")
    else:
        tm_teams = paginated_load("raw_transfermarkt_teams", "*")
        log.info(f"  Found {len(tm_teams)} TM teams (all competition-seasons)")

    for tm in tm_teams:
        name = tm["name_tm"]
        norm = normalize_team(name)
        club_id = tm["club_id_tm"]

        # Create canonical if not exists
        if norm not in teams_by_norm:
            if dry_run:
                log.info(f"  CREATE: {name} (norm: {norm})")
                # Populate in-memory so Phase 2/3 dry run can match
                teams_by_norm[norm] = {"lens_team_id": "dry-run", "name": name, "normalized_name": norm}
                stats["tm_created"] += 1
            else:
                lid = create_team(name, norm, tm["country_tm"], tm["league_tm"])
                teams_by_norm[norm] = {"lens_team_id": lid, "name": name, "normalized_name": norm}
                log.info(f"  Created: {name}")
                stats["tm_created"] += 1
        else:
            stats["tm_skipped"] += 1

        # Record competition-season participation (uses the league name the
        # Transfermarkt scraper stored for this club).
        if not dry_run and season_start_year and tm.get("league_tm"):
            record_participation(teams_by_norm[norm]["lens_team_id"],
                                 tm["league_tm"], season_start_year)

        # Map TM club_id
        if ("transfermarkt", club_id) not in already_mapped:
            if not dry_run:
                lid = teams_by_norm[norm]["lens_team_id"]
                create_mapping(lid, "transfermarkt", club_id, name)
                already_mapped.add(("transfermarkt", club_id))
            stats["maps_created"] += 1
        else:
            stats["maps_skipped"] += 1

    log.info(f"  -> Created {stats['tm_created']}, skipped {stats['tm_skipped']}")

    # ── Phase 2: WhoScored Matching ────────────────────
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 2: WhoScored team matching")
    log.info("=" * 60)

    ws_names = extract_ws_team_names(
        competition_name=competition_config(competition_code)["name"],
        season=str(season_start_year) if season_start_year else None,
        competition_code=competition_code)
    log.info(f"  Found {len(ws_names)} unique WS team names")

    for ws_name in sorted(ws_names):
        if ("whoscored", ws_name) in already_mapped:
            stats["maps_skipped"] += 1
            continue

        match, method = find_team_match(ws_name, teams_by_norm)

        if match:
            log.info(f"  MATCH: {ws_name:35s} -> {match['name']:35s} ({method})")
            if not dry_run:
                create_mapping(match["lens_team_id"], "whoscored", ws_name, ws_name)
                already_mapped.add(("whoscored", ws_name))
            stats["ws_matched"] += 1
            stats["maps_created"] += 1
        else:
            # WS-only team — create new canonical
            norm = normalize_team(ws_name)
            log.info(f"  NEW:   {ws_name:35s} (norm: {norm})")
            if not dry_run:
                lid = create_team(ws_name, norm,
                                  comp_country, comp_league)
                teams_by_norm[norm] = {"lens_team_id": lid, "name": ws_name, "normalized_name": norm}
                create_mapping(lid, "whoscored", ws_name, ws_name)
                already_mapped.add(("whoscored", ws_name))
            stats["ws_new"] += 1
            stats["maps_created"] += 1

    log.info(f"  -> Matched {stats['ws_matched']}, new {stats['ws_new']}")

    # ── Phase 3: Understat Matching ────────────────────
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 3: Understat team matching")
    log.info("=" * 60)

    us_names = extract_us_team_names(competition_code=competition_code)
    log.info(f"  Found {len(us_names)} unique US team names")

    for us_name in sorted(us_names):
        if ("understat", us_name) in already_mapped:
            stats["maps_skipped"] += 1
            continue

        match, method = find_team_match(us_name, teams_by_norm)

        if match:
            log.info(f"  MATCH: {us_name:35s} -> {match['name']:35s} ({method})")
            if not dry_run:
                create_mapping(match["lens_team_id"], "understat", us_name, us_name)
                already_mapped.add(("understat", us_name))
            stats["us_matched"] += 1
            stats["maps_created"] += 1
        else:
            # US-only team — create new canonical
            norm = normalize_team(us_name)
            log.info(f"  NEW:   {us_name:35s} (norm: {norm})")
            if not dry_run:
                lid = create_team(us_name, norm,
                                  comp_country, comp_league)
                teams_by_norm[norm] = {"lens_team_id": lid, "name": us_name, "normalized_name": norm}
                create_mapping(lid, "understat", us_name, us_name)
                already_mapped.add(("understat", us_name))
            stats["us_new"] += 1
            stats["maps_created"] += 1

    log.info(f"  -> Matched {stats['us_matched']}, new {stats['us_new']}")

    # ── Summary ────────────────────────────────────────
    log.info("")
    log.info("=" * 60)
    log.info("TEAM RESOLVER SUMMARY")
    log.info("=" * 60)
    log.info(f"  Phase 1 (TM):  {stats['tm_created']} created, {stats['tm_skipped']} skipped")
    log.info(f"  Phase 2 (WS):  {stats['ws_matched']} matched, {stats['ws_new']} new")
    log.info(f"  Phase 3 (US):  {stats['us_matched']} matched, {stats['us_new']} new")
    log.info(f"  External maps: {stats['maps_created']} created, {stats['maps_skipped']} skipped")

    total_teams = stats["tm_created"] + stats["tm_skipped"] + stats["ws_new"] + stats["us_new"]
    total_maps = stats["maps_created"] + stats["maps_skipped"]
    log.info(f"  Total:         {total_teams} canonical teams, {total_maps} external maps")

    if dry_run:
        log.info("")
        log.info("Dry run complete. Pass without --dry-run to execute.")


def reset_tables():
    """Clear teams + team_external_ids for a fresh run."""
    log.info("Resetting team tables...")
    supabase.table("team_external_ids").delete().neq("id", "00000000-0000-0000-0000-000000000000").execute()
    supabase.table("teams").delete().neq("lens_team_id", "00000000-0000-0000-0000-000000000000").execute()
    log.info("  Cleared teams + team_external_ids")


def show_stats():
    """Show current state of teams + team_external_ids tables."""
    teams = paginated_load("teams", "lens_team_id, name")
    externals = paginated_load("team_external_ids", "lens_team_id, provider, external_id, provider_name")

    tm_maps = [e for e in externals if e["provider"] == "transfermarkt"]
    ws_maps = [e for e in externals if e["provider"] == "whoscored"]
    us_maps = [e for e in externals if e["provider"] == "understat"]

    # Coverage: how many canonical teams have maps from each provider
    team_providers = {}
    for e in externals:
        tid = e["lens_team_id"]
        team_providers.setdefault(tid, set()).add(e["provider"])

    all_three = sum(1 for ps in team_providers.values() if len(ps) == 3)
    two_prov = sum(1 for ps in team_providers.values() if len(ps) == 2)
    one_prov = sum(1 for ps in team_providers.values() if len(ps) == 1)

    log.info("")
    log.info("=" * 60)
    log.info("TEAM TABLES — CURRENT STATE")
    log.info("=" * 60)
    log.info(f"  Canonical teams:       {len(teams)}")
    log.info(f"  External ID maps:      {len(externals)}")
    log.info(f"    Transfermarkt:       {len(tm_maps)}")
    log.info(f"    WhoScored:           {len(ws_maps)}")
    log.info(f"    Understat:           {len(us_maps)}")
    log.info("")
    log.info(f"  Coverage:")
    log.info(f"    All 3 providers:     {all_three}")
    log.info(f"    2 providers:         {two_prov}")
    log.info(f"    1 provider only:     {one_prov}")

    if teams:
        log.info("")
        log.info("  Teams:")
        for t in sorted(teams, key=lambda x: x["name"]):
            tid = t["lens_team_id"]
            providers = team_providers.get(tid, set())
            prov_str = ", ".join(sorted(providers))
            log.info(f"    {t['name']:35s} [{prov_str}]")


# ─── CLI ────────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Team Resolver (Dynamic)")
    parser.add_argument("--dry-run", action="store_true", help="Preview without writing")
    parser.add_argument("--stats", action="store_true", help="Show current table counts")
    parser.add_argument("--reset", action="store_true", help="Clear tables and re-run")
    args = parser.parse_args()

    if args.stats:
        show_stats()
    else:
        if args.reset:
            reset_tables()
        resolve_teams(dry_run=args.dry_run)
