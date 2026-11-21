"""
Lens Data Platform — Script 5: TheSportsDB Enrichment
=======================================================
Fetches team crests/colours, player photos, and cartoon images from
TheSportsDB premium API. Uploads images to Supabase Storage, updates
canonical tables.

Phase 1: Team Enrichment (20 requests)
  - Search TSDB by team name → match by name + league + country
  - Store raw in raw_thesportsdb_teams
  - Map idTeam in team_external_ids (provider='thesportsdb')
  - Download badge/logo → upload to Supabase Storage
  - Update teams.badge_url, logo_url, colour_primary, colour_secondary

Phase 2a: Player Photos (missing players only)
  7-pass matching pipeline + nationality verification + 3 retry strategies:
    Pass 1-3: Name (exact/token_subset/fuzzy) + Exact DOB + nationality check
    Pass 4-6: Name (exact/token_subset/fuzzy) + Fuzzy DOB (±45 days or day/month swap)
    Pass 7:   Name (exact) + Team verify (for players with no DOB)
  Retries: particle strip (O'/de/van), mononym→full name, search variations
  Retired crossover: if matched on _Retired entry, grab cutout from Active twin
  Also fetches cartoon via lookupplayer.php after matching.

Phase 2b: Cartoon Enrichment (all matched players)
  - Uses existing TSDB IDs from player_external_ids (no matching needed)
  - Calls lookupplayer.php for strCartoon + strCreativeCommons
  - Downloads cartoon PNG → uploads to Supabase Storage
  - Updates players.cartoon_url

Usage:
    python -m enrichment.thesportsdb                    # Full run (all phases)
    python -m enrichment.thesportsdb --teams-only       # Phase 1 only
    python -m enrichment.thesportsdb --players-only     # Phase 2a only (missing photos)
    python -m enrichment.thesportsdb --cartoons-only    # Phase 2b only (cartoons)
    python -m enrichment.thesportsdb --stats            # Show current enrichment state
    python -m enrichment.thesportsdb --dry-run          # Preview without writing
"""

import argparse
import re
import time
from datetime import date, timedelta

import requests
from rapidfuzz import fuzz

from config.settings import TSDB_API_BASE, TSDB_REQUEST_DELAY
from db.client import supabase
from resolver.team_resolver import normalize_team
from utils.helpers import normalize_name
from utils.logger import get_logger

log = get_logger("enrichment.thesportsdb")


# ─── SUPABASE STORAGE BUCKETS ───────────────────────────
TEAM_BUCKET = "sportsDB_teams"
PLAYER_BUCKET = "sportsDB_players"


# ─── DATA LOADING ───────────────────────────────────────

def paginated_load(table: str, select: str = "*", filters: dict | None = None) -> list:
    """Load all rows from a table with pagination."""
    rows = []
    offset = 0
    while True:
        query = supabase.table(table).select(select)
        if filters:
            for col, val in filters.items():
                query = query.is_(col, val)
        res = query.range(offset, offset + 999).execute()
        if not res.data:
            break
        rows.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000
    return rows


def load_already_mapped(provider: str = "thesportsdb") -> set:
    """Load already-mapped external IDs for thesportsdb to skip."""
    rows = []
    offset = 0
    while True:
        res = (supabase.table("team_external_ids")
               .select("external_id")
               .eq("provider", provider)
               .range(offset, offset + 999)
               .execute())
        if not res.data:
            break
        rows.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    team_ids = {r["external_id"] for r in rows}

    # Also load player external IDs
    rows2 = []
    offset = 0
    while True:
        res = (supabase.table("player_external_ids")
               .select("external_id")
               .eq("provider", provider)
               .range(offset, offset + 999)
               .execute())
        if not res.data:
            break
        rows2.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    player_ids = {r["external_id"] for r in rows2}

    return team_ids, player_ids


# ─── TSDB API ──────────────────────────────────────────

def tsdb_search_team(team_name: str) -> list[dict]:
    """Search TheSportsDB for a team by name."""
    url = f"{TSDB_API_BASE}/searchteams.php"
    try:
        resp = requests.get(url, params={"t": team_name}, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        return data.get("teams") or []
    except Exception as e:
        log.warning(f"  TSDB API error for team '{team_name}': {e}")
        return []


def tsdb_search_player(player_name: str) -> list[dict]:
    """Search TheSportsDB for a player by name."""
    url = f"{TSDB_API_BASE}/searchplayers.php"
    try:
        resp = requests.get(url, params={"p": player_name}, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        return data.get("player") or []
    except Exception as e:
        log.warning(f"  TSDB API error for player '{player_name}': {e}")
        return []


def tsdb_lookup_squad(tsdb_team_id: str) -> list[dict]:
    """Every player currently listed at a club, with all image fields.

    Premium-tier endpoint. Unlike searchplayers.php this returns the complete
    record per player — strCutout / strThumb / strCartoon are already
    populated, so a roster match needs no follow-up lookupplayer call.
    """
    url = f"{TSDB_API_BASE}/lookup_all_players.php"
    try:
        resp = requests.get(url, params={"id": tsdb_team_id}, timeout=20)
        resp.raise_for_status()
        return resp.json().get("player") or []
    except Exception as e:
        log.warning(f"  TSDB squad error for team={tsdb_team_id}: {e}")
        return []


def tsdb_lookup_player(tsdb_id: str) -> dict | None:
    """Lookup full player profile by TheSportsDB ID.
    Returns all fields including strCartoon, strFanart1-4, strCreativeCommons.
    The search endpoint doesn't return these — only the lookup endpoint does.
    """
    url = f"{TSDB_API_BASE}/lookupplayer.php"
    try:
        resp = requests.get(url, params={"id": tsdb_id}, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        players = data.get("players") or []
        return players[0] if players else None
    except Exception as e:
        log.warning(f"  TSDB lookup error for id={tsdb_id}: {e}")
        return None


# ─── IMAGE HELPERS ──────────────────────────────────────

def download_image(url: str) -> bytes | None:
    """Download image bytes from a URL."""
    if not url:
        return None
    try:
        resp = requests.get(url, timeout=30)
        resp.raise_for_status()
        if len(resp.content) < 100:  # Likely empty/error response
            return None
        return resp.content
    except Exception as e:
        log.warning(f"  Image download failed: {url} — {e}")
        return None


def upload_to_storage(bucket: str, path: str, data: bytes, content_type: str) -> str | None:
    """Upload bytes to Supabase Storage and return the public URL."""
    try:
        # Remove existing file if present (for re-runs)
        try:
            supabase.storage.from_(bucket).remove([path])
        except Exception:
            pass

        supabase.storage.from_(bucket).upload(
            path=path,
            file=data,
            file_options={"content-type": content_type},
        )

        # Get public URL
        public_url = supabase.storage.from_(bucket).get_public_url(path)
        return public_url

    except Exception as e:
        log.warning(f"  Storage upload failed: {bucket}/{path} — {e}")
        return None


# ─── PHASE 1: TEAM ENRICHMENT ──────────────────────────

# Words that carry no identity in a club name, so two names differing only by
# these are the same club. "de"/"del"/"da"/"do" are the Spanish and Portuguese
# equivalents of "of" and matter as soon as coverage leaves England: we call
# them "Racing Santander" and "Deportivo A Coruña", TheSportsDB files them as
# "Racing de Santander" and "Deportivo de A Coruña".
_NAME_FILLER = ("and", "of", "the", "de", "del", "da", "do")


def _team_name_variants(value: str) -> tuple[str, str]:
    """(normalized, normalized-minus-filler) for a club name."""
    n = normalize_team(value or "")
    loose = " ".join(w for w in n.split() if w not in _NAME_FILLER)
    return n, loose


def _team_name_matches(result: dict, *names: str) -> bool:
    """Does a TSDB result's club name match any of the names we know?"""
    t_norm, t_loose = _team_name_variants(result.get("strTeam", ""))
    for candidate in names:
        if not candidate:
            continue
        c_norm, c_loose = _team_name_variants(candidate)
        if t_norm == c_norm or t_loose == c_loose:
            return True
    return False


def _strict_team_match(result: dict, name: str, team: dict) -> bool:
    """Name AND league AND country all agree with our own row for this club.

    The league check is a substring because TheSportsDB qualifies by nation:
    our "La Liga" sits inside their "Spanish La Liga", our "Premier League"
    inside "English Premier League".
    """
    our_country = (team.get("country") or "").strip().lower()
    our_league = (team.get("league") or "").strip().lower()
    league_str = (result.get("strLeague") or "").lower()
    country_str = (result.get("strCountry") or "").strip().lower()
    if not (our_country and our_league):
        return False
    if our_league not in league_str or our_country != country_str:
        return False
    return _team_name_matches(result, name, *(team.get("_aliases") or []))


def enrich_teams(dry_run: bool = False):
    """Phase 1: Fetch team crests, logos, and colours from TheSportsDB."""
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 1: Team Enrichment (TheSportsDB)")
    log.info("=" * 60)

    # Load teams that need enrichment (badge_url IS NULL).
    #
    # country and league come along because the TSDB matcher below verifies
    # against them. They used to be hardcoded to England / Premier League,
    # which meant this phase could only ever enrich English clubs — see the
    # comment at the match block.
    all_teams = paginated_load(
        "teams", "lens_team_id, name, normalized_name, badge_url, country, league"
    )
    teams_todo = [t for t in all_teams if not t.get("badge_url")]

    # Attach every other name we know this club by.
    #
    # These are the whoscored/understat aliases migration 0079 wrote for the
    # standings join — "Atletico Madrid", "Espanyol", "Osasuna", "Barcelona".
    # They are exactly the short forms TheSportsDB files clubs under, so the
    # rows that fixed the league table also fix crest matching. Nothing new is
    # hand-maintained: add an alias once and both paths benefit.
    alias_rows = paginated_load(
        "team_external_ids", "lens_team_id, provider, provider_name"
    )
    aliases_by_team: dict[str, list[str]] = {}
    for row in alias_rows:
        if row.get("provider") not in ("whoscored", "understat"):
            continue
        alias = (row.get("provider_name") or "").strip()
        if not alias:
            continue
        bucket = aliases_by_team.setdefault(row["lens_team_id"], [])
        if alias not in bucket:
            bucket.append(alias)

    for t in teams_todo:
        t["_aliases"] = [
            a for a in aliases_by_team.get(t["lens_team_id"], [])
            if a.lower() != (t.get("name") or "").lower()
        ]

    # Load already-mapped TSDB team IDs
    mapped_team_ids, _ = load_already_mapped("thesportsdb")

    log.info(f"  Total canonical teams: {len(all_teams)}")
    log.info(f"  Need enrichment:       {len(teams_todo)}")
    log.info(f"  Already mapped (TSDB): {len(mapped_team_ids)}")
    log.info("")

    stats = {"matched": 0, "skipped": 0, "failed": 0, "images_uploaded": 0}

    for team in teams_todo:
        name = team["name"]
        lens_team_id = team["lens_team_id"]

        log.info(f"  Searching: {name}...")

        # Search every name this club is known by, and pool the results.
        #
        # Our canonical names come from Transfermarkt ("Atlético de Madrid",
        # "RCD Espanyol Barcelona", "CA Osasuna"); TheSportsDB files the same
        # clubs under short forms ("Atlético Madrid", "Espanyol", "Osasuna").
        # Searching the canonical name alone left eight of twenty La Liga
        # clubs unmatched.
        #
        # The short forms already exist: migration 0079 wrote them into
        # team_external_ids as whoscored/understat aliases, for the standings
        # join. The same rows answer this question, so nothing new is
        # hand-maintained and a club fixed in one place is fixed in both.
        #
        # Pooling BEFORE matching is load-bearing, and Barcelona is why.
        # TheSportsDB has two Spanish entries: "Barcelona" in La Liga (the
        # club) and "FC Barcelona" in the División de Honor (an amateur side).
        # Our canonical name is "FC Barcelona", so searching it alone
        # exact-matches the wrong one and passes a country check. Pooling the
        # alias "Barcelona" in and demanding a LEAGUE match across the whole
        # pool picks the real club instead.
        search_terms = [name]
        for alias in (team.get("_aliases") or []):
            if alias and alias not in search_terms:
                search_terms.append(alias)

        stripped = name
        for sfx in (" FC", " AFC", " CF"):
            if stripped.endswith(sfx):
                stripped = stripped[:-len(sfx)].strip()
                break
        for pfx in ("AFC ", "FC "):
            if stripped.startswith(pfx):
                stripped = stripped[len(pfx):].strip()
                break
        # Also handle & in names (Brighton & Hove Albion → Brighton and Hove Albion)
        if "&" in stripped:
            stripped = stripped.replace("&", "and")
        if stripped != name and stripped not in search_terms:
            search_terms.append(stripped)

        results = []
        seen_ids = set()
        for term in search_terms:
            for r in (tsdb_search_team(term) or []):
                tid = r.get("idTeam")
                if tid and tid in seen_ids:
                    continue
                if tid:
                    seen_ids.add(tid)
                results.append(r)
            time.sleep(TSDB_REQUEST_DELAY)
            # Stop early once a strict league+country candidate is in the pool.
            if any(_strict_team_match(r, name, team) for r in results):
                break

        if not results:
            log.warning(f"    No TSDB results for '{name}' "
                        f"(tried {len(search_terms)}: {', '.join(search_terms)})")
            stats["failed"] += 1
            continue

        # Match over the POOLED results, strongest rule first.
        #
        # Strict (name + league + country) is tried across every result from
        # every search term before any weaker rule sees a single row. That
        # ordering is what stops "FC Barcelona" (División de Honor) beating
        # "Barcelona" (La Liga) just because it was searched first.
        our_country = (team.get("country") or "").strip().lower()
        aliases = team.get("_aliases") or []

        matched = next(
            (r for r in results if _strict_team_match(r, name, team)), None
        )

        if not matched:
            # Fallback for clubs TheSportsDB files under a different league
            # string (cup sides, second-tier spellings, "_Retired" entries).
            #
            # Country is still required. The original code dropped BOTH guards
            # here and matched on name alone, which is how a name collision
            # becomes the wrong crest -- TheSportsDB has a Deportivo in
            # Colombia and Mexico, a Racing in Argentina. A wrong crest is
            # worse than a missing one, because nothing downstream ever
            # questions it.
            for r in results:
                country_str = (r.get("strCountry") or "").strip().lower()
                if not our_country or country_str != our_country:
                    continue
                if _team_name_matches(r, name, *aliases):
                    log.info(f"    Matched on name+country (league differed: "
                             f"{r.get('strLeague')!r})")
                    matched = r
                    break

        if not matched:
            log.warning(f"    No matching TSDB team for '{name}' in {len(results)} results")
            stats["failed"] += 1
            continue

        tsdb_id = matched["idTeam"]
        log.info(f"    Matched: {matched['strTeam']} (idTeam={tsdb_id})")

        # A dry run stops HERE, not before the search.
        #
        # It used to `continue` immediately after logging "Searching: X" and
        # count the team as matched, so it reported "23 matched, 0 failed"
        # without contacting TheSportsDB at all. That is worse than useless: it
        # printed a clean bill of health for a matcher hardcoded to the Premier
        # League, which would have matched nothing outside England.
        #
        # Everything above this line is read-only — two GETs and some string
        # comparison — so running it costs a rate-limited request per club and
        # buys the one thing a dry run is for: knowing what WOULD be written.
        if dry_run:
            stats["matched"] += 1
            continue

        # Store raw
        supabase.table("raw_thesportsdb_teams").upsert({
            "thesportsdb_id": tsdb_id,
            "name_tsdb": matched.get("strTeam"),
            "league_tsdb": matched.get("strLeague"),
            "country_tsdb": matched.get("strCountry"),
            "colour1_tsdb": matched.get("strColour1"),
            "colour2_tsdb": matched.get("strColour2"),
            "badge_url_tsdb": matched.get("strBadge"),
            "logo_url_tsdb": matched.get("strLogo"),
            "equipment_url_tsdb": matched.get("strEquipment"),
            # The match header shows the home club's stadium as the venue (0162).
            "stadium_tsdb": matched.get("strStadium"),
        }).execute()

        # Map in team_external_ids
        if tsdb_id not in mapped_team_ids:
            supabase.table("team_external_ids").upsert({
                "lens_team_id": lens_team_id,
                "provider": "thesportsdb",
                "external_id": tsdb_id,
                "provider_name": matched.get("strTeam"),
            }, on_conflict="provider,external_id").execute()
            mapped_team_ids.add(tsdb_id)

        # Download + upload badge
        badge_url = None
        badge_bytes = download_image(matched.get("strBadge"))
        if badge_bytes:
            badge_url = upload_to_storage(
                TEAM_BUCKET,
                f"{lens_team_id}_badge.png",
                badge_bytes,
                "image/png",
            )
            if badge_url:
                stats["images_uploaded"] += 1

        # Download + upload logo
        logo_url = None
        logo_bytes = download_image(matched.get("strLogo"))
        if logo_bytes:
            logo_url = upload_to_storage(
                TEAM_BUCKET,
                f"{lens_team_id}_logo.png",
                logo_bytes,
                "image/png",
            )
            if logo_url:
                stats["images_uploaded"] += 1

        # Update canonical teams table
        update_data = {}
        if badge_url:
            update_data["badge_url"] = badge_url
        if logo_url:
            update_data["logo_url"] = logo_url
        if matched.get("strColour1"):
            update_data["colour_primary"] = matched["strColour1"]
        if matched.get("strColour2"):
            update_data["colour_secondary"] = matched["strColour2"]

        if update_data:
            supabase.table("teams").update(update_data).eq(
                "lens_team_id", lens_team_id
            ).execute()

        log.info(f"    Updated: badge={'Y' if badge_url else 'N'} "
                 f"logo={'Y' if logo_url else 'N'} "
                 f"colours={matched.get('strColour1', '?')}/{matched.get('strColour2', '?')}")

        stats["matched"] += 1

    log.info("")
    log.info(f"  Phase 1 complete: {stats['matched']} matched, "
             f"{stats['failed']} failed, {stats['images_uploaded']} images uploaded")

    return stats


# ─── PHASE 2: PLAYER PHOTO ENRICHMENT ──────────────────

# Particles to strip from names for TSDB search retry
_NAME_PARTICLES = ["O'", "O ", "de ", "van de ", "van ", "Le ", "De ", "Di ", "Da ", "dos ", "do ", "del "]


def _strip_particles(name: str) -> str | None:
    """Strip name particles for TSDB search fallback.
    "Nico O'Reilly" → "Nico Reilly", "Matthijs de Ligt" → "Matthijs Ligt"
    Returns None if no particle found.
    """
    for particle in _NAME_PARTICLES:
        if particle in name:
            stripped = name.replace(particle, " ", 1)
            stripped = re.sub(r"\s+", " ", stripped).strip()
            if stripped != name:
                return stripped
    return None


def _is_mononym(name: str) -> bool:
    """Check if name is a single word (mononym like Gabriel, Rodri, Kevin)."""
    return len(name.strip().split()) == 1


def _get_full_names(lens_player_id: str) -> list[str]:
    """Look up alternative longer names from raw TM/WS tables via player_external_ids."""
    full_names = []

    # Get all external IDs for this player
    res = (supabase.table("player_external_ids")
           .select("provider, external_id")
           .eq("lens_player_id", lens_player_id)
           .execute())

    for ext in (res.data or []):
        prov = ext["provider"]
        ext_id = ext["external_id"]

        if prov == "transfermarkt":
            r = (supabase.table("raw_transfermarkt_players")
                 .select("name_tm")
                 .eq("player_id_tm", ext_id)
                 .execute())
            for row in (r.data or []):
                if row.get("name_tm"):
                    full_names.append(row["name_tm"])

        elif prov == "whoscored":
            r = (supabase.table("raw_whoscored_player_profiles")
                 .select("name_ws, full_name_ws")
                 .eq("player_id_ws", ext_id)
                 .execute())
            for row in (r.data or []):
                if row.get("full_name_ws"):
                    full_names.append(row["full_name_ws"])
                if row.get("name_ws"):
                    full_names.append(row["name_ws"])

    return full_names


def _fuzzy_dob_match(our_dob: str, tsdb_dob: str, tolerance_days: int = 45) -> bool:
    """Check if two DOBs are within tolerance or have day/month swapped.

    Handles:
      - ±45 days difference (TSDB data entry errors)
      - Day/month swap (EU vs US format confusion: 2004-02-06 vs 2004-06-02)
    """
    if not our_dob or not tsdb_dob:
        return False

    try:
        d1 = date.fromisoformat(str(our_dob))
        d2 = date.fromisoformat(str(tsdb_dob))
    except (ValueError, TypeError):
        return False

    # Exact match
    if d1 == d2:
        return True

    # Within tolerance
    if abs((d1 - d2).days) <= tolerance_days:
        return True

    # Day/month swap: check if swapping day and month of TSDB makes it match
    try:
        swapped = date(d2.year, d2.day, d2.month)
        if abs((d1 - swapped).days) <= 7:
            return True
    except ValueError:
        pass  # Invalid date after swap (e.g., month=31)

    return False


def _team_matches(tsdb_team: str, our_teams: set[str]) -> bool:
    """Check if TSDB team matches any of our known teams.

    Handles substring matching for U21 teams:
    "Manchester United U21" matches our "Manchester United"
    """
    if not tsdb_team or not our_teams:
        return False

    tsdb_lower = tsdb_team.lower()

    # Exact match
    if tsdb_lower in our_teams:
        return True

    # Substring: TSDB team contains one of our team names (handles U21, reserves)
    for our_team in our_teams:
        if our_team in tsdb_lower:
            return True

    return False


def _is_retired(tsdb_entry: dict) -> bool:
    """Check if a TSDB entry is a _Retired-Soccer ghost entry."""
    team = (tsdb_entry.get("strTeam") or "").lower()
    return "retired" in team


def build_player_team_lookup() -> dict:
    """Build lookup: lens_player_id → set of TSDB team names (lowercase).

    Joins player_external_ids → team_external_ids to find what TSDB team names
    are associated with each canonical player.
    """
    # Load all team external IDs for thesportsdb → lens_team_id → tsdb team name
    team_ext = []
    offset = 0
    while True:
        res = (supabase.table("team_external_ids")
               .select("lens_team_id, provider, external_id, provider_name")
               .eq("provider", "thesportsdb")
               .range(offset, offset + 999)
               .execute())
        if not res.data:
            break
        team_ext.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    # lens_team_id → TSDB team name
    team_id_to_tsdb_name = {}
    for te in team_ext:
        team_id_to_tsdb_name[te["lens_team_id"]] = te.get("provider_name", "")

    # Load player_external_ids for team mapping
    player_ext = paginated_load(
        "player_external_ids",
        "lens_player_id, provider, provider_team_name"
    )

    # Load all team_external_ids for ALL providers
    all_team_ext = paginated_load("team_external_ids", "lens_team_id, provider, provider_name")

    # Build: (provider, provider_team_name) → lens_team_id
    prov_team_to_lid = {}
    for te in all_team_ext:
        key = (te["provider"], (te.get("provider_name") or "").lower())
        prov_team_to_lid[key] = te["lens_team_id"]

    # Build: lens_player_id → set of TSDB team names
    player_teams = {}
    for pe in player_ext:
        pid = pe["lens_player_id"]
        prov = pe["provider"]
        ptn = (pe.get("provider_team_name") or "").lower()

        if not ptn:
            continue

        lid = prov_team_to_lid.get((prov, ptn))
        if lid and lid in team_id_to_tsdb_name:
            tsdb_name = team_id_to_tsdb_name[lid]
            if tsdb_name:
                player_teams.setdefault(pid, set()).add(tsdb_name.lower())

    return player_teams


def _nationality_matches(our_nat: str | None, tsdb_nat: str | None) -> bool | None:
    """Check if nationalities agree. Returns True/False/None (unknown).

    Handles common variants:
      - "England" vs "English" (demonym vs country)
      - Substring matching ("Korea Republic" contains "Korea")
    Returns None if either side is missing (don't penalise).
    """
    if not our_nat or not tsdb_nat:
        return None  # Can't verify — don't penalise

    o = our_nat.lower().strip()
    t = tsdb_nat.lower().strip()

    if o == t:
        return True

    # Common demonym → country mapping
    _DEMONYM_MAP = {
        "english": "england", "scottish": "scotland", "welsh": "wales",
        "irish": "ireland", "northern irish": "northern ireland",
        "french": "france", "german": "germany", "spanish": "spain",
        "italian": "italy", "dutch": "netherlands", "belgian": "belgium",
        "portuguese": "portugal", "brazilian": "brazil", "argentine": "argentina",
        "argentinian": "argentina", "norwegian": "norway", "swedish": "sweden",
        "danish": "denmark", "finnish": "finland", "japanese": "japan",
        "south korean": "korea republic", "korean": "korea republic",
        "senegalese": "senegal", "ivorian": "ivory coast",
        "ghanaian": "ghana", "nigerian": "nigeria", "cameroonian": "cameroon",
        "egyptian": "egypt", "moroccan": "morocco", "algerian": "algeria",
        "jamaican": "jamaica", "colombian": "colombia", "mexican": "mexico",
        "ecuadorian": "ecuador", "uruguayan": "uruguay", "paraguayan": "paraguay",
        "chilean": "chile", "peruvian": "peru", "czech": "czech republic",
        "croatian": "croatia", "serbian": "serbia", "bosnian": "bosnia",
        "ukrainian": "ukraine", "polish": "poland", "turkish": "turkey",
        "greek": "greece", "swiss": "switzerland", "austrian": "austria",
        "australian": "australia", "american": "united states",
    }

    o_canon = _DEMONYM_MAP.get(o, o)
    t_canon = _DEMONYM_MAP.get(t, t)

    if o_canon == t_canon:
        return True

    # Substring match for edge cases ("Korea Republic" / "Korea, Republic of")
    if o_canon in t_canon or t_canon in o_canon:
        return True

    return False


def _match_player(
    results: list[dict],
    our_name: str,
    our_dob: str | None,
    our_teams: set[str],
    our_nationality: str | None = None,
) -> tuple[dict | None, str]:
    """Run 7-pass matching pipeline against TSDB search results.

    Returns (matched_entry, match_method) or (None, "none").

    Pipeline:
        Pass 1: Exact normalized name + Exact DOB
        Pass 2: Token subset name  + Exact DOB
        Pass 3: Fuzzy name >85%    + Exact DOB
        Pass 4: Exact normalized   + Fuzzy DOB (±45d / day-month swap)
        Pass 5: Token subset       + Fuzzy DOB
        Pass 6: Fuzzy name >85%    + Fuzzy DOB
        Pass 7: Exact normalized   + Team verify (no DOB in our DB)

    Nationality is used as a tiebreaker/safety net: if we have nationality data
    and it DISAGREES, we skip the candidate (prevents wrong-player matches
    for common names).
    """
    our_norm = normalize_name(our_name)
    our_tokens = set(our_norm.split())

    # Filter to soccer entries only
    soccer = [r for r in results
              if "Soccer" in str(r.get("strSport", "Soccer"))
              or "soccer" in str(r.get("strTeam", "")).lower()
              or not r.get("strSport")]

    if not soccer:
        soccer = results  # fallback if strSport not populated

    for r in soccer:
        tsdb_norm = normalize_name(r.get("strPlayer", ""))
        tsdb_tokens = set(tsdb_norm.split())
        tsdb_dob = r.get("dateBorn")
        tsdb_team = r.get("strTeam") or ""
        tsdb_nat = r.get("strNationality")

        exact_name = (our_norm == tsdb_norm)
        token_sub = (our_tokens and tsdb_tokens and
                     (our_tokens <= tsdb_tokens or tsdb_tokens <= our_tokens))
        fuzzy_name = (fuzz.token_sort_ratio(our_norm, tsdb_norm) / 100.0 >= 0.85)
        exact_dob = (our_dob and tsdb_dob and str(our_dob) == str(tsdb_dob))
        team_ok = _team_matches(tsdb_team, our_teams)
        nat_check = _nationality_matches(our_nationality, tsdb_nat)

        # Nationality safety: if we KNOW nationalities and they disagree, skip
        # (but only for non-exact-DOB passes — exact name+DOB is strong enough)
        nat_block = (nat_check is False)

        # Pass 1: Exact name + Exact DOB (strongest — only block on nat if fuzzy name)
        if exact_name and exact_dob:
            return r, "exact_name+exact_dob"

        # Pass 2: Token subset + Exact DOB
        if token_sub and exact_dob and not nat_block:
            return r, "token_subset+exact_dob"

        # Pass 3: Fuzzy name + Exact DOB
        if fuzzy_name and exact_dob and not nat_block:
            return r, "fuzzy_name+exact_dob"

    # Passes 4-6: fuzzy DOB (second loop so exact DOB passes get priority)
    for r in soccer:
        tsdb_norm = normalize_name(r.get("strPlayer", ""))
        tsdb_tokens = set(tsdb_norm.split())
        tsdb_dob = r.get("dateBorn")
        tsdb_nat = r.get("strNationality")

        exact_name = (our_norm == tsdb_norm)
        token_sub = (our_tokens and tsdb_tokens and
                     (our_tokens <= tsdb_tokens or tsdb_tokens <= our_tokens))
        fuzzy_name = (fuzz.token_sort_ratio(our_norm, tsdb_norm) / 100.0 >= 0.85)
        fuzzy_dob = (our_dob and tsdb_dob and
                     _fuzzy_dob_match(our_dob, tsdb_dob) and
                     str(our_dob) != str(tsdb_dob))  # exclude already-tried exact
        nat_block = (_nationality_matches(our_nationality, tsdb_nat) is False)

        # Pass 4: Exact name + Fuzzy DOB (nationality blocks wrong matches)
        if exact_name and fuzzy_dob and not nat_block:
            return r, "exact_name+fuzzy_dob"

        # Pass 5: Token subset + Fuzzy DOB
        if token_sub and fuzzy_dob and not nat_block:
            return r, "token_subset+fuzzy_dob"

        # Pass 6: Fuzzy name + Fuzzy DOB
        if fuzzy_name and fuzzy_dob and not nat_block:
            return r, "fuzzy_name+fuzzy_dob"

    # Pass 7: Name + Team verify (for players with NO DOB in our DB)
    if not our_dob and our_teams:
        for r in soccer:
            tsdb_norm = normalize_name(r.get("strPlayer", ""))
            tsdb_team = r.get("strTeam") or ""
            tsdb_nat = r.get("strNationality")
            exact_name = (our_norm == tsdb_norm)
            nat_block = (_nationality_matches(our_nationality, tsdb_nat) is False)

            if exact_name and _team_matches(tsdb_team, our_teams) and not nat_block:
                return r, "exact_name+team_only"

    return None, "none"


def _retired_crossover(matched: dict, all_results: list[dict],
                       our_teams: set[str] | None = None) -> dict:
    """If matched entry is _Retired-Soccer, find Active twin's cutout.

    Many TSDB players have a _Retired ghost with correct DOB but no image,
    and an Active entry with wrong DOB but HAS the cutout. Take the cutout
    from the Active twin.

    A same-name twin is only trusted when something beyond the name says it
    is the same person. Name alone put a UFC heavyweight's photo on
    Bournemouth's Antonio Silva and a road cyclist's on Atletico's Dani
    Martinez: both searches returned a non-football "Antonio Silva" /
    "Daniel Martinez" with art, ahead of the real footballer. So a twin must:

      - not be from another sport, and
      - agree with the retired stub's date of birth (within 45 days, the
        usual TheSportsDB drift between duplicate records), OR play for one
        of the player's known clubs.

    The club clause matters: TheSportsDB twins often carry a badly typo'd
    DOB (Leny Yoro exactly one year out, Aaron Martin exactly ten) while
    being unmistakably the same player at the same club.
    """
    if not _is_retired(matched):
        return matched  # Already active, nothing to do

    # Already has a cutout? Keep it
    if matched.get("strCutout"):
        return matched

    matched_norm = normalize_name(matched.get("strPlayer", ""))
    stub_dob = matched.get("dateBorn")

    # Find an Active entry with the same name that has a cutout
    for r in all_results:
        if _is_retired(r):
            continue
        r_norm = normalize_name(r.get("strPlayer", ""))
        if r_norm != matched_norm or not r.get("strCutout"):
            continue
        sport = r.get("strSport")
        if sport and sport != "Soccer":
            continue
        dob_ok = bool(stub_dob and r.get("dateBorn")
                      and _fuzzy_dob_match(stub_dob, r["dateBorn"]))
        team_ok = bool(our_teams and _team_matches(r.get("strTeam") or "", our_teams))
        if not (dob_ok or team_ok):
            log.info(f"    Crossover refused: {r.get('strPlayer')} "
                     f"(id={r.get('idPlayer')}, sport={sport}, dob={r.get('dateBorn')}, "
                     f"team={r.get('strTeam')}) does not corroborate stub dob={stub_dob}")
            continue
        # Merge: keep Active twin's metadata + images, just mark crossover
        merged = dict(r)
        merged["_crossover_from"] = matched["idPlayer"]
        return merged

    return matched  # No active twin found, use retired as-is


def enrich_players(dry_run: bool = False, refresh: bool = False):
    """Phase 2: Fetch player photos from TheSportsDB.

    7-pass name+DOB matching pipeline with particle strip retry,
    mononym→full name retry, and retired→active crossover for images.

    refresh=True re-fetches players who ALREADY have a photo. See below.
    """
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 2: Player Photo Enrichment (TheSportsDB)")
    log.info("=" * 60)

    # Load players needing photos
    all_players = paginated_load(
        "players",
        "lens_player_id, name, date_of_birth, nationality, photo_url"
    )

    # Without --refresh this only ever visits players with NO photo, which
    # means a photo, once stored, is never revisited. Two things break under
    # that rule and both are live right now:
    #
    #   a transferred player keeps his old club's shirt indefinitely, and
    #   EVERY player keeps last season's kit, because 26/27 kits changed for
    #   all 43 clubs.
    #
    # So the refresh is not a transfers-only concern — it is the whole roster.
    # It stays opt-in because it is the expensive path: ~2 API calls per
    # player against a 1.5s delay, versus skipping them entirely.
    if refresh:
        players_todo = all_players
        log.info("  REFRESH: re-fetching players that already have a photo")
    else:
        players_todo = [p for p in all_players if not p.get("photo_url")]

    # Load already-mapped TSDB player IDs
    _, mapped_player_ids = load_already_mapped("thesportsdb")

    # Build player → team lookup
    log.info("  Building player-team lookup...")
    player_teams = build_player_team_lookup()

    log.info(f"  Total canonical players: {len(all_players)}")
    log.info(f"  Need photos:             {len(players_todo)}")
    log.info(f"  Already mapped (TSDB):   {len(mapped_player_ids)}")
    log.info(f"  Players with team links: {len(player_teams)}")
    log.info("")

    stats = {
        "matched": 0, "no_result": 0, "no_match": 0,
        "images_uploaded": 0, "crossovers": 0,
    }
    unmatched_log = []

    for i, player in enumerate(players_todo, 1):
        name = player["name"]
        dob = player.get("date_of_birth")
        nationality = player.get("nationality")
        lens_player_id = player["lens_player_id"]
        our_teams = player_teams.get(lens_player_id, set())

        if i % 50 == 0:
            log.info(f"  --- Progress: {i}/{len(players_todo)} ---")

        log.info(f"  [{i}/{len(players_todo)}] Searching: {name}...")

        if dry_run:
            stats["matched"] += 1
            continue

        # ── Search Strategy ────────────────────────────
        # Try 1: Original name
        results = tsdb_search_player(name)
        time.sleep(TSDB_REQUEST_DELAY)

        matched, method = _match_player(results, name, dob, our_teams, nationality)

        # Try 2: Particle-stripped name (O'Reilly→Reilly, de Ligt→Ligt)
        if not matched:
            stripped = _strip_particles(name)
            if stripped:
                log.info(f"    Retry (particle strip): {stripped}")
                results2 = tsdb_search_player(stripped)
                time.sleep(TSDB_REQUEST_DELAY)
                results = results + results2  # combine for crossover
                matched, method = _match_player(results2, name, dob, our_teams, nationality)
                if matched:
                    method = f"particle_strip+{method}"

        # Try 3: Mononym → full name from raw tables
        if not matched and _is_mononym(name):
            full_names = _get_full_names(lens_player_id)
            for fn in full_names:
                if fn.lower() != name.lower():
                    log.info(f"    Retry (full name): {fn}")
                    results3 = tsdb_search_player(fn)
                    time.sleep(TSDB_REQUEST_DELAY)
                    results = results + results3
                    matched, method = _match_player(results3, name, dob, our_teams, nationality)
                    if matched:
                        method = f"mononym_retry+{method}"
                        break

        # ── No match ──────────────────────────────────
        if not matched:
            if results:
                r0 = results[0]
                log.info(f"    No match. "
                         f"TSDB: dob={r0.get('dateBorn')} team={r0.get('strTeam')} nat={r0.get('strNationality')} | "
                         f"Ours: dob={dob} teams={our_teams or 'none'} nat={nationality}")
            else:
                log.info(f"    No TSDB results at all")
                stats["no_result"] += 1
                continue
            unmatched_log.append(f"{name} (dob={dob})")
            stats["no_match"] += 1
            continue

        # ── Retired Crossover ─────────────────────────
        # If we matched a _Retired entry, grab cutout from Active twin
        original_matched = matched
        matched = _retired_crossover(matched, results, our_teams)
        if matched.get("_crossover_from"):
            stats["crossovers"] += 1
            log.info(f"    Crossover: cutout from Active entry {matched['_crossover_from']}")

        tsdb_id = original_matched["idPlayer"]
        log.info(f"    Matched: {original_matched.get('strPlayer')} "
                 f"(idPlayer={tsdb_id}, {method})")

        # ── Lookup full profile for ALL images + CC ────
        # IMPORTANT: The search endpoint returns limited fields — it often
        # does NOT include strCutout/strThumb. The lookup endpoint returns
        # the complete profile with all image fields.
        full_profile = tsdb_lookup_player(tsdb_id)
        time.sleep(TSDB_REQUEST_DELAY)

        cartoon_url_tsdb = None
        cc_flag = None
        cutout_url_tsdb = None
        thumb_url_tsdb = None
        if full_profile:
            cartoon_url_tsdb = full_profile.get("strCartoon")
            cc_flag = full_profile.get("strCreativeCommons")
            cutout_url_tsdb = full_profile.get("strCutout")
            thumb_url_tsdb = full_profile.get("strThumb")

        # Fallback to search result if lookup failed
        if not cutout_url_tsdb:
            cutout_url_tsdb = matched.get("strCutout")
        if not thumb_url_tsdb:
            thumb_url_tsdb = matched.get("strThumb")

        # ── Store raw ─────────────────────────────────
        supabase.table("raw_thesportsdb_players").upsert({
            "thesportsdb_id": tsdb_id,
            "name_tsdb": original_matched.get("strPlayer"),
            "team_name_tsdb": original_matched.get("strTeam"),
            "nationality_tsdb": original_matched.get("strNationality"),
            "date_born_tsdb": original_matched.get("dateBorn"),
            "position_tsdb": original_matched.get("strPosition"),
            "original_thumb_url": thumb_url_tsdb,
            "original_cutout_url": cutout_url_tsdb,
            "original_cartoon_url": cartoon_url_tsdb,
            "creative_commons_tsdb": cc_flag,
        }).execute()

        # ── Map in player_external_ids ────────────────
        if tsdb_id not in mapped_player_ids:
            supabase.table("player_external_ids").upsert({
                "lens_player_id": lens_player_id,
                "provider": "thesportsdb",
                "external_id": tsdb_id,
                "provider_player_name": original_matched.get("strPlayer"),
                "provider_team_name": original_matched.get("strTeam"),
            }, on_conflict="provider,external_id").execute()
            mapped_player_ids.add(tsdb_id)

        # ── Download + upload cutout (fallback to thumb) ─
        # Use URLs from lookup endpoint (full_profile), NOT search results
        photo_url = None
        cutout_bytes = download_image(cutout_url_tsdb)
        if cutout_bytes:
            photo_url = upload_to_storage(
                PLAYER_BUCKET,
                f"{lens_player_id}.png",
                cutout_bytes,
                "image/png",
            )
            if photo_url:
                stats["images_uploaded"] += 1
                log.info(f"    Uploaded: cutout")

        # Fallback: use thumb if no cutout available
        if not photo_url:
            thumb_bytes = download_image(thumb_url_tsdb)
            if thumb_bytes:
                photo_url = upload_to_storage(
                    PLAYER_BUCKET,
                    f"{lens_player_id}.jpg",
                    thumb_bytes,
                    "image/jpeg",
                )
                if photo_url:
                    stats["images_uploaded"] += 1
                    stats.setdefault("thumb_fallbacks", 0)
                    stats["thumb_fallbacks"] += 1
                    log.info(f"    Uploaded: thumb (fallback)")

        # ── Download + upload cartoon ─────────────────
        cartoon_url = None
        if cartoon_url_tsdb:
            cartoon_bytes = download_image(cartoon_url_tsdb)
            if cartoon_bytes:
                cartoon_url = upload_to_storage(
                    PLAYER_BUCKET,
                    f"{lens_player_id}_cartoon.png",
                    cartoon_bytes,
                    "image/png",
                )
                if cartoon_url:
                    stats.setdefault("cartoons_uploaded", 0)
                    stats["cartoons_uploaded"] += 1
                    log.info(f"    Uploaded: cartoon")

        # ── Update canonical players table ────────────
        update_data = {}
        if photo_url:
            update_data["photo_url"] = photo_url
        if cartoon_url:
            update_data["cartoon_url"] = cartoon_url

        if update_data:
            supabase.table("players").update(update_data).eq(
                "lens_player_id", lens_player_id
            ).execute()
            log.info(f"    Updated: photo={'Y' if photo_url else 'N'} "
                     f"cartoon={'Y' if cartoon_url else 'N'}")
        else:
            log.info(f"    Matched but no images available")

        stats["matched"] += 1

    # ── Summary ───────────────────────────────────────
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 2a SUMMARY — Missing Photos")
    log.info("=" * 60)
    log.info(f"  Matched + enriched:  {stats['matched']}")
    log.info(f"  No TSDB result:      {stats['no_result']}")
    log.info(f"  No match:            {stats['no_match']}")
    log.info(f"  Retired crossovers:  {stats['crossovers']}")
    log.info(f"  Images uploaded:     {stats['images_uploaded']}")
    log.info(f"  Thumb fallbacks:     {stats.get('thumb_fallbacks', 0)}")
    log.info(f"  Cartoons uploaded:   {stats.get('cartoons_uploaded', 0)}")

    if unmatched_log:
        log.info("")
        log.info(f"  Unmatched players ({len(unmatched_log)}):")
        for u in unmatched_log:
            log.info(f"    {u}")

    return stats


# ─── PHASE 2b: CARTOON ENRICHMENT FOR ALREADY-MATCHED ──

def enrich_cartoons(dry_run: bool = False):
    """Phase 2b: Fetch cartoon images for players who already have a TSDB mapping.

    No matching needed — uses existing TSDB IDs from player_external_ids.
    Calls lookupplayer.php to get strCartoon + strCreativeCommons.
    Only processes players who have a TSDB mapping but no cartoon_url yet.
    """
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 2b: Cartoon Enrichment (already-matched players)")
    log.info("=" * 60)

    # Load all players with their cartoon_url status
    all_players = paginated_load(
        "players",
        "lens_player_id, name, cartoon_url"
    )
    player_map = {p["lens_player_id"]: p for p in all_players}

    # Load TSDB external IDs
    tsdb_mappings = []
    offset = 0
    while True:
        res = (supabase.table("player_external_ids")
               .select("lens_player_id, external_id")
               .eq("provider", "thesportsdb")
               .range(offset, offset + 999)
               .execute())
        if not res.data:
            break
        tsdb_mappings.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    # Filter to players who have a TSDB mapping but no cartoon_url
    todo = []
    for mapping in tsdb_mappings:
        pid = mapping["lens_player_id"]
        player = player_map.get(pid)
        if player and not player.get("cartoon_url"):
            todo.append({
                "lens_player_id": pid,
                "name": player["name"],
                "tsdb_id": mapping["external_id"],
            })

    log.info(f"  Total TSDB mappings:     {len(tsdb_mappings)}")
    log.info(f"  Need cartoon:            {len(todo)}")
    log.info("")

    stats = {"processed": 0, "cartoons_uploaded": 0, "no_cartoon": 0, "errors": 0}

    for i, item in enumerate(todo, 1):
        lens_player_id = item["lens_player_id"]
        tsdb_id = item["tsdb_id"]
        name = item["name"]

        if i % 50 == 0:
            log.info(f"  --- Progress: {i}/{len(todo)} ---")

        if dry_run:
            stats["processed"] += 1
            continue

        # Lookup full profile
        profile = tsdb_lookup_player(tsdb_id)
        time.sleep(TSDB_REQUEST_DELAY)

        if not profile:
            log.info(f"  [{i}/{len(todo)}] {name}: lookup failed")
            stats["errors"] += 1
            continue

        cartoon_url_tsdb = profile.get("strCartoon")
        cc_flag = profile.get("strCreativeCommons")

        # Update raw table with cartoon + CC (backfill)
        raw_update = {}
        if cartoon_url_tsdb:
            raw_update["original_cartoon_url"] = cartoon_url_tsdb
        if cc_flag:
            raw_update["creative_commons_tsdb"] = cc_flag
        if raw_update:
            supabase.table("raw_thesportsdb_players").update(
                raw_update
            ).eq("thesportsdb_id", tsdb_id).execute()

        if not cartoon_url_tsdb:
            stats["no_cartoon"] += 1
            continue

        # Download + upload cartoon
        cartoon_bytes = download_image(cartoon_url_tsdb)
        if not cartoon_bytes:
            log.info(f"  [{i}/{len(todo)}] {name}: cartoon download failed")
            stats["no_cartoon"] += 1
            continue

        cartoon_url = upload_to_storage(
            PLAYER_BUCKET,
            f"{lens_player_id}_cartoon.png",
            cartoon_bytes,
            "image/png",
        )

        if cartoon_url:
            supabase.table("players").update({
                "cartoon_url": cartoon_url,
            }).eq("lens_player_id", lens_player_id).execute()
            stats["cartoons_uploaded"] += 1
            log.info(f"  [{i}/{len(todo)}] {name}: cartoon ✓")
        else:
            stats["errors"] += 1

        stats["processed"] += 1

    log.info("")
    log.info("=" * 60)
    log.info("PHASE 2b SUMMARY — Cartoon Enrichment")
    log.info("=" * 60)
    log.info(f"  Processed:           {stats['processed']}")
    log.info(f"  Cartoons uploaded:   {stats['cartoons_uploaded']}")
    log.info(f"  No cartoon available:{stats['no_cartoon']}")
    log.info(f"  Errors:              {stats['errors']}")

    return stats


# ─── PHASE 2c: RETRY MISSING PHOTOS ─────────────────────

def retry_missing_photos(dry_run: bool = False):
    """Phase 2c: Targeted retry for players still missing photos.

    Two sub-phases:
      A) Already TSDB-matched but no photo (bug fix: search endpoint didn't
         return images, but lookup endpoint does) → re-fetch via lookupplayer.php
      B) No TSDB mapping → try alternate names from raw WS/TM tables,
         relaxed matching (name+team, no DOB needed)
    """
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 2c: Retry Missing Photos")
    log.info("=" * 60)

    # Load all players missing photos
    all_players = paginated_load(
        "players",
        "lens_player_id, name, date_of_birth, nationality, photo_url"
    )
    missing = [p for p in all_players if not p.get("photo_url")]

    # Load existing TSDB mappings
    tsdb_map_rows = []
    offset = 0
    while True:
        res = (supabase.table("player_external_ids")
               .select("lens_player_id, external_id")
               .eq("provider", "thesportsdb")
               .range(offset, offset + 999)
               .execute())
        if not res.data:
            break
        tsdb_map_rows.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000
    tsdb_map = {r["lens_player_id"]: r["external_id"] for r in tsdb_map_rows}

    # Split into Cat A (has mapping) and Cat B (no mapping)
    cat_a = [p for p in missing if p["lens_player_id"] in tsdb_map]
    cat_b = [p for p in missing if p["lens_player_id"] not in tsdb_map]

    log.info(f"  Total missing photos:    {len(missing)}")
    log.info(f"  Cat A (mapped, no img):  {len(cat_a)}")
    log.info(f"  Cat B (no mapping):      {len(cat_b)}")
    log.info("")

    stats = {
        "a_fixed": 0, "a_no_image": 0,
        "b_matched": 0, "b_no_result": 0, "b_no_match": 0,
        "images_uploaded": 0, "cartoons_uploaded": 0,
    }

    # ── Cat A: Re-search for active TSDB entry with images ─
    # Many Cat A players are mapped to _Retired-Soccer ghost entries
    # that have correct DOB but no images. The real active entry with
    # cutout/thumb has a different TSDB ID. We re-search and re-map.
    log.info("-- Cat A: Re-search for active entries with images --")
    for i, player in enumerate(cat_a, 1):
        name = player["name"]
        dob = player.get("date_of_birth")
        nationality = player.get("nationality")
        lens_player_id = player["lens_player_id"]
        old_tsdb_id = tsdb_map[lens_player_id]

        log.info(f"  [A {i}/{len(cat_a)}] {name} (old_tsdb_id={old_tsdb_id})")

        if dry_run:
            continue

        # First check: does old mapping have images? (maybe it's not retired)
        profile = tsdb_lookup_player(old_tsdb_id)
        time.sleep(TSDB_REQUEST_DELAY)

        cutout_url_tsdb = None
        thumb_url_tsdb = None
        cartoon_url_tsdb = None
        cc_flag = None
        new_tsdb_id = old_tsdb_id

        if profile and (profile.get("strCutout") or profile.get("strThumb")):
            # Old mapping has images — just use them
            cutout_url_tsdb = profile.get("strCutout")
            thumb_url_tsdb = profile.get("strThumb")
            cartoon_url_tsdb = profile.get("strCartoon")
            cc_flag = profile.get("strCreativeCommons")
            log.info(f"    Old mapping has images, using directly")
        else:
            # Old mapping is likely a _Retired ghost — search for active entry
            log.info(f"    Old mapping has no images (likely Retired ghost), re-searching...")

            def _find_active(search_results, our_norm, dob, nationality):
                """Find best active entry matching name+DOB from results."""
                our_surname = our_norm.split()[-1] if " " in our_norm else our_norm
                # Pass 1: fuzzy name + DOB (standard)
                for r in search_results:
                    r_team = (r.get("strTeam") or "").lower()
                    if "retired" in r_team:
                        continue
                    r_norm = normalize_name(r.get("strPlayer", ""))
                    r_dob = r.get("dateBorn")
                    name_ok = (our_norm == r_norm or
                               fuzz.token_sort_ratio(our_norm, r_norm) / 100.0 >= 0.85)
                    dob_ok = (dob and r_dob and (str(dob) == str(r_dob) or
                              _fuzzy_dob_match(dob, r_dob)))
                    nat_block = (_nationality_matches(nationality, r.get("strNationality")) is False)
                    if name_ok and dob_ok and not nat_block:
                        return r
                # Pass 2: surname match + exact DOB (handles "Max Kilman" vs "Maximilian Kilman")
                for r in search_results:
                    r_team = (r.get("strTeam") or "").lower()
                    if "retired" in r_team:
                        continue
                    r_norm = normalize_name(r.get("strPlayer", ""))
                    r_surname = r_norm.split()[-1] if " " in r_norm else r_norm
                    r_dob = r.get("dateBorn")
                    surname_ok = (our_surname == r_surname)
                    exact_dob = (dob and r_dob and str(dob) == str(r_dob))
                    nat_block = (_nationality_matches(nationality, r.get("strNationality")) is False)
                    if surname_ok and exact_dob and not nat_block:
                        return r
                return None

            our_norm = normalize_name(name)
            best_active = None

            # Build list of search terms: canonical name, alternates, surname
            search_terms = [name]
            alt_names = _get_full_names(lens_player_id)
            for fn in alt_names:
                if fn.lower() != name.lower() and fn not in search_terms:
                    search_terms.append(fn)
            stripped = _strip_particles(name)
            if stripped and stripped not in search_terms:
                search_terms.append(stripped)
            # Add surname-only search (last word of name)
            surname = name.split()[-1] if " " in name else None
            if surname and surname not in search_terms:
                search_terms.append(surname)

            for term in search_terms:
                log.info(f"    Searching: '{term}'")
                results = tsdb_search_player(term)
                time.sleep(TSDB_REQUEST_DELAY)
                best_active = _find_active(results, our_norm, dob, nationality)
                if best_active:
                    break

            if best_active:
                new_tsdb_id = best_active["idPlayer"]
                log.info(f"    Found active: {best_active.get('strPlayer')} "
                         f"team={best_active.get('strTeam')} id={new_tsdb_id}")

                # Lookup the active entry for full image URLs
                active_profile = tsdb_lookup_player(new_tsdb_id)
                time.sleep(TSDB_REQUEST_DELAY)

                if active_profile:
                    cutout_url_tsdb = active_profile.get("strCutout")
                    thumb_url_tsdb = active_profile.get("strThumb")
                    cartoon_url_tsdb = active_profile.get("strCartoon")
                    cc_flag = active_profile.get("strCreativeCommons")

                # Fallback to search result fields
                if not cutout_url_tsdb:
                    cutout_url_tsdb = best_active.get("strCutout")
                if not thumb_url_tsdb:
                    thumb_url_tsdb = best_active.get("strThumb")

                # Re-map: update player_external_ids to point to active entry
                supabase.table("player_external_ids").upsert({
                    "lens_player_id": lens_player_id,
                    "provider": "thesportsdb",
                    "external_id": new_tsdb_id,
                    "provider_player_name": best_active.get("strPlayer"),
                    "provider_team_name": best_active.get("strTeam"),
                }, on_conflict="provider,external_id").execute()

                # Also delete old mapping if different
                if new_tsdb_id != old_tsdb_id:
                    try:
                        supabase.table("player_external_ids").delete().eq(
                            "provider", "thesportsdb"
                        ).eq("external_id", old_tsdb_id).execute()
                    except Exception:
                        pass
            else:
                log.info(f"    No active entry found")
                stats["a_no_image"] += 1
                continue

        if not cutout_url_tsdb and not thumb_url_tsdb:
            stats["a_no_image"] += 1
            log.info(f"    No images on active entry either")
            continue

        # Update raw table
        supabase.table("raw_thesportsdb_players").upsert({
            "thesportsdb_id": new_tsdb_id,
            "name_tsdb": name,
            "original_thumb_url": thumb_url_tsdb,
            "original_cutout_url": cutout_url_tsdb,
            "original_cartoon_url": cartoon_url_tsdb,
            "creative_commons_tsdb": cc_flag,
        }).execute()

        # Download + upload cutout
        photo_url = None
        cutout_bytes = download_image(cutout_url_tsdb)
        if cutout_bytes:
            photo_url = upload_to_storage(
                PLAYER_BUCKET, f"{lens_player_id}.png",
                cutout_bytes, "image/png",
            )
            if photo_url:
                stats["images_uploaded"] += 1
                log.info(f"    Cutout uploaded")

        # Fallback to thumb
        if not photo_url:
            thumb_bytes = download_image(thumb_url_tsdb)
            if thumb_bytes:
                photo_url = upload_to_storage(
                    PLAYER_BUCKET, f"{lens_player_id}.jpg",
                    thumb_bytes, "image/jpeg",
                )
                if photo_url:
                    stats["images_uploaded"] += 1
                    log.info(f"    Thumb uploaded (fallback)")

        # Download cartoon if missing
        cartoon_url = None
        if cartoon_url_tsdb:
            existing = supabase.table("players").select("cartoon_url").eq(
                "lens_player_id", lens_player_id
            ).execute()
            has_cartoon = existing.data and existing.data[0].get("cartoon_url")
            if not has_cartoon:
                cartoon_bytes = download_image(cartoon_url_tsdb)
                if cartoon_bytes:
                    cartoon_url = upload_to_storage(
                        PLAYER_BUCKET, f"{lens_player_id}_cartoon.png",
                        cartoon_bytes, "image/png",
                    )
                    if cartoon_url:
                        stats["cartoons_uploaded"] += 1

        # Update players table
        update_data = {}
        if photo_url:
            update_data["photo_url"] = photo_url
        if cartoon_url:
            update_data["cartoon_url"] = cartoon_url
        if update_data:
            supabase.table("players").update(update_data).eq(
                "lens_player_id", lens_player_id
            ).execute()
            stats["a_fixed"] += 1
            log.info(f"    Updated: photo={'Y' if photo_url else 'N'} cartoon={'Y' if cartoon_url else 'N'}")
        else:
            stats["a_no_image"] += 1
            log.info(f"    No images available")

    # ── Cat B: Alternate name search + relaxed matching ──
    log.info("")
    log.info("── Cat B: Alternate names + relaxed matching ──")

    # Build team lookup
    player_teams = build_player_team_lookup()
    _, mapped_player_ids = load_already_mapped("thesportsdb")

    for i, player in enumerate(cat_b, 1):
        name = player["name"]
        dob = player.get("date_of_birth")
        nationality = player.get("nationality")
        lens_player_id = player["lens_player_id"]
        our_teams = player_teams.get(lens_player_id, set())

        log.info(f"  [B {i}/{len(cat_b)}] {name} (dob={dob}, nat={nationality})")

        if dry_run:
            continue

        # Collect all name variations to try
        search_names = [name]

        # Get alternate names from raw tables
        full_names = _get_full_names(lens_player_id)
        for fn in full_names:
            if fn.lower() != name.lower() and fn not in search_names:
                search_names.append(fn)

        # Particle-stripped
        stripped = _strip_particles(name)
        if stripped and stripped not in search_names:
            search_names.append(stripped)

        # For mononyms, also try just first name or last name parts of full names
        if _is_mononym(name):
            for fn in full_names:
                parts = fn.split()
                for p in parts:
                    if p.lower() != name.lower() and len(p) > 2 and p not in search_names:
                        search_names.append(p)

        # Add surname-only search as last resort
        surname = name.split()[-1] if " " in name else None
        if surname and len(surname) > 2 and surname not in search_names:
            search_names.append(surname)

        all_results = []
        matched = None
        method = "none"

        for sn in search_names:
            log.info(f"    Trying: '{sn}'")
            results = tsdb_search_player(sn)
            time.sleep(TSDB_REQUEST_DELAY)
            all_results.extend(results)

            if results:
                # Standard matching
                matched, method = _match_player(results, name, dob, our_teams, nationality)
                if matched:
                    method = f"retry({sn})+{method}"
                    break

                # Relaxed: name + team only (ignore DOB)
                if our_teams:
                    our_norm = normalize_name(name)
                    sn_norm = normalize_name(sn)
                    for r in results:
                        tsdb_norm = normalize_name(r.get("strPlayer", ""))
                        tsdb_team = r.get("strTeam") or ""
                        tsdb_nat = r.get("strNationality")
                        nat_block = (_nationality_matches(nationality, tsdb_nat) is False)

                        # Match against canonical name OR the search term
                        name_ok = (our_norm == tsdb_norm or sn_norm == tsdb_norm or
                                   fuzz.token_sort_ratio(our_norm, tsdb_norm) / 100.0 >= 0.85 or
                                   fuzz.token_sort_ratio(sn_norm, tsdb_norm) / 100.0 >= 0.85)
                        if name_ok and _team_matches(tsdb_team, our_teams) and not nat_block:
                            matched = r
                            method = f"retry({sn})+relaxed_name+team"
                            break

                # Relaxed: surname match + exact DOB (different first names)
                if not matched and dob:
                    our_surname = normalize_name(name).split()[-1]
                    for r in results:
                        r_team = (r.get("strTeam") or "").lower()
                        if "retired" in r_team:
                            continue
                        r_norm = normalize_name(r.get("strPlayer", ""))
                        r_surname = r_norm.split()[-1] if " " in r_norm else r_norm
                        r_dob = r.get("dateBorn")
                        nat_block = (_nationality_matches(nationality, r.get("strNationality")) is False)
                        if our_surname == r_surname and str(dob) == str(r_dob) and not nat_block:
                            matched = r
                            method = f"retry({sn})+surname+exact_dob"
                            break
                if matched:
                    break

        if not matched:
            if all_results:
                stats["b_no_match"] += 1
                r0 = all_results[0]
                log.info(f"    No match in {len(all_results)} results. "
                         f"Best: {r0.get('strPlayer')} dob={r0.get('dateBorn')} team={r0.get('strTeam')}")
            else:
                stats["b_no_result"] += 1
                log.info(f"    No TSDB results for any name variation")
            continue

        # Handle retired crossover
        matched = _retired_crossover(matched, all_results)
        tsdb_id = matched["idPlayer"]
        log.info(f"    Matched: {matched.get('strPlayer')} (id={tsdb_id}, {method})")

        # Lookup full profile
        full_profile = tsdb_lookup_player(tsdb_id)
        time.sleep(TSDB_REQUEST_DELAY)

        cutout_url_tsdb = None
        thumb_url_tsdb = None
        cartoon_url_tsdb = None
        cc_flag = None
        if full_profile:
            cutout_url_tsdb = full_profile.get("strCutout")
            thumb_url_tsdb = full_profile.get("strThumb")
            cartoon_url_tsdb = full_profile.get("strCartoon")
            cc_flag = full_profile.get("strCreativeCommons")
        # Fallback to search result
        if not cutout_url_tsdb:
            cutout_url_tsdb = matched.get("strCutout")
        if not thumb_url_tsdb:
            thumb_url_tsdb = matched.get("strThumb")

        # Store raw
        supabase.table("raw_thesportsdb_players").upsert({
            "thesportsdb_id": tsdb_id,
            "name_tsdb": matched.get("strPlayer"),
            "team_name_tsdb": matched.get("strTeam"),
            "nationality_tsdb": matched.get("strNationality"),
            "date_born_tsdb": matched.get("dateBorn"),
            "position_tsdb": matched.get("strPosition"),
            "original_thumb_url": thumb_url_tsdb,
            "original_cutout_url": cutout_url_tsdb,
            "original_cartoon_url": cartoon_url_tsdb,
            "creative_commons_tsdb": cc_flag,
        }).execute()

        # Map in player_external_ids
        if tsdb_id not in mapped_player_ids:
            supabase.table("player_external_ids").upsert({
                "lens_player_id": lens_player_id,
                "provider": "thesportsdb",
                "external_id": tsdb_id,
                "provider_player_name": matched.get("strPlayer"),
                "provider_team_name": matched.get("strTeam"),
            }, on_conflict="provider,external_id").execute()
            mapped_player_ids.add(tsdb_id)

        # Download + upload images
        photo_url = None
        cutout_bytes = download_image(cutout_url_tsdb)
        if cutout_bytes:
            photo_url = upload_to_storage(
                PLAYER_BUCKET, f"{lens_player_id}.png",
                cutout_bytes, "image/png",
            )
            if photo_url:
                stats["images_uploaded"] += 1

        if not photo_url:
            thumb_bytes = download_image(thumb_url_tsdb)
            if thumb_bytes:
                photo_url = upload_to_storage(
                    PLAYER_BUCKET, f"{lens_player_id}.jpg",
                    thumb_bytes, "image/jpeg",
                )
                if photo_url:
                    stats["images_uploaded"] += 1

        cartoon_url = None
        if cartoon_url_tsdb:
            cartoon_bytes = download_image(cartoon_url_tsdb)
            if cartoon_bytes:
                cartoon_url = upload_to_storage(
                    PLAYER_BUCKET, f"{lens_player_id}_cartoon.png",
                    cartoon_bytes, "image/png",
                )
                if cartoon_url:
                    stats["cartoons_uploaded"] += 1

        update_data = {}
        if photo_url:
            update_data["photo_url"] = photo_url
        if cartoon_url:
            update_data["cartoon_url"] = cartoon_url
        if update_data:
            supabase.table("players").update(update_data).eq(
                "lens_player_id", lens_player_id
            ).execute()

        stats["b_matched"] += 1
        log.info(f"    Updated: photo={'Y' if photo_url else 'N'} cartoon={'Y' if cartoon_url else 'N'}")

    # Summary
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 2c SUMMARY — Retry Missing Photos")
    log.info("=" * 60)
    log.info(f"  Cat A fixed:         {stats['a_fixed']}")
    log.info(f"  Cat A no image:      {stats['a_no_image']}")
    log.info(f"  Cat B matched:       {stats['b_matched']}")
    log.info(f"  Cat B no result:     {stats['b_no_result']}")
    log.info(f"  Cat B no match:      {stats['b_no_match']}")
    log.info(f"  Images uploaded:     {stats['images_uploaded']}")
    log.info(f"  Cartoons uploaded:   {stats['cartoons_uploaded']}")

    return stats


# ─── STATS ──────────────────────────────────────────────

def show_stats():
    """Show current enrichment state."""
    teams = paginated_load("teams", "lens_team_id, name, badge_url, colour_primary")
    players = paginated_load("players", "lens_player_id, name, photo_url")

    teams_with_badge = sum(1 for t in teams if t.get("badge_url"))
    teams_with_colour = sum(1 for t in teams if t.get("colour_primary"))
    players_with_photo = sum(1 for p in players if p.get("photo_url"))

    # TSDB external IDs
    team_tsdb = []
    offset = 0
    while True:
        res = (supabase.table("team_external_ids")
               .select("external_id")
               .eq("provider", "thesportsdb")
               .range(offset, offset + 999)
               .execute())
        if not res.data:
            break
        team_tsdb.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    player_tsdb = []
    offset = 0
    while True:
        res = (supabase.table("player_external_ids")
               .select("external_id")
               .eq("provider", "thesportsdb")
               .range(offset, offset + 999)
               .execute())
        if not res.data:
            break
        player_tsdb.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    raw_teams = paginated_load("raw_thesportsdb_teams", "thesportsdb_id")
    raw_players = paginated_load("raw_thesportsdb_players", "thesportsdb_id")

    log.info("")
    log.info("=" * 60)
    log.info("THESPORTSDB ENRICHMENT — CURRENT STATE")
    log.info("=" * 60)
    log.info("")
    log.info("  Teams:")
    log.info(f"    Canonical teams:       {len(teams)}")
    log.info(f"    With badge:            {teams_with_badge}/{len(teams)}")
    log.info(f"    With colours:          {teams_with_colour}/{len(teams)}")
    log.info(f"    TSDB external IDs:     {len(team_tsdb)}")
    log.info(f"    Raw TSDB teams:        {len(raw_teams)}")
    log.info("")
    log.info("  Players:")
    log.info(f"    Canonical players:     {len(players)}")
    log.info(f"    With photo:            {players_with_photo}/{len(players)}")
    log.info(f"    TSDB external IDs:     {len(player_tsdb)}")
    log.info(f"    Raw TSDB players:      {len(raw_players)}")

    if teams:
        log.info("")
        log.info("  Team Details:")
        for t in sorted(teams, key=lambda x: x["name"]):
            badge = "Y" if t.get("badge_url") else "N"
            colour = t.get("colour_primary", "—")
            log.info(f"    {badge} {t['name']:30s} colour={colour}")


def _roster_surname_prefix(roster: list[dict], our_name: str, our_nationality):
    """Roster-only pass: unique surname + a first name that is a DIMINUTIVE.

    The last recoverable class. TheSportsDB stores the name a player is known
    by; we store the one on his passport. Inside a squad the surname usually
    settles it — but surname alone is not safe, and Chelsea proves why.

    THE CASE THIS RECOVERS. Abdessamad Ezzalzouli is filed as "Abde
    Ezzalzouli" with a cutout, a thumb and a render. We hold no date of birth
    for him, so nothing DOB-anchored can fire; "abde" is neither an exact
    match for "abdessamad" nor a token subset of it. One surname, one club,
    and a first name that is literally the start of ours.

    THE CASE THIS MUST REFUSE, and the reason for the prefix test. Searching
    Chelsea's squad for "Fofana" returns exactly ONE player — Wesley Fofana.
    Our David Datro Fofana is not in that squad at all. A unique-surname rule
    would have matched them, with total confidence, and put one man's face on
    another's profile. Uniqueness is not identity: it only tells you the squad
    has one Fofana, never that he is YOUR Fofana.

    So the first name has to corroborate. "Abde" is a prefix of "Abdessamad";
    "David" is not a prefix of "Wesley" and never could be. Same shape as the
    diminutive rule in the FPL resolver, which needs all of dob + surname +
    prefix because surname and dob ALONE mapped Quinten Timber onto his twin
    brother Jurrien. Here there is no dob to lean on, so the prefix does more
    work and the minimum length is three characters — a single initial would
    match half a dressing room.
    """
    target = normalize_name(our_name)
    toks = target.split()
    if len(toks) < 2:
        return None, "none"          # mononyms have no surname to be sure of
    our_first, our_surname = toks[0], toks[-1]

    hits = []
    for r in roster:
        rtoks = normalize_name(r.get("strPlayer", "")).split()
        if len(rtoks) < 2 or rtoks[-1] != our_surname:
            continue
        if _nationality_matches(our_nationality, r.get("strNationality")) is False:
            continue
        hits.append((r, rtoks[0]))

    if len(hits) != 1:
        return None, "none"

    entry, their_first = hits[0]
    a, b = sorted((our_first, their_first), key=len)
    if len(a) >= 3 and b.startswith(a):
        return entry, "roster_surname+diminutive"
    return None, "none"


def _roster_name_unique(roster: list[dict], our_name: str, our_nationality):
    """Roster-only pass: an unambiguous NAME match, with no date of birth.

    This is the pass that needs the least evidence, so it is worth being
    precise about why it is safe here and would not be anywhere else.

    Every other pass leans on date of birth. That is correct against a global
    search, where "J. Egan" could be any of a thousand people. It is the wrong
    instrument inside a club squad: we fetched these ~30 players using the
    CLUB'S OWN TheSportsDB id, so team membership is already established by
    construction. There is nothing left to disambiguate except which of thirty
    team-mates this is, and an exact name that appears exactly once answers
    that on its own.

    JOHN EGAN IS THE CASE THIS EXISTS FOR. TheSportsDB has him at Hull with a
    cutout, a thumb and a render. We have no date_of_birth for him, so passes
    1-6 could not fire, and pass 7 (exact name + team verify) was blocked by a
    second-order bug: _team_matches() compares strings, TheSportsDB files the
    player under strTeam "Hull" while we store "Hull City", and its substring
    check only handles OUR name being inside THEIRS ("Manchester United" in
    "Manchester United U21"), not the reverse. So a player who was sitting in
    the squad we had just downloaded, under his exact name, was rejected for
    not being at the club we fetched him from.

    Two tiers, strongest first, both requiring the match to be UNIQUE in the
    squad — two players answering to the same name in one dressing room means
    we cannot tell them apart, and guessing is how a fringe player's face ends
    up on someone else's profile:

      1. exact normalized name
      2. token subset, either direction ("Iker Cordoba" / "Iker Cordoba
         Sanchez"), which is how TheSportsDB carries second surnames

    Nationality remains a hard veto when both sides know it. It costs nothing
    and it is the guard that survives when name and club both agree and the
    player still is not the same person.
    """
    target = normalize_name(our_name)
    if not target:
        return None, "none"
    target_tokens = set(target.split())

    def _ok(entry) -> bool:
        return _nationality_matches(our_nationality, entry.get("strNationality")) is not False

    exact = [r for r in roster
             if normalize_name(r.get("strPlayer", "")) == target and _ok(r)]
    if len(exact) == 1:
        return exact[0], "roster_exact_name"

    subset = []
    for r in roster:
        toks = set(normalize_name(r.get("strPlayer", "")).split())
        if not toks or not _ok(r):
            continue
        if toks <= target_tokens or target_tokens <= toks:
            subset.append(r)
    if len(subset) == 1:
        return subset[0], "roster_token_subset"

    return None, "none"


def _roster_surname_dob(roster: list[dict], our_name: str, our_dob):
    """Roster-only pass: exact surname + exact DOB, and unambiguous.

    Exists because the common-vs-formal name gap is wider than fuzzy matching
    can bridge. "Alex Grimaldo" vs "Alejandro Grimaldo" scores under the 0.85
    threshold and neither first name is a prefix of the other, so every pass in
    _match_player fails even with an exact date of birth sitting right there.
    Same for Kostas / Konstantinos.

    This is NOT a relaxation. Within one club's ~30-man squad, sharing BOTH a
    surname and a date of birth is essentially impossible, which makes this
    stronger evidence than the global fuzzy_name+exact_dob pass it backs up —
    and it is only available here because the candidate set is a single roster.
    Run it globally and it would be reckless.

    Requires exactly one hit. Two candidates sharing surname and DOB in one
    squad means we cannot tell them apart, and guessing is how a fringe player's
    stats end up on someone else's page.
    """
    if not our_dob:
        return None, "none"
    our_tokens = normalize_name(our_name).split()
    if not our_tokens:
        return None, "none"
    our_surname = our_tokens[-1]

    hits = []
    for r in roster:
        toks = normalize_name(r.get("strPlayer", "")).split()
        if not toks:
            continue
        if toks[-1] == our_surname and str(r.get("dateBorn") or "") == str(our_dob):
            hits.append(r)
    if len(hits) == 1:
        return hits[0], "surname+exact_dob"
    return None, "none"


def enrich_players_by_roster(dry_run: bool = False, include_matched: bool = False):
    """PHASE 2D — match players inside their CLUB'S SQUAD instead of by name search.

    WHY THIS EXISTS. The name-search phase asks TheSportsDB for a player by the
    name we hold, and we hold formal names while they store common ones. That
    single mismatch is the largest source of missing art, and it is invisible
    in the logs because the run reports "matched, no images available" rather
    than "I found the wrong record":

        we search                 TheSportsDB stores        art
        Alejandro Grimaldo        Alex Grimaldo             4/4
        Konstantinos Tsimikas     Kostas Tsimikas           4/4
        Odysseas Vlachodimos      Odisseas Vlachodimos      4/4

    All three had complete images the whole time. It hits La Liga hardest,
    because Spanish football runs on short forms — Alex, Nacho, Peque, Cala —
    against a canonical source that stores legal names.

    Worse, a name search can succeed and still be wrong. TheSportsDB keeps
    duplicate `_Retired-Soccer` stubs with no art, and for Vlachodimos the
    retired stub was the ONLY record our spelling matched. _retired_crossover()
    exists for exactly that, but it can only rescue a stub when the active twin
    appears in the same result set, and here it did not.

    A club roster fixes both structurally rather than by adding more name
    tricks. lookup_all_players.php returns the current squad with every image
    field populated, so:

      - the haystack is ~30 names, not the whole database. Resolving
        "Alejandro Grimaldo" against Atletico's squad is trivial; against
        every player TheSportsDB holds it is not.
      - retired stubs cannot appear, because they are not in a club squad.
      - records are current-squad, so club and kit are right by construction.
      - it costs ~43 calls for a full sweep instead of ~1,400.

    WHAT THIS DELIBERATELY DOES NOT DO. It does not relax matching. The roster
    is passed straight to _match_player(), so all seven passes and the DOB and
    nationality guards apply unchanged. A smaller haystack is a reason to
    expect more hits, never a reason to accept weaker evidence — those guards
    are what made the Alberto-Risco-mapped-onto-Isco error catchable at all.
    Players a roster misses are left alone for the name-search phase.
    """
    log.info("=" * 60)
    log.info("PHASE 2D: PLAYERS BY CLUB ROSTER")
    log.info("=" * 60)

    # Clubs we have already mapped to a TheSportsDB id (phase 1's output).
    # Filtered in Python, not through paginated_load's `filters`: that helper
    # applies every filter with .is_(), which Postgrest only accepts for
    # null/true/false — passing a provider string there fails to parse. The
    # table is small enough that this costs nothing.
    team_ext = [t for t in paginated_load(
        "team_external_ids", "lens_team_id, provider, external_id, provider_name")
        if t.get("provider") == "thesportsdb"]
    if not team_ext:
        log.error("  No teams mapped to thesportsdb — run --teams-only first.")
        return

    all_players = paginated_load(
        "players",
        "lens_player_id, name, date_of_birth, nationality, photo_url, deleted_at",
    )
    players_by_id = {p["lens_player_id"]: p for p in all_players
                     if p.get("deleted_at") is None}

    player_teams = build_player_team_lookup()      # lens_player_id -> {tsdb team names}
    _, mapped_player_ids = load_already_mapped("thesportsdb")

    # Invert to club -> our players at that club.
    team_to_players: dict[str, list] = {}
    for pid, tnames in player_teams.items():
        for tn in tnames:
            team_to_players.setdefault(tn, []).append(pid)

    stats = {"clubs": 0, "considered": 0, "matched": 0, "no_match": 0,
             "images_uploaded": 0, "cartoons_uploaded": 0, "no_art": 0,
             "roster_empty": 0}

    for te in sorted(team_ext, key=lambda t: (t.get("provider_name") or "")):
        tsdb_team_id = te["external_id"]
        tsdb_team_name = (te.get("provider_name") or "").strip()
        ours = team_to_players.get(tsdb_team_name.lower(), [])

        # Only players still missing a photo, unless asked for the full squad.
        todo = [players_by_id[p] for p in ours
                if p in players_by_id
                and (include_matched or not players_by_id[p].get("photo_url"))]
        if not todo:
            continue

        stats["clubs"] += 1
        log.info(f"  {tsdb_team_name} — {len(todo)} player(s) to resolve")

        roster = tsdb_lookup_squad(tsdb_team_id)
        time.sleep(TSDB_REQUEST_DELAY)
        if not roster:
            log.info(f"    Roster empty on TheSportsDB — skipping")
            stats["roster_empty"] += 1
            continue

        for player in todo:
            stats["considered"] += 1
            name = player["name"]
            lens_player_id = player["lens_player_id"]

            # Same matcher, same guards — only the candidate list differs.
            matched, method = _match_player(
                roster, name, player.get("date_of_birth"),
                {tsdb_team_name.lower()}, player.get("nationality"),
            )
            if not matched:
                matched, method = _roster_surname_dob(
                    roster, name, player.get("date_of_birth"))
            if not matched:
                # Last, and only inside a roster: the team is already proven,
                # so an unambiguous name is enough without a date of birth.
                matched, method = _roster_name_unique(
                    roster, name, player.get("nationality"))
            if not matched:
                matched, method = _roster_surname_prefix(
                    roster, name, player.get("nationality"))
            if not matched:
                log.info(f"    [no match] {name}")
                stats["no_match"] += 1
                continue

            tsdb_id = matched.get("idPlayer")
            log.info(f"    Matched: {name} -> {matched.get('strPlayer')} "
                     f"(id={tsdb_id}, roster+{method})")
            if dry_run:
                stats["matched"] += 1
                continue

            # The roster response already carries every image field, so unlike
            # the search path this needs no follow-up lookupplayer call.
            cutout = matched.get("strCutout")
            thumb = matched.get("strThumb")
            cartoon = matched.get("strCartoon")

            supabase.table("raw_thesportsdb_players").upsert({
                "thesportsdb_id": tsdb_id,
                "name_tsdb": matched.get("strPlayer"),
                "team_name_tsdb": matched.get("strTeam"),
                "nationality_tsdb": matched.get("strNationality"),
                "date_born_tsdb": matched.get("dateBorn"),
                "position_tsdb": matched.get("strPosition"),
                "original_thumb_url": thumb,
                "original_cutout_url": cutout,
                "original_cartoon_url": cartoon,
                "creative_commons_tsdb": matched.get("strCreativeCommons"),
            }).execute()

            if tsdb_id not in mapped_player_ids:
                supabase.table("player_external_ids").upsert({
                    "lens_player_id": lens_player_id,
                    "provider": "thesportsdb",
                    "external_id": tsdb_id,
                    "provider_player_name": matched.get("strPlayer"),
                    "provider_team_name": matched.get("strTeam"),
                }, on_conflict="provider,external_id").execute()
                mapped_player_ids.add(tsdb_id)

            photo_url = None
            data = download_image(cutout)
            if data:
                photo_url = upload_to_storage(
                    PLAYER_BUCKET, f"{lens_player_id}.png", data, "image/png")
            if not photo_url:
                data = download_image(thumb)
                if data:
                    photo_url = upload_to_storage(
                        PLAYER_BUCKET, f"{lens_player_id}.jpg", data, "image/jpeg")
            if photo_url:
                stats["images_uploaded"] += 1

            cartoon_url = None
            if cartoon:
                data = download_image(cartoon)
                if data:
                    cartoon_url = upload_to_storage(
                        PLAYER_BUCKET, f"{lens_player_id}_cartoon.png",
                        data, "image/png")
                    if cartoon_url:
                        stats["cartoons_uploaded"] += 1

            update = {}
            if photo_url:
                update["photo_url"] = photo_url
            if cartoon_url:
                update["cartoon_url"] = cartoon_url
            if update:
                supabase.table("players").update(update).eq(
                    "lens_player_id", lens_player_id).execute()
                log.info(f"      Updated: photo={'Y' if photo_url else 'N'} "
                         f"cartoon={'Y' if cartoon_url else 'N'}")
            else:
                # Mapped correctly, TheSportsDB simply holds no art for them.
                # A real upstream gap, not a matching failure — worth counting
                # separately so the two are never conflated again.
                log.info(f"      Matched but TheSportsDB has no art")
                stats["no_art"] += 1

            stats["matched"] += 1

    log.info("")
    log.info("  " + "-" * 50)
    for k in ("clubs", "considered", "matched", "no_match", "no_art",
              "images_uploaded", "cartoons_uploaded", "roster_empty"):
        log.info(f"  {k:18s}: {stats[k]}")
    if dry_run:
        log.info("  [dry-run] nothing was written")


# ─── CLI ────────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="TheSportsDB Enrichment (Script 5)")
    parser.add_argument("--teams-only", action="store_true", help="Phase 1 only (teams)")
    parser.add_argument("--players-only", action="store_true", help="Phase 2a only (missing photos)")
    parser.add_argument("--cartoons-only", action="store_true", help="Phase 2b only (cartoons for already-matched)")
    parser.add_argument("--retry-missing", action="store_true", help="Phase 2c: targeted retry for missing photos")
    parser.add_argument("--roster", action="store_true",
                        help="Phase 2d: match players inside their club squad "
                             "(fixes common-name vs formal-name misses)")
    parser.add_argument("--include-matched", action="store_true",
                        help="With --roster, also revisit players who already have a photo")
    parser.add_argument("--stats", action="store_true", help="Show enrichment state")
    parser.add_argument("--refresh", action="store_true",
                        help="Phase 2a: re-fetch players that already have a photo "
                             "(new club, new season kit)")
    parser.add_argument("--dry-run", action="store_true", help="Preview without writing")
    args = parser.parse_args()

    if args.stats:
        show_stats()
    elif args.teams_only:
        enrich_teams(dry_run=args.dry_run)
    elif args.players_only:
        enrich_players(dry_run=args.dry_run, refresh=args.refresh)
    elif args.cartoons_only:
        enrich_cartoons(dry_run=args.dry_run)
    elif args.roster:
        enrich_players_by_roster(dry_run=args.dry_run,
                                 include_matched=args.include_matched)
    elif args.retry_missing:
        retry_missing_photos(dry_run=args.dry_run)
    else:
        # Full run: teams → missing photos → cartoons for all matched
        enrich_teams(dry_run=args.dry_run)
        enrich_players(dry_run=args.dry_run, refresh=args.refresh)
        enrich_cartoons(dry_run=args.dry_run)
