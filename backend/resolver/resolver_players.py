"""
Lens Data Platform — Script 4: Entity Resolver
================================================
Reads all raw tables, resolves player identity, and populates:
  - players (canonical)
  - player_external_ids (mapping)
  - player_aliases (alternate names)

Three phases:
  Phase 4a: TM players → create canonical (TM is master source)
  Phase 4b: WS players → match to existing canonical
  Phase 4c: US players → match to existing canonical

Usage:
    python -m resolver.resolver              # Full run (all 3 phases)
    python -m resolver.resolver --phase 4a   # TM only
    python -m resolver.resolver --phase 4b   # WS only
    python -m resolver.resolver --phase 4c   # US only
"""

import uuid
import argparse
from functools import lru_cache
from rapidfuzz import fuzz

from db.client import supabase
from config.settings import FUZZY_MATCH_THRESHOLD, DEFAULT_SEASON_START_YEAR
from utils.helpers import normalize_name, split_name
from utils.logger import get_logger

log = get_logger("resolver.resolver")

# ─── CONSTANTS ────────────────────────────────────────────

FUZZY_THRESHOLD = int(FUZZY_MATCH_THRESHOLD * 100)  # rapidfuzz uses 0-100
SUBSTRING_MIN_TOKENS = 2  # Minimum tokens in shorter name for substring match
BATCH_SIZE = 500

# ─── TEAM NAME MAPPINGS ──────────────────────────────────

# TM club_id → canonical team name
# Names MUST match team_external_ids.provider_name (provider='transfermarkt')
# so that get_team_squad RPC can join correctly.
# Club id -> team name now comes from raw_transfermarkt_teams, which the
# Transfermarkt scraper populates from live discovery. See
# tm_club_to_team() below.
#
# It used to be a hardcoded 20-club dict here. Two reasons that had to go:
#
# 1. It cannot scale. Six competitions is ~96 clubs, re-verified by hand
#    every August for promotion and relegation.
#
# 2. It encoded Transfermarkt's club ids INCORRECTLY for eight clubs — the
#    same eight from TM-001 (the Palace/Villa swap and the six-club
#    rotation). The dict said 405 = Crystal Palace; Transfermarkt says 405
#    = Aston Villa. It went unnoticed because the scraper requested squads
#    by URL SLUG, which Transfermarkt honours over the numeric id, and the
#    dict's label matched the slug. Two errors that cancelled: internally
#    consistent, externally wrong, and invisible until something compared
#    the id against Transfermarkt.
#
# Club discovery now derives slug and id from the same href, so it yields
# Transfermarkt's true pairing. Keeping the dict alongside it would have
# relabelled eight clubs' squads on the next scrape.


def tm_club_to_team(club_id: str | None, competition_code: str,
                    season_start_year: int) -> str:
    """Team name for a Transfermarkt club id, scoped to a competition-season.

    The scoping is the whole point. This used to read the entire
    raw_transfermarkt_teams table, which meant a club id was resolved
    against whatever club owns it TODAY regardless of when the player row
    was written — and relegated clubs lingered in the table indefinitely.

    Combined with stale player rows, that fabricated transfers: Wolves went
    down, so the 2026/27 scrape never revisited them, and their players kept
    the club_id the previous run recorded. Under the old hardcoded club list
    that was 762 — which is genuinely Newcastle United. Twenty-one Wolves
    players were duly read as having signed for Newcastle.

    Reading only this season's club list can't fix a stale player row, but
    it stops the resolver from confidently mislabelling one: a departed
    club's id is simply absent, and absence returns "" which callers treat
    as "no evidence", not as a move.
    """
    if not club_id:
        return ""
    return _tm_team_lookup(competition_code, season_start_year).get(str(club_id), "")


@lru_cache(maxsize=8)
def _tm_team_lookup(competition_code: str, season_start_year: int) -> dict[str, str]:
    res = (supabase.table("raw_transfermarkt_teams")
           .select("club_id_tm, name_tm")
           .eq("competition_code", competition_code)
           .eq("season_start_year", season_start_year)
           .execute())
    lookup = {str(r["club_id_tm"]): (r["name_tm"] or "") for r in (res.data or [])}

    # A club list where two ids claim the same club is corrupt by
    # construction, and that is exactly how the 2026/27 table looked before
    # migration 0051 (ids 1132 and 1148 both said "Brentford FC"). Refuse to
    # resolve against it rather than distributing the damage across a few
    # hundred players and finding out later.
    names = [n for n in lookup.values() if n]
    dupes = {n for n in names if names.count(n) > 1}
    if dupes:
        raise RuntimeError(
            f"raw_transfermarkt_teams for {competition_code} {season_start_year} "
            f"maps multiple club ids to the same club: {sorted(dupes)}. "
            f"Re-run discovery (--teams-only) and --verify-discovery before resolving."
        )

    if not lookup:
        raise RuntimeError(
            f"No clubs in raw_transfermarkt_teams for {competition_code} "
            f"{season_start_year}. Run the Transfermarkt scraper for this "
            f"competition-season first — resolving without a club list would "
            f"blank every player's team."
        )

    log.info(f"Loaded {len(lookup)} TM club->team mappings for "
             f"{competition_code} {season_start_year}")
    return lookup

# Normalize provider team names to a canonical form
TEAM_ALIASES = {
    "wolverhampton wanderers": "wolves",
    "newcastle united": "newcastle",
    "newcastle": "newcastle",
    "wolves": "wolves",
    "leeds": "leeds united",
    "leeds united": "leeds united",
    "tottenham": "tottenham",
    "tottenham hotspur": "tottenham",
    "west ham": "west ham",
    "west ham united": "west ham",
    "brighton": "brighton",
    "brighton and hove albion": "brighton",
}


def normalize_team(team_name: str) -> str:
    """Normalize a team name for cross-provider matching."""
    if not team_name:
        return ""
    low = team_name.lower().strip()
    return TEAM_ALIASES.get(low, low)


def get_us_primary_team(team_name_us: str) -> str:
    """Understat stores multi-team as 'Arsenal,Crystal Palace'. Return first."""
    if not team_name_us:
        return ""
    return team_name_us.split(",")[0].strip()


# ─── DATA LOADING ─────────────────────────────────────────

def load_all_tm(competition_code: str | None = None,
                season_start_year: int | None = None):
    """Load TM players from the raw table.

    With a competition-season, loads only players the scraper actually SAW
    in that season's squads. Rows carrying an older stamp are left alone:
    they describe a player who has since departed, and their club_id_tm
    points at whatever that id meant when it was written — which for
    anything scraped before the TM-001 fix is not what it means now.

    Without one, loads everything, which is only appropriate for the
    identity-creation phases where the club is incidental.
    """
    rows = []
    offset = 0
    while True:
        q = supabase.table("raw_transfermarkt_players").select("*")
        if competition_code and season_start_year:
            q = (q.eq("last_seen_competition_code", competition_code)
                  .eq("last_seen_season_year", season_start_year))
        res = q.range(offset, offset + 999).execute()
        if not res.data:
            break
        rows.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    scope = (f"{competition_code} {season_start_year}"
             if competition_code and season_start_year else "all seasons")
    log.info(f"Loaded {len(rows)} TM players ({scope})")
    return rows


def load_all_ws():
    """Load all WS player profiles."""
    rows = []
    offset = 0
    while True:
        res = supabase.table("raw_whoscored_player_profiles") \
            .select("player_id_ws, name_ws, full_name_ws, dob_ws, team_name_ws, "
                    "nationality_ws, positions_ws, height_ws") \
            .range(offset, offset + 999).execute()
        if not res.data:
            break
        rows.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000
    log.info(f"Loaded {len(rows)} WS players")

    extra = load_ws_lineup_only_players({str(r["player_id_ws"]) for r in rows})
    if extra:
        log.info(f"  + {len(extra)} seen only in lineups (no squad profile)")
        rows.extend(extra)
    return rows


def load_ws_lineup_only_players(known_ids: set[str]) -> list[dict]:
    """Players who appeared in a match but are in no scraped squad.

    Phase 4b only ever saw raw_whoscored_player_profiles, so a player who
    played without being in a squad scrape had no canonical record — and every
    surface that resolves a WhoScored id to a name rendered him as "Unknown":
    the pass network, the goal timeline, the lineup pitch.

    That is not a rare edge. It is every mid-season signing, plus every player
    at a club whose squad scrape failed. Barcelona and Osasuna have zero
    profiles between them, so all of Barcelona's XI read Unknown; five more
    across Fulham and Chelsea (Gonzalo García among them) had the same cause.

    The names were never missing. raw_whoscored_lineups carries player_name_ws
    for exactly these players — we simply never looked there. This closes that,
    and keeps closing it, so a new signing does not need a re-scrape to get a
    name on the pitch.

    What a lineup row cannot give is date of birth, nationality or height. That
    is fine for identity: Phase 4b matches on name and club before it creates
    anything, so a player who already exists from Transfermarkt (as Gonzalo
    García does) is LINKED to that record rather than duplicated, and only a
    genuinely new person is created — thin, but named, and filled out the next
    time a squad scrape covers his club.
    """
    # Only players who actually took the field.
    #
    # A matchday squad is ~20 names and most of the bench never plays, so
    # taking every lineup row would mint ~317 canonical players who have no
    # events, no stats and no page worth opening — and they would show up in
    # search and in every player count. A player is only ever rendered as
    # "Unknown" because an EVENT of his had to be attributed, so the set with
    # events is exactly the set that needs fixing. An unused substitute who
    # later comes on is picked up the next time the resolver runs, which is
    # every pipeline run.
    # One DISTINCT, server-side.
    #
    # This paged the whole events table over PostgREST — 616k rows, a thousand
    # at a time — to build a set of about a thousand ids. It worked and it took
    # 3 minutes 21 seconds, growing with every matchweek, to answer a question
    # the database can answer in 111ms. The rows were downloaded only to be
    # thrown away.
    #
    # .range() past the 1000-row default because there are 991 distinct ids
    # today and that ceiling would start silently truncating the set the moment
    # a few more players appear — which would quietly reintroduce "Unknown" for
    # whoever fell off the end.
    res = (supabase.rpc("get_ws_player_ids_with_events")
           .range(0, 99999).execute())
    played: set[str] = {
        str(r["player_id_ws"]) for r in (res.data or [])
        if r.get("player_id_ws")
    }

    rows: list[dict] = []
    offset = 0
    while True:
        res = (supabase.table("raw_whoscored_lineups")
               .select("player_id_ws, player_name_ws, team_name_ws, "
                       "position_ws, scraped_at")
               .not_.is_("player_id_ws", "null")
               .not_.is_("player_name_ws", "null")
               .range(offset, offset + 999).execute())
        if not res.data:
            break
        rows.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    # Newest appearance wins, so the club attached is the one he played for
    # most recently rather than whichever row happened to load first.
    best: dict[str, dict] = {}
    for r in rows:
        pid = str(r["player_id_ws"])
        if pid in known_ids or pid not in played:
            continue
        prev = best.get(pid)
        if prev is None or (r.get("scraped_at") or "") > (prev.get("scraped_at") or ""):
            best[pid] = r

    def _position(value: str | None) -> str | None:
        # "Sub" is a matchday role, not a position. Storing it would put a
        # meaningless value into players.position, which normalize_player_role()
        # reads to pick a Grades role pool.
        if not value or value.strip().lower() == "sub":
            return None
        return value

    return [
        {
            "player_id_ws": pid,
            "name_ws": r["player_name_ws"],
            "full_name_ws": None,
            "dob_ws": None,
            "team_name_ws": r.get("team_name_ws"),
            "nationality_ws": None,
            "positions_ws": _position(r.get("position_ws")),
            "height_ws": None,
        }
        for pid, r in best.items()
    ]


def load_all_us():
    """Load all US player profiles."""
    rows = []
    offset = 0
    while True:
        res = supabase.table("raw_understat_player_profiles") \
            .select("player_id_us, name_us, team_name_us, position_us") \
            .range(offset, offset + 999).execute()
        if not res.data:
            break
        rows.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000
    log.info(f"Loaded {len(rows)} US players")
    return rows


def load_existing_mappings():
    """Load all existing (provider, external_id) from player_external_ids."""
    mappings = set()
    offset = 0
    while True:
        res = supabase.table("player_external_ids") \
            .select("provider, external_id") \
            .range(offset, offset + 999).execute()
        if not res.data:
            break
        for r in res.data:
            mappings.add((r["provider"], r["external_id"]))
        if len(res.data) < 1000:
            break
        offset += 1000
    return mappings


def load_canonical_players():
    """Load all canonical players into memory for matching."""
    players = []
    offset = 0
    while True:
        res = supabase.table("players") \
            .select("lens_player_id, name, normalized_name, first_name, last_name, "
                    "date_of_birth, nationality, position") \
            .range(offset, offset + 999).execute()
        if not res.data:
            break
        players.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000
    return players


def load_aliases():
    """Load all aliases into a dict: normalized_alias → lens_player_id."""
    alias_map = {}
    offset = 0
    while True:
        res = supabase.table("player_aliases") \
            .select("lens_player_id, alias") \
            .range(offset, offset + 999).execute()
        if not res.data:
            break
        for r in res.data:
            norm = normalize_name(r["alias"])
            alias_map[norm] = r["lens_player_id"]
        if len(res.data) < 1000:
            break
        offset += 1000
    return alias_map


def load_external_id_to_player():
    """Load mapping: (provider, external_id) → lens_player_id."""
    mapping = {}
    offset = 0
    while True:
        res = supabase.table("player_external_ids") \
            .select("provider, external_id, lens_player_id") \
            .range(offset, offset + 999).execute()
        if not res.data:
            break
        for r in res.data:
            mapping[(r["provider"], r["external_id"])] = r["lens_player_id"]
        if len(res.data) < 1000:
            break
        offset += 1000
    return mapping


# ─── INSERT HELPERS ───────────────────────────────────────

def insert_canonical_player(name, normalized, first_name, last_name,
                            dob, nationality, position, height,
                            current_international=None):
    """Insert a new canonical player. Returns lens_player_id."""
    player_id = str(uuid.uuid4())
    supabase.table("players").insert({
        "lens_player_id": player_id,
        "name": name,
        "normalized_name": normalized,
        "first_name": first_name,
        "last_name": last_name,
        "date_of_birth": dob,
        "nationality": nationality,
        "position": position,
        "height": height,
        "current_international": current_international,
    }).execute()
    return player_id


def insert_external_id(lens_player_id, provider, external_id,
                        provider_player_name=None, provider_team_name=None):
    """Insert a mapping row in player_external_ids."""
    supabase.table("player_external_ids").insert({
        "id": str(uuid.uuid4()),
        "lens_player_id": lens_player_id,
        "provider": provider,
        "external_id": str(external_id),
        "provider_player_name": provider_player_name,
        "provider_team_name": provider_team_name,
    }).execute()


def load_tm_team_names() -> dict[str, str]:
    """external_id -> provider_team_name for Transfermarkt mappings.

    Needed to spot transfers: Phase 4a can only tell that a player moved by
    comparing the club we just scraped against the club we previously
    recorded, and load_existing_mappings() carries only (provider, id).
    """
    out: dict[str, str] = {}
    offset = 0
    while True:
        res = (supabase.table("player_external_ids")
               .select("external_id, provider_team_name")
               .eq("provider", "transfermarkt")
               .range(offset, offset + 999)
               .execute())
        if not res.data:
            break
        for r in res.data:
            out[str(r["external_id"])] = r.get("provider_team_name") or ""
        if len(res.data) < 1000:
            break
        offset += 1000
    return out


@lru_cache(maxsize=1)
def _tm_club_to_lens_team() -> dict:
    """Transfermarkt club name -> canonical lens_team_id."""
    rows, offset = {}, 0
    while True:
        res = (supabase.table("team_external_ids")
               .select("lens_team_id, provider_name")
               .eq("provider", "transfermarkt")
               .range(offset, offset + 999).execute())
        if not res.data:
            break
        for r in res.data:
            if r.get("provider_name"):
                rows[r["provider_name"]] = r["lens_team_id"]
        if len(res.data) < 1000:
            break
        offset += 1000
    return rows


def set_current_team(lens_player_id: str, tm_club_name: str) -> None:
    """Keep players.current_team_id in step with the club we just recorded.

    This column is read by the search RPC and by every gameweek stat card —
    it supplies the club name, crest and colours. Nothing wrote it: it was
    backfilled once on 2026-03-22 and left, so by August it was null for 760
    players (all of La Liga) and named the WRONG club for 11% of the rest,
    because it predated the summer window. Bruno Guimarraes still read
    Newcastle.

    Writing it here, next to provider_team_name, means the two cannot drift:
    the same event that records a transfer records the club.
    """
    if not tm_club_name:
        return
    team_id = _tm_club_to_lens_team().get(tm_club_name)
    if not team_id:
        return
    (supabase.table("players")
     .update({"current_team_id": team_id})
     .eq("lens_player_id", lens_player_id)
     .execute())


def set_current_team_by_tm(tm_player_id: str, tm_club_name: str) -> None:
    """set_current_team() for the transfer path, which only holds the TM id.

    The already-mapped branch never loads the canonical id — it works purely
    from provider ids — so the lens_player_id is fetched here rather than
    threading it through.
    """
    res = (supabase.table("player_external_ids")
           .select("lens_player_id")
           .eq("provider", "transfermarkt")
           .eq("external_id", str(tm_player_id))
           .limit(1).execute())
    if res.data:
        set_current_team(res.data[0]["lens_player_id"], tm_club_name)


def update_external_team(provider: str, external_id: str, team_name: str) -> None:
    """Point an existing mapping at the player's new club."""
    (supabase.table("player_external_ids")
     .update({"provider_team_name": team_name})
     .eq("provider", provider)
     .eq("external_id", str(external_id))
     .execute())


def _is_dob_corroborated(method: str | None) -> bool:
    """Did this match actually confirm identity, or only agree on a name?

    AN ALIAS IS EVIDENCE, AND THE RESOLVER WRITES ITS OWN EVIDENCE. Phase 4b
    and 4c record a provider's spelling as an alias after a successful match,
    and find_match's step 2 then trusts the alias table with NO corroboration
    at all — name equality and it returns. So a single weak match becomes a
    permanent fact that upgrades itself to a "trusted" method on the next run.

    That loop put Celta Vigo's Javier Rodriguez inside Rodri, and Getafe's
    Alberto Risco inside Isco. Both were mapped, deleted by hand in migration
    0114, and RE-CREATED by the next resolver run — because 0114 removed the
    mappings and left the aliases that regenerate them. Two Rodris in
    Barcelona's XI is what that looks like on the site.

    So an alias may only be minted by a match that corroborated identity with
    a date of birth. A weaker match can still MAP — it is often right, and
    Javier Rodriguez does resolve correctly to Javi Rodriguez at 93% once the
    bad alias is gone — but it must not leave behind evidence that makes the
    next run more confident than this one was.

    Note what this implies for Understat: it publishes no date of birth, so
    find_match is always called with dob=None and nothing it matches can ever
    be corroborated. Phase 4c therefore stops writing aliases entirely, which
    is correct — a source that cannot confirm identity should not be allowed
    to assert it.
    """
    if not method:
        return False
    # Every corroborated label carries its dob step: exact_name+dob,
    # exact_name+dob_disambig, token_subset+dob, fuzzy+dob(NN%). The
    # uncorroborated ones — alias, exact_name, token_subset(single),
    # fuzzy+name(NN%) — deliberately do not.
    return method.startswith(("exact_name+dob", "token_subset+dob", "fuzzy+dob"))


def insert_alias(lens_player_id, alias, source):
    """Insert an alias for a canonical player."""
    supabase.table("player_aliases").insert({
        "id": str(uuid.uuid4()),
        "lens_player_id": lens_player_id,
        "alias": alias,
        "source": source,
    }).execute()


# ─── MATCHING ENGINE ──────────────────────────────────────

def find_match(name, dob, team, canonical_players, alias_map,
               provider="unknown"):
    """
    Try to match a provider player to a canonical player.

    Returns: (lens_player_id, match_method) or (None, None)

    Pipeline (stops at first match):
      1. Exact normalized name + exact DOB         → "exact_name+dob"
      2. Alias table lookup                        → "alias"
      3. Exact normalized name (single match)      → "exact_name"
      4. Exact name + DOB disambig (multi-match)   → "exact_name+dob_disambig"
      5. Token subset + DOB, or ≥2 shared tokens   → "token_subset+dob" / "token_subset(single)"
         (all tokens of shorter name in longer: "Bruno Fernandes" ⊂ "Bruno Miguel Borges Fernandes")
      6. Fuzzy name (token_sort_ratio) + DOB       → "fuzzy+dob(XX%)"
      7. Fuzzy name (token_sort_ratio), team known → "fuzzy+name(XX%)"

    A NOTE ON `team`. Steps 5 and 7 read it as a gate, but it is only a
    PRESENCE check — "the provider told us a club" — never a comparison
    against the canonical player's club, because load_canonical_players()
    does not select one and find_match has nothing to compare against. The
    method labels say "team" for historical reasons; do not read them as
    evidence the clubs agree. Making it a real check means loading each
    canonical player's current_team_id and resolving provider club names
    through team_external_ids, and is worth doing — but a transferred
    player legitimately disagrees with a stale affiliation, so it cannot
    simply be made a hard requirement.

    Nickname cases (Savinho↔Sávio, Casemiro↔Carlos Henrique) CANNOT be
    auto-matched — they require pre-seeded aliases in player_aliases table.
    """
    norm = normalize_name(name)
    norm_team = normalize_team(team) if team else ""

    # ── Step 1: Exact name + exact DOB ──
    if dob:
        for p in canonical_players:
            if p["normalized_name"] == norm and p.get("date_of_birth") == dob:
                return p["lens_player_id"], "exact_name+dob"

    # ── Step 2: Alias table lookup ──
    if norm in alias_map:
        return alias_map[norm], "alias"

    # ── Step 3/4: Exact name (single or team-filtered) ──
    exact_matches = [p for p in canonical_players if p["normalized_name"] == norm]

    if len(exact_matches) == 1:
        return exact_matches[0]["lens_player_id"], "exact_name"

    if len(exact_matches) > 1 and norm_team:
        # Multiple matches — try to disambiguate by team
        # We need to check external_ids for team info, but we can also use DOB
        if dob:
            dob_filtered = [p for p in exact_matches if p.get("date_of_birth") == dob]
            if len(dob_filtered) == 1:
                return dob_filtered[0]["lens_player_id"], "exact_name+dob_disambig"

    # ── Step 5: Token subset ──
    # Handles "Amad Diallo" vs "Amad Diallo Traore" (extra surname)
    # and "Bruno Fernandes" vs "Bruno Miguel Borges Fernandes" (full legal name)
    #
    # WHOLE TOKENS ONLY. This used to fall back to plain string containment
    # (`norm in p_norm or p_norm in norm`), which ignores word boundaries and
    # therefore matched people who merely share a run of letters:
    #
    #   "isco"  in "alberto risco"      -> Alberto Risco (Getafe) became Isco
    #   "rodri" in "javier rodriguez"   -> Javier Rodriguez became Rodri
    #
    # Both were written into player_external_ids and stood: two real players
    # lost their canonical record entirely (they render as "Unknown" wherever
    # a name is needed) and two others picked up a stranger's stats. The
    # fuzzy steps below never came near them -- token_sort_ratio scores those
    # pairs at 47%, far under the 85% threshold. It was containment alone.
    #
    # The containment branch was redundant as well as harmful: every case the
    # docstring cites for it is a token subset, which the check above already
    # catches. What it uniquely added was matches that cross word boundaries,
    # and a name is not a substring search.
    norm_tokens = set(norm.split())
    if len(norm_tokens) >= SUBSTRING_MIN_TOKENS:
        subset_matches = []
        for p in canonical_players:
            p_norm = p["normalized_name"]
            if p_norm == norm:
                continue  # Skip exact matches (handled above)
            p_tokens = set(p_norm.split())
            # Token subset: all tokens of shorter name appear in longer name
            if norm_tokens.issubset(p_tokens) or p_tokens.issubset(norm_tokens):
                subset_matches.append(p)

        if len(subset_matches) == 1:
            match = subset_matches[0]
            if dob and match.get("date_of_birth") == dob:
                return match["lens_player_id"], "token_subset+dob"
            # No DOB: the name overlap is the ONLY evidence, so it has to
            # carry the weight on its own.
            #
            # `norm_team` is not corroboration. It is a presence check -- we
            # know this provider told us *a* club, not that it agrees with
            # the canonical player's, which find_match cannot see
            # (load_canonical_players does not select a team). Reading it as
            # confirmation is how a one-token overlap got waved through.
            #
            # So require at least two shared tokens. "Amad Diallo" inside
            # "Amad Diallo Traore" shares two and is almost certainly the
            # same man; "Rodri" inside "Rodri Sanchez" shares one and is a
            # coin flip between two players who happen to share a common
            # Spanish given name. Without a birthdate, one token is a guess.
            shared = norm_tokens & set(match["normalized_name"].split())
            if norm_team and not dob and len(shared) >= 2:
                return match["lens_player_id"], "token_subset(single)"

        # Multiple subset matches — disambiguate by DOB
        if dob and len(subset_matches) > 1:
            dob_filtered = [p for p in subset_matches
                            if p.get("date_of_birth") == dob]
            if len(dob_filtered) == 1:
                return dob_filtered[0]["lens_player_id"], "token_subset+dob_disambig"

    # ── Step 6: Fuzzy name + DOB ──
    if dob:
        best_score = 0
        best_match = None
        for p in canonical_players:
            if p.get("date_of_birth") != dob:
                continue
            score = fuzz.token_sort_ratio(norm, p["normalized_name"])
            if score > best_score:
                best_score = score
                best_match = p

        if best_match and best_score >= FUZZY_THRESHOLD:
            return best_match["lens_player_id"], f"fuzzy+dob({best_score:.0f}%)"

    # ── Step 7: Fuzzy name + team ──
    if norm_team:
        best_score = 0
        best_match = None
        for p in canonical_players:
            score = fuzz.token_sort_ratio(norm, p["normalized_name"])
            if score > best_score:
                best_score = score
                best_match = p

        if best_match and best_score >= FUZZY_THRESHOLD:
            return best_match["lens_player_id"], f"fuzzy+name({best_score:.0f}%)"

    return None, None


# ─── PHASE 4a: TRANSFERMARKT → CREATE CANONICAL ──────────

def phase_4a(tm_players, existing_mappings, competition_code,
             season_start_year, tm_team_names=None):
    """Create canonical players from Transfermarkt (master source), and keep
    existing players' club affiliation current.

    This used to `continue` on any already-mapped player. That made the
    resolver blind to transfers: a player who moved clubs kept the
    provider_team_name recorded when they were first seen, and
    get_team_squad() reads exactly that column — so the squad list would go
    on showing them at their old club no matter how many times the
    Transfermarkt scraper re-ran.

    Now an already-mapped player whose club has changed gets their mapping
    updated. Everything else about them (canonical row, aliases) is
    untouched, since only the affiliation moved.
    """
    log.info("=" * 60)
    log.info("  PHASE 4a: Transfermarkt → Create Canonical Players")
    log.info("=" * 60)

    tm_team_names = tm_team_names or {}
    created = 0
    skipped = 0
    transferred = 0
    adopted = 0

    # Phase 4a used to go straight from "not already mapped" to "create",
    # never asking whether this person already had a canonical record from
    # another provider. Any player WhoScored or Understat saw first got a
    # second record the moment Transfermarkt covered them.
    #
    # That produced twelve duplicates in the 2026/27 ingest alone — same
    # name, same date of birth, days apart — and Arnaud Kalimuendo split
    # three ways. Migration 0077 cleaned those up; this stops the next
    # league from recreating them.
    canonical = load_canonical_players()
    alias_map = load_aliases()
    log.info(f"  Loaded {len(canonical)} canonical players, {len(alias_map)} "
             f"aliases to check against before creating")

    # Deliberately NARROWER than what Phase 4b and 4c accept.
    #
    # Those phases attach a provider id to a player that already exists; a
    # mistake there is a wrong link. Phase 4a decides whether a PERSON
    # exists, so a false positive silently fuses two different players and
    # every stat they own. A duplicate is recoverable, a fusion is not, so
    # only date-of-birth corroboration and hand-seeded aliases count here —
    # never a bare name match, which "Pablo Martinez" alone would satisfy.
    TRUSTED_FOR_CREATE = ("exact_name+dob", "exact_name+dob_disambig", "alias")

    for i, tm in enumerate(tm_players):
        pid = tm["player_id_tm"]

        # A transfer may only be inferred from a row this season's scrape
        # actually wrote. Squad rows are a current-state snapshot with no
        # history, so an unstamped row says nothing about where the player
        # is now — only where they were when it was written.
        #
        # Treating an old row as current is what produced the 2026-08-22
        # incident: 21 relegated Wolves players were "transferred" to
        # Newcastle because their stale club_id happened to be Newcastle's
        # real one. Absence of the current stamp means DEPARTED, and a
        # departed player keeps their last known club.
        seen_this_season = (
            tm.get("last_seen_competition_code") == competition_code
            and tm.get("last_seen_season_year") == season_start_year
        )
        team_name = (tm_club_to_team(tm.get("club_id_tm"), competition_code,
                                     season_start_year)
                     if seen_this_season else "")

        # Already mapped → update the club if it changed, else leave alone
        if ("transfermarkt", str(pid)) in existing_mappings:
            previous = tm_team_names.get(str(pid), "")
            if team_name and previous and previous != team_name:
                update_external_team("transfermarkt", pid, team_name)
                set_current_team_by_tm(pid, team_name)
                tm_team_names[str(pid)] = team_name
                transferred += 1
                log.info(f"  TRANSFER: {tm.get('name_tm')} — {previous} → {team_name}")
            else:
                skipped += 1
            continue

        name = tm["name_tm"]
        norm = normalize_name(name)
        first_name, last_name = split_name(name)
        dob = tm.get("dob_tm")

        # Does this person already exist, seen first by another provider?
        existing_id, method = find_match(
            name, dob, team_name, canonical, alias_map, provider="transfermarkt")

        if existing_id and method in TRUSTED_FOR_CREATE:
            insert_external_id(
                lens_player_id=existing_id,
                provider="transfermarkt",
                external_id=pid,
                provider_player_name=name,
                provider_team_name=team_name,
            )
            set_current_team(existing_id, team_name)
            existing_mappings.add(("transfermarkt", str(pid)))
            adopted += 1
            log.info(f"  ADOPTED: {name} — already exists ({method}), "
                     f"linking Transfermarkt id instead of creating")
            continue

        # Create canonical player
        lens_id = insert_canonical_player(
            name=name,
            normalized=norm,
            first_name=first_name,
            last_name=last_name,
            dob=dob,
            nationality=tm.get("citizenship_tm"),
            position=tm.get("position_tm"),
            height=tm.get("height_tm"),
            current_international=tm.get("current_international_tm"),
        )

        # Create external ID mapping
        insert_external_id(
            lens_player_id=lens_id,
            provider="transfermarkt",
            external_id=pid,
            provider_player_name=name,
            provider_team_name=team_name,
        )

        set_current_team(lens_id, team_name)
        existing_mappings.add(("transfermarkt", str(pid)))
        created += 1

        # Add to the in-memory index, or a second Transfermarkt row for the
        # same person later in this same run would not see the record we
        # just made and would create another.
        canonical.append({
            "lens_player_id": lens_id,
            "name": name,
            "normalized_name": norm,
            "first_name": first_name,
            "last_name": last_name,
            "date_of_birth": dob,
            "nationality": tm.get("citizenship_tm"),
            "position": tm.get("position_tm"),
        })

        if (i + 1) % 50 == 0:
            log.info(f"  Phase 4a progress: {i + 1}/{len(tm_players)}")

    log.info(f"  Phase 4a DONE: {created} created, {adopted} adopted existing, "
             f"{transferred} transfers applied, {skipped} unchanged")
    return created


# ─── PHASE 4b: WHOSCORED → MATCH TO CANONICAL ────────────

def phase_4b(ws_players, existing_mappings):
    """Match WhoScored players to existing canonical players."""
    log.info("=" * 60)
    log.info("  PHASE 4b: WhoScored → Match to Canonical")
    log.info("=" * 60)

    canonical = load_canonical_players()
    alias_map = load_aliases()
    log.info(f"  Loaded {len(canonical)} canonical players, {len(alias_map)} aliases")

    matched = 0
    created_new = 0
    skipped_no_dob = []
    skipped = 0
    unmatched = []
    method_counts = {}

    for i, ws in enumerate(ws_players):
        pid = ws["player_id_ws"]

        if ("whoscored", str(pid)) in existing_mappings:
            skipped += 1
            continue

        name_ws = ws["name_ws"]
        full_name_ws = ws.get("full_name_ws")
        dob = ws.get("dob_ws")
        team = ws.get("team_name_ws", "")

        # Try name_ws first (shorter, matches TM better)
        lens_id, method = find_match(
            name=name_ws,
            dob=dob,
            team=team,
            canonical_players=canonical,
            alias_map=alias_map,
            provider="whoscored",
        )

        # If name_ws failed AND full_name_ws exists and differs, try full_name_ws
        if not lens_id and full_name_ws and full_name_ws != name_ws:
            lens_id, method = find_match(
                name=full_name_ws,
                dob=dob,
                team=team,
                canonical_players=canonical,
                alias_map=alias_map,
                provider="whoscored",
            )
            if lens_id:
                method = f"{method}(via_full_name)"

        if lens_id:
            insert_external_id(
                lens_player_id=lens_id,
                provider="whoscored",
                external_id=pid,
                provider_player_name=ws["name_ws"],
                provider_team_name=team,
            )
            existing_mappings.add(("whoscored", str(pid)))
            matched += 1
            method_counts[method] = method_counts.get(method, 0) + 1

            # Create aliases for name variants that differ from canonical.
            # Only when the match corroborated identity with a date of birth —
            # see _is_dob_corroborated(). A name-only match may map, but it
            # must not mint an alias that makes the NEXT run trust it more.
            canonical_entry = next(
                (p for p in canonical if p["lens_player_id"] == lens_id), None)
            if canonical_entry and _is_dob_corroborated(method):
                canon_norm = canonical_entry["normalized_name"]
                # Alias for name_ws if different
                ws_norm = normalize_name(name_ws)
                if ws_norm != canon_norm and ws_norm not in alias_map:
                    insert_alias(lens_id, name_ws, "whoscored")
                    alias_map[ws_norm] = lens_id
                # Alias for full_name_ws if different from both canonical and name_ws
                if full_name_ws and full_name_ws != name_ws:
                    full_norm = normalize_name(full_name_ws)
                    if full_norm != canon_norm and full_norm not in alias_map:
                        insert_alias(lens_id, full_name_ws, "whoscored_full_name")
                        alias_map[full_norm] = lens_id
        elif not dob:
            # A CANONICAL ROW WITH NO DATE OF BIRTH CAN NEVER BE ADOPTED.
            #
            # Phase 4a will only attach Transfermarkt to an existing player via
            # TRUSTED_FOR_CREATE — "exact_name+dob", "exact_name+dob_disambig"
            # or a hand-seeded "alias". Every one of those needs a date of
            # birth on BOTH sides. So a player created here without one is
            # unmatchable by construction: when Transfermarkt later sees the
            # same person WITH a dob, find_match can only return a bare
            # "exact_name", that is not trusted, and Phase 4a creates a second
            # canonical player.
            #
            # That is not hypothetical — it is exactly how seven footballers
            # came to exist twice (migration 0123), every pair split the same
            # way: dob and photo on the Transfermarkt row, every statistic on
            # the row without a dob.
            #
            # Narrowing TRUSTED_FOR_CREATE's opposite — letting Phase 4a adopt
            # on a bare name — is NOT the fix. That comment is right that a
            # fusion is worse than a duplicate; "Pablo Martinez" alone would
            # satisfy it. The fix is to stop minting rows that can never be
            # reconciled.
            skipped_no_dob.append(f"  {name_ws} (WS:{pid}, team:{team})")
            skipped += 1
            continue
        else:
            # No match, but we DO have a dob — so this row stays adoptable if
            # Transfermarkt meets him later.
            norm = normalize_name(name_ws)
            first_name, last_name = split_name(name_ws)

            lens_id = insert_canonical_player(
                name=name_ws,
                normalized=norm,
                first_name=first_name,
                last_name=last_name,
                dob=dob,
                nationality=ws.get("nationality_ws"),
                position=ws.get("positions_ws"),
                height=ws.get("height_ws"),
            )

            insert_external_id(
                lens_player_id=lens_id,
                provider="whoscored",
                external_id=pid,
                provider_player_name=name_ws,
                provider_team_name=team,
            )

            existing_mappings.add(("whoscored", str(pid)))
            canonical.append({
                "lens_player_id": lens_id,
                "name": name_ws,
                "normalized_name": norm,
                "first_name": first_name,
                "last_name": last_name,
                "date_of_birth": dob,
                "nationality": ws.get("nationality_ws"),
                "position": ws.get("positions_ws"),
            })

            # Also add full_name_ws as alias for the new canonical entry
            if full_name_ws and full_name_ws != name_ws:
                full_norm = normalize_name(full_name_ws)
                if full_norm != norm and full_norm not in alias_map:
                    insert_alias(lens_id, full_name_ws, "whoscored_full_name")
                    alias_map[full_norm] = lens_id

            created_new += 1
            unmatched.append(f"  NEW: {ws['name_ws']} (WS:{pid}, team:{team})")

        if (i + 1) % 50 == 0:
            log.info(f"  Phase 4b progress: {i + 1}/{len(ws_players)}")

    log.info(f"  Phase 4b DONE: {matched} matched, {created_new} new, {skipped} skipped")
    if skipped_no_dob:
        log.info(f"  Not created — no date of birth, so they could never be "
                 f"adopted later ({len(skipped_no_dob)}):")
        for u in skipped_no_dob[:20]:
            log.info(u)
        if len(skipped_no_dob) > 20:
            log.info(f"  ... and {len(skipped_no_dob) - 20} more")
    log.info(f"  Match methods: {method_counts}")
    if unmatched:
        log.info(f"  New canonical players created from WS ({len(unmatched)}):")
        for u in unmatched[:20]:
            log.info(u)
        if len(unmatched) > 20:
            log.info(f"  ... and {len(unmatched) - 20} more")

    return matched, created_new


# ─── PHASE 4c: UNDERSTAT → MATCH TO CANONICAL ────────────

def phase_4c(us_players, existing_mappings):
    """Match Understat players to existing canonical players."""
    log.info("=" * 60)
    log.info("  PHASE 4c: Understat → Match to Canonical")
    log.info("=" * 60)

    canonical = load_canonical_players()
    alias_map = load_aliases()
    log.info(f"  Loaded {len(canonical)} canonical players, {len(alias_map)} aliases")

    matched = 0
    created_new = 0
    skipped_no_dob = []
    skipped = 0
    unmatched = []
    method_counts = {}

    for i, us in enumerate(us_players):
        pid = us["player_id_us"]

        if ("understat", str(pid)) in existing_mappings:
            skipped += 1
            continue

        name = us["name_us"]
        team_raw = get_us_primary_team(us.get("team_name_us", ""))

        lens_id, method = find_match(
            name=name,
            dob=None,  # Understat has no DOB
            team=team_raw,
            canonical_players=canonical,
            alias_map=alias_map,
            provider="understat",
        )

        if lens_id:
            insert_external_id(
                lens_player_id=lens_id,
                provider="understat",
                external_id=pid,
                provider_player_name=name,
                provider_team_name=team_raw,
            )
            existing_mappings.add(("understat", str(pid)))
            matched += 1
            method_counts[method] = method_counts.get(method, 0) + 1

            # Create alias if normalized names differ — but only from a
            # dob-corroborated match. Understat publishes no date of birth, so
            # this is now never true here, and that is the point: the provider
            # that cannot confirm identity is the one that wrote "Javier
            # Rodriguez" onto Rodri and "Alberto Risco" onto Isco.
            us_norm = normalize_name(name)
            canonical_entry = next(
                (p for p in canonical if p["lens_player_id"] == lens_id), None)
            if (canonical_entry
                    and _is_dob_corroborated(method)
                    and us_norm != canonical_entry["normalized_name"]):
                if us_norm not in alias_map:
                    insert_alias(lens_id, name, "understat")
                    alias_map[us_norm] = lens_id
        else:
            # UNDERSTAT NEVER CREATES A CANONICAL PLAYER, and the reason is
            # structural rather than cautious: raw_understat_player_profiles
            # HAS NO DATE-OF-BIRTH COLUMN. Understat does not publish one. The
            # old code here passed `dob=None` — not because this player's
            # birthday was unknown, but because it is unknowable from this
            # source, for every row, always.
            #
            # And a canonical row without a dob can never be adopted. Phase 4a
            # attaches Transfermarkt to an existing player only via
            # TRUSTED_FOR_CREATE — "exact_name+dob", "exact_name+dob_disambig",
            # "alias" — all of which need a dob on both sides. So this branch
            # could only ever mint players that Transfermarkt is then forced to
            # duplicate when it meets the same person carrying a birthday.
            #
            # It was a duplicate generator by construction, and it built seven
            # of them (migration 0123): dob and photo on the Transfermarkt row,
            # every statistic stranded on the Understat-created twin.
            #
            # This matches the documented architecture ("WhoScored/Understat
            # only MAP to existing canonical players") and the FPL resolver,
            # which reports unmatched players rather than inventing them. An
            # unmatched Understat player is almost always Transfermarkt lag:
            # re-run that scraper and he resolves on the next pass.
            skipped_no_dob.append(f"  {name} (US:{pid}, team:{team_raw})")
            skipped += 1
            continue


        if (i + 1) % 50 == 0:
            log.info(f"  Phase 4c progress: {i + 1}/{len(us_players)}")

    log.info(f"  Phase 4c DONE: {matched} matched, {skipped} skipped "
             f"(Understat never creates canonical players)")
    log.info(f"  Match methods: {method_counts}")
    if skipped_no_dob:
        log.info(f"  Unmatched Understat players ({len(skipped_no_dob)}) — NOT created:")
        for u in skipped_no_dob[:20]:
            log.info(u)
        if len(skipped_no_dob) > 20:
            log.info(f"  ... and {len(skipped_no_dob) - 20} more")
        log.info("  These are usually Transfermarkt lag, not a matcher fault —")
        log.info("  re-run the Transfermarkt scraper, then this, before")
        log.info("  treating any of them as a bug.")

    return matched, created_new


# ─── MAIN ─────────────────────────────────────────────────

def run(phase=None, competition_code="EPL",
        season_start_year=DEFAULT_SEASON_START_YEAR):
    log.info("=" * 60)
    log.info("  LENS RESOLVER — Entity Resolution")
    log.info("=" * 60)
    log.info(f"  Fuzzy threshold: {FUZZY_THRESHOLD}%")
    log.info(f"  Phase: {phase or 'ALL'}")
    log.info(f"  Scope: {competition_code} {season_start_year}")
    log.info("")

    existing_mappings = load_existing_mappings()
    log.info(f"Existing mappings: {len(existing_mappings)}")

    run_4a = phase is None or phase == "4a"
    run_4b = phase is None or phase == "4b"
    run_4c = phase is None or phase == "4c"

    # Phase 4a
    if run_4a:
        tm_players = load_all_tm(competition_code, season_start_year)
        # Club affiliations as currently recorded, so a transfer can be
        # detected by comparison rather than assumed absent.
        tm_team_names = load_tm_team_names()
        tm_created = phase_4a(tm_players, existing_mappings,
                              competition_code, season_start_year,
                              tm_team_names)
    else:
        tm_created = 0

    # Phase 4b
    if run_4b:
        ws_players = load_all_ws()
        ws_matched, ws_new = phase_4b(ws_players, existing_mappings)
    else:
        ws_matched, ws_new = 0, 0

    # Phase 4c
    if run_4c:
        us_players = load_all_us()
        us_matched, us_new = phase_4c(us_players, existing_mappings)
    else:
        us_matched, us_new = 0, 0

    # Final summary
    final_mappings = load_existing_mappings()
    final_players = supabase.table("players") \
        .select("*", count="exact").limit(0).execute()
    final_aliases = supabase.table("player_aliases") \
        .select("*", count="exact").limit(0).execute()

    log.info("")
    log.info("=" * 60)
    log.info("  FINAL SUMMARY")
    log.info("=" * 60)
    log.info(f"  Canonical players : {final_players.count}")
    log.info(f"  External ID maps  : {len(final_mappings)}")
    log.info(f"  Aliases           : {final_aliases.count}")
    log.info("")
    if run_4a:
        log.info(f"  Phase 4a (TM): {tm_created} canonical players created")
    if run_4b:
        log.info(f"  Phase 4b (WS): {ws_matched} matched, {ws_new} new")
    if run_4c:
        log.info(f"  Phase 4c (US): {us_matched} matched, {us_new} new")
    log.info("=" * 60)


def stats():
    """Print current resolver state without making changes."""
    log.info("=" * 60)
    log.info("  LENS RESOLVER — Current State")
    log.info("=" * 60)

    players = supabase.table("players").select("*", count="exact").limit(0).execute()
    mappings = load_existing_mappings()
    aliases = supabase.table("player_aliases").select("*", count="exact").limit(0).execute()

    # Count by provider
    provider_counts = {}
    offset = 0
    while True:
        res = supabase.table("player_external_ids") \
            .select("provider").range(offset, offset + 999).execute()
        if not res.data:
            break
        for r in res.data:
            provider_counts[r["provider"]] = provider_counts.get(r["provider"], 0) + 1
        if len(res.data) < 1000:
            break
        offset += 1000

    log.info(f"  Canonical players : {players.count}")
    log.info(f"  External ID maps  : {len(mappings)}")
    log.info(f"  Aliases           : {aliases.count}")
    log.info(f"  By provider:")
    for prov, count in sorted(provider_counts.items()):
        log.info(f"    {prov:20s}: {count}")

    # Players with all 3 providers
    player_providers = {}
    offset = 0
    while True:
        res = supabase.table("player_external_ids") \
            .select("lens_player_id, provider").range(offset, offset + 999).execute()
        if not res.data:
            break
        for r in res.data:
            player_providers.setdefault(r["lens_player_id"], set()).add(r["provider"])
        if len(res.data) < 1000:
            break
        offset += 1000

    three_way = sum(1 for p in player_providers.values()
                    if {"transfermarkt", "whoscored", "understat"}.issubset(p))
    two_way = sum(1 for p in player_providers.values() if len(p) == 2)
    one_only = sum(1 for p in player_providers.values() if len(p) == 1)

    log.info(f"  Coverage:")
    log.info(f"    All 3 providers : {three_way}")
    log.info(f"    2 providers     : {two_way}")
    log.info(f"    1 provider only : {one_only}")
    log.info("=" * 60)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Lens Entity Resolver")
    parser.add_argument("--phase", choices=["4a", "4b", "4c"],
                        help="Run only a specific phase")
    parser.add_argument("--competition", default="EPL",
                        help="Competition code to resolve (default: EPL)")
    parser.add_argument("--season", type=int, default=DEFAULT_SEASON_START_YEAR,
                        help="Season start year to resolve")
    parser.add_argument("--stats", action="store_true",
                        help="Print current resolver state without changes")
    args = parser.parse_args()

    if args.stats:
        stats()
    else:
        run(phase=args.phase, competition_code=args.competition,
            season_start_year=args.season)
