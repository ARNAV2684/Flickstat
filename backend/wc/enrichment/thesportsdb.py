"""
WC 2026 — TheSportsDB Enrichment (isolated wc_ pipeline)
========================================================
Adds imagery to the canonical layer (the resolver leaves it null):
    wc_teams.badge_url / logo_url / colour_primary / colour_secondary
    wc_players.photo_url (headshot)  / cutout_url (transparent PNG)

Mirrors the EPL Script 5 pattern but is fully self-contained (wc_ tables + two
dedicated public buckets). TheSportsDB premium API (key in settings).

Phase 1 — Teams (48): search by country; the senior men's national team is the
    result with strLeague == "FIFA World Cup" (youth/women/Olympic carry other
    leagues), robust even when TSDB's spelling differs (Czech Republic, Turkey,
    Bosnia-Herzegovina). Store raw -> wc_team_external_ids(thesportsdb) -> upload
    badge+logo -> wc_teams badge/logo/colours.
Phase 2 — Players (~1246): 7-pass name+DOB matcher with nationality as a hard
    safety gate (every WC player has a reliable WC-nation), particle-strip +
    mononym->full-name retries. Store raw -> wc_player_external_ids(thesportsdb)
    -> upload cutout->cutout_url + thumb->photo_url.

Idempotent: skips teams/players that already have imagery; re-maps external ids
on conflict. Buckets: wc-sportsdb-teams, wc-sportsdb-players (public).

Usage:
    python -m wc.enrichment.thesportsdb                 # full (teams + players)
    python -m wc.enrichment.thesportsdb --teams-only
    python -m wc.enrichment.thesportsdb --players-only
    python -m wc.enrichment.thesportsdb --stats
    python -m wc.enrichment.thesportsdb --dry-run [--limit N]
"""

import argparse
import re
import time
from datetime import date

import requests
from rapidfuzz import fuzz

from config.settings import TSDB_API_BASE, TSDB_REQUEST_DELAY
from db.client import supabase
from utils.helpers import normalize_name
from utils.logger import get_logger

log = get_logger("wc.enrichment.thesportsdb")

TEAM_BUCKET = "wc-sportsdb-teams"
PLAYER_BUCKET = "wc-sportsdb-players"


def _a(s) -> str:
    """ASCII-fold for log lines (Windows cp1252 console can't encode many chars)."""
    return (s or "").encode("ascii", "replace").decode("ascii")


# ─── DATA LOADING ───────────────────────────────────────

def _paginated(table: str, select: str, eq: dict | None = None,
               is_null: list[str] | None = None) -> list[dict]:
    """Page a table 1000 rows at a time, ordered by the first selected column
    (a stable order is required or .range() boundaries shift between pages)."""
    order_col = select.split(",")[0].strip()
    rows, start = [], 0
    while True:
        q = supabase.table(table).select(select).order(order_col)
        for k, v in (eq or {}).items():
            q = q.eq(k, v)
        for k in (is_null or []):
            q = q.is_(k, "null")
        data = q.range(start, start + 999).execute().data or []
        rows.extend(data)
        if len(data) < 1000:
            return rows
        start += 1000


def _mapped_tsdb_ids(table: str) -> set[str]:
    return {r["external_id"] for r in
            _paginated(table, "external_id", eq={"provider": "thesportsdb"})}


# ─── TSDB API ──────────────────────────────────────────

def _api_get(endpoint: str, params: dict) -> dict:
    try:
        resp = requests.get(f"{TSDB_API_BASE}/{endpoint}", params=params, timeout=15)
        resp.raise_for_status()
        return resp.json() or {}
    except Exception as e:
        log.warning(f"  TSDB {endpoint} {params}: {e}")
        return {}


def tsdb_search_team(name: str) -> list[dict]:
    return _api_get("searchteams.php", {"t": name}).get("teams") or []


def tsdb_search_player(name: str) -> list[dict]:
    return _api_get("searchplayers.php", {"p": name}).get("player") or []


def tsdb_lookup_player(tsdb_id: str) -> dict | None:
    players = _api_get("lookupplayer.php", {"id": tsdb_id}).get("players") or []
    return players[0] if players else None


# ─── IMAGE HELPERS ──────────────────────────────────────

def download_image(url: str | None) -> bytes | None:
    if not url:
        return None
    try:
        resp = requests.get(url, timeout=30)
        resp.raise_for_status()
        return resp.content if len(resp.content) >= 100 else None
    except Exception as e:
        log.warning(f"  image download failed: {url} - {e}")
        return None


def upload_to_storage(bucket: str, path: str, data: bytes, content_type: str) -> str | None:
    try:
        try:
            supabase.storage.from_(bucket).remove([path])   # replace on re-run
        except Exception:
            pass
        supabase.storage.from_(bucket).upload(
            path=path, file=data, file_options={"content-type": content_type})
        return supabase.storage.from_(bucket).get_public_url(path)
    except Exception as e:
        log.warning(f"  storage upload failed {bucket}/{path}: {e}")
        return None


def _retry(fn, label: str, attempts: int = 4):
    """Retry a Supabase write through a transient network blip (Server disconnected /
    getaddrinfo) instead of letting it kill a ~1200-player run. `fn` rebuilds + executes."""
    for i in range(1, attempts + 1):
        try:
            return fn()
        except Exception as e:
            if i == attempts:
                raise
            log.warning(f"  db [{label}] attempt {i}/{attempts} failed: {e} - retry {i*3}s")
            time.sleep(i * 3)


# ─── PHASE 1: TEAMS ─────────────────────────────────────

# Our country_name -> extra TSDB strTeam spellings we accept as the senior team
# (the league=="FIFA World Cup" filter already nails it; these are belt-and-braces).
_TEAM_ALIASES = {
    "czechia": {"czech republic"},
    "turkiye": {"turkey", "turkiye"},
    "bosnia": {"bosnia-herzegovina", "bosnia and herzegovina"},
}


def _match_team(results: list[dict], country: str) -> dict | None:
    norm_country = normalize_name(country)
    aliases = _TEAM_ALIASES.get(norm_country, set()) | {norm_country}
    soccer = [r for r in results if (r.get("strSport") or "Soccer") == "Soccer"]

    # Primary: the senior men's team is uniquely strLeague == "FIFA World Cup".
    seniors = [r for r in soccer if (r.get("strLeague") or "") == "FIFA World Cup"]
    if len(seniors) == 1:
        return seniors[0]
    if len(seniors) > 1:                              # tie-break by exact name
        for r in seniors:
            if normalize_name(r.get("strTeam", "")) in aliases:
                return r
        return seniors[0]

    # Fallback: exact/alias name among soccer entries, excluding obvious variants.
    for r in soccer:
        nt = normalize_name(r.get("strTeam", ""))
        if nt in aliases and not re.search(r"\b(u17|u20|u21|u23|women|olympic)\b", nt):
            return r
    return None


def enrich_teams(dry_run: bool = False, limit: int | None = None) -> dict:
    log.info("=" * 60)
    log.info("PHASE 1: Team enrichment (TheSportsDB)")
    log.info("=" * 60)

    teams = _paginated("wc_teams", "lens_wc_team_id,country_name,normalized_name,badge_url")
    todo = [t for t in teams if not t.get("badge_url")]
    if limit:
        todo = todo[:limit]
    mapped = _mapped_tsdb_ids("wc_team_external_ids")
    log.info(f"  teams={len(teams)} need-enrichment={len(todo)} already-mapped={len(mapped)}")

    st = {"matched": 0, "no_match": 0, "images": 0}
    for t in todo:
        country = t["country_name"]
        lid = t["lens_wc_team_id"]
        log.info(f"  searching: {_a(country)}")
        if dry_run:
            st["matched"] += 1
            continue

        results = tsdb_search_team(country)
        time.sleep(TSDB_REQUEST_DELAY)
        m = _match_team(results, country)
        if not m:
            log.warning(f"    NO MATCH for {_a(country)} ({len(results)} results)")
            st["no_match"] += 1
            continue

        tsdb_id = m["idTeam"]
        log.info(f"    matched: {_a(m.get('strTeam'))} (idTeam={tsdb_id}, {m.get('strLeague')})")

        supabase.table("wc_raw_thesportsdb_teams").upsert({
            "thesportsdb_id": tsdb_id, "name_tsdb": m.get("strTeam"),
            "league_tsdb": m.get("strLeague"), "country_tsdb": m.get("strCountry"),
            "colour1_tsdb": m.get("strColour1"), "colour2_tsdb": m.get("strColour2"),
            "colour3_tsdb": m.get("strColour3"), "badge_url_tsdb": m.get("strBadge"),
            "logo_url_tsdb": m.get("strLogo"), "equipment_url_tsdb": m.get("strEquipment"),
        }).execute()

        supabase.table("wc_team_external_ids").upsert({
            "lens_wc_team_id": lid, "provider": "thesportsdb",
            "external_id": tsdb_id, "provider_name": m.get("strTeam"),
        }, on_conflict="provider,external_id").execute()

        badge_url = logo_url = None
        b = download_image(m.get("strBadge"))
        if b:
            badge_url = upload_to_storage(TEAM_BUCKET, f"{lid}_badge.png", b, "image/png")
            st["images"] += bool(badge_url)
        lg = download_image(m.get("strLogo"))
        if lg:
            logo_url = upload_to_storage(TEAM_BUCKET, f"{lid}_logo.png", lg, "image/png")
            st["images"] += bool(logo_url)

        upd = {}
        if badge_url:
            upd["badge_url"] = badge_url
        if logo_url:
            upd["logo_url"] = logo_url
        if m.get("strColour1"):
            upd["colour_primary"] = m["strColour1"]
        if m.get("strColour2"):
            upd["colour_secondary"] = m["strColour2"]
        if upd:
            supabase.table("wc_teams").update(upd).eq("lens_wc_team_id", lid).execute()
        log.info(f"    badge={'Y' if badge_url else 'N'} logo={'Y' if logo_url else 'N'} "
                 f"colours={m.get('strColour1','?')}/{m.get('strColour2','?')}")
        st["matched"] += 1

    log.info(f"  PHASE 1 done: {st['matched']} matched, {st['no_match']} no-match, "
             f"{st['images']} images uploaded")
    return st


# ─── PHASE 2: PLAYERS ───────────────────────────────────

_PARTICLES = ["O'", "de ", "van de ", "van ", "Le ", "De ", "Di ", "Da ", "dos ", "do ", "del "]

# Demonym/variant -> canonical country, so nationality agreement is robust.
_DEMONYM = {
    "english": "england", "scottish": "scotland", "welsh": "wales",
    "french": "france", "german": "germany", "spanish": "spain",
    "italian": "italy", "dutch": "netherlands", "belgian": "belgium",
    "portuguese": "portugal", "brazilian": "brazil", "argentine": "argentina",
    "argentinian": "argentina", "norwegian": "norway", "swedish": "sweden",
    "japanese": "japan", "south korean": "korea republic", "korean": "korea republic",
    "senegalese": "senegal", "ivorian": "ivory coast", "ghanaian": "ghana",
    "egyptian": "egypt", "moroccan": "morocco", "algerian": "algeria",
    "colombian": "colombia", "mexican": "mexico", "ecuadorian": "ecuador",
    "uruguayan": "uruguay", "paraguayan": "paraguay", "czech": "czech republic",
    "croatian": "croatia", "swiss": "switzerland", "austrian": "austria",
    "australian": "australia", "american": "usa", "united states": "usa",
    "turkish": "turkey", "turkiye": "turkey", "tunisian": "tunisia",
    "iranian": "iran", "iraqi": "iraq", "saudi": "saudi arabia",
    "saudi arabian": "saudi arabia", "qatari": "qatar", "jordanian": "jordan",
    "uzbek": "uzbekistan", "uzbekistani": "uzbekistan", "panamanian": "panama",
    "haitian": "haiti", "south african": "south africa", "new zealander": "new zealand",
    "czechia": "czech republic", "bosnian": "bosnia", "bosnia-herzegovina": "bosnia",
    "cape verdean": "cape verde", "curacaoan": "curacao",
    "congolese": "dr congo", "dr congo": "dr congo",
}


def _canon_nat(s: str) -> str:
    n = normalize_name(s)
    return _DEMONYM.get(n, n)


def _nat_agrees(ours: str | None, theirs: str | None) -> bool | None:
    """True/False/None(unknown). None when either side missing — don't penalise."""
    if not ours or not theirs:
        return None
    o, t = _canon_nat(ours), _canon_nat(theirs)
    if o == t or o in t or t in o:
        return True
    return False


def _strip_particle(name: str) -> str | None:
    for p in _PARTICLES:
        if p in name:
            s = re.sub(r"\s+", " ", name.replace(p, " ", 1)).strip()
            if s != name:
                return s
    return None


def _is_mononym(name: str) -> bool:
    return len(name.strip().split()) == 1


def _full_names(lens_id: str) -> list[str]:
    """Longer name forms from raw TM/WS tables (for mononym retries)."""
    out = []
    ext = (supabase.table("wc_player_external_ids")
           .select("provider,external_id").eq("lens_wc_player_id", lens_id).execute().data or [])
    for e in ext:
        if e["provider"] == "transfermarkt":
            r = (supabase.table("wc_raw_transfermarkt_players").select("name_tm")
                 .eq("player_id_tm", e["external_id"]).execute().data or [])
            out += [x["name_tm"] for x in r if x.get("name_tm")]
        elif e["provider"] == "whoscored":
            r = (supabase.table("wc_raw_whoscored_player_profiles")
                 .select("name_ws,full_name_ws").eq("player_id_ws", e["external_id"])
                 .execute().data or [])
            for x in r:
                out += [v for v in (x.get("full_name_ws"), x.get("name_ws")) if v]
    return out


def _match_player(results: list[dict], name: str, dob: str | None,
                  nationality: str | None) -> tuple[dict | None, str]:
    """Name+DOB passes with nationality as a hard safety gate. Returns (entry, method).
    Exact name + exact DOB is strong enough to accept even if nat is unknown; every
    other pass requires nationality to NOT disagree."""
    our_norm = normalize_name(name)
    our_tokens = set(our_norm.split())
    soccer = [r for r in results
              if "Soccer" in str(r.get("strSport") or "Soccer")] or results

    def name_forms(r):
        tn = normalize_name(r.get("strPlayer", ""))
        tt = set(tn.split())
        exact = our_norm == tn
        subset = bool(our_tokens and tt and (our_tokens <= tt or tt <= our_tokens))
        fuzzy = fuzz.token_sort_ratio(our_norm, tn) >= 85
        return exact, subset, fuzzy

    # Exact-DOB passes first (strongest).
    for r in soccer:
        exact, subset, fuzzy = name_forms(r)
        exact_dob = bool(dob and r.get("dateBorn") and str(dob) == str(r["dateBorn"]))
        nat_block = _nat_agrees(nationality, r.get("strNationality")) is False
        if exact and exact_dob:
            return r, "exact_name+exact_dob"
        if subset and exact_dob and not nat_block:
            return r, "subset+exact_dob"
        if fuzzy and exact_dob and not nat_block:
            return r, "fuzzy+exact_dob"

    # Name + nationality (no DOB agreement) — nationality REQUIRED to agree here.
    for r in soccer:
        exact, subset, fuzzy = name_forms(r)
        nat_ok = _nat_agrees(nationality, r.get("strNationality")) is True
        if exact and nat_ok:
            return r, "exact_name+nationality"
        if subset and nat_ok:
            return r, "subset+nationality"
    return None, "none"


def enrich_players(dry_run: bool = False, limit: int | None = None) -> dict:
    log.info("=" * 60)
    log.info("PHASE 2: Player photo enrichment (TheSportsDB)")
    log.info("=" * 60)

    players = _paginated(
        "wc_players", "lens_wc_player_id,full_name,date_of_birth,nationality,photo_url",
        is_null=["deleted_at"])
    todo = [p for p in players if not p.get("photo_url")]
    if limit:
        todo = todo[:limit]
    mapped = _mapped_tsdb_ids("wc_player_external_ids")
    log.info(f"  players={len(players)} need-photo={len(todo)} already-mapped={len(mapped)}")

    st = {"matched": 0, "no_result": 0, "no_match": 0, "photos": 0, "cutouts": 0}
    unmatched = []

    for i, p in enumerate(todo, 1):
        name = p["full_name"]
        dob = p.get("date_of_birth")
        nat = p.get("nationality")
        lid = p["lens_wc_player_id"]
        if i % 50 == 0:
            log.info(f"  --- {i}/{len(todo)} ---")
        log.info(f"  [{i}/{len(todo)}] {_a(name)} (dob={dob}, {_a(nat)})")
        if dry_run:
            st["matched"] += 1
            continue

        try:
            _enrich_one_player(p, st, unmatched)
        except Exception as e:
            # one player must never kill the whole run; photo_url stays null -> a
            # --players-only re-run retries this player (idempotent).
            log.warning(f"    error enriching {_a(name)}: {e} - skipping")

    log.info("=" * 60)
    log.info(f"  PHASE 2 done: matched={st['matched']} no_match={st['no_match']} "
             f"no_result={st['no_result']} photos={st['photos']} cutouts={st['cutouts']}")
    if unmatched:
        log.info(f"  unmatched ({len(unmatched)}):")
        for u in unmatched:
            log.info(f"    {_a(u)}")
    return st


def _enrich_one_player(p: dict, st: dict, unmatched: list) -> None:
    """Match + enrich a single player (search, image upload, raw + canonical writes)."""
    name = p["full_name"]
    dob = p.get("date_of_birth")
    nat = p.get("nationality")
    lid = p["lens_wc_player_id"]

    results = tsdb_search_player(name)
    time.sleep(TSDB_REQUEST_DELAY)
    m, method = _match_player(results, name, dob, nat)

    if not m:                                           # retry: particle strip
        s = _strip_particle(name)
        if s:
            r2 = tsdb_search_player(s)
            time.sleep(TSDB_REQUEST_DELAY)
            m, method = _match_player(r2, name, dob, nat)
            if m:
                method = "particle+" + method

    if not m and _is_mononym(name):                     # retry: mononym -> full name
        for fn in _full_names(lid):
            if fn.lower() == name.lower():
                continue
            r3 = tsdb_search_player(fn)
            time.sleep(TSDB_REQUEST_DELAY)
            m, method = _match_player(r3, fn, dob, nat)
            if m:
                method = "mononym+" + method
                break

    if not m:
        if results:
            st["no_match"] += 1
            unmatched.append(f"{name} (dob={dob}, {nat})")
        else:
            st["no_result"] += 1
        return

    tsdb_id = m["idPlayer"]
    log.info(f"    matched: {_a(m.get('strPlayer'))} (id={tsdb_id}, {method})")

    # The search endpoint often omits images; the lookup endpoint has them.
    prof = tsdb_lookup_player(tsdb_id)
    time.sleep(TSDB_REQUEST_DELAY)
    cutout = (prof or {}).get("strCutout") or m.get("strCutout")
    thumb = (prof or {}).get("strThumb") or m.get("strThumb")

    _retry(lambda: supabase.table("wc_raw_thesportsdb_players").upsert({
        "thesportsdb_id": tsdb_id, "name_tsdb": m.get("strPlayer"),
        "team_name_tsdb": m.get("strTeam"), "nationality_tsdb": m.get("strNationality"),
        "date_born_tsdb": m.get("dateBorn"), "position_tsdb": m.get("strPosition"),
        "original_thumb_url": thumb, "original_cutout_url": cutout,
        "original_cartoon_url": (prof or {}).get("strCartoon"),
        "creative_commons_tsdb": (prof or {}).get("strCreativeCommons"),
    }).execute(), "raw")

    _retry(lambda: supabase.table("wc_player_external_ids").upsert({
        "lens_wc_player_id": lid, "provider": "thesportsdb",
        "external_id": tsdb_id, "provider_player_name": m.get("strPlayer"),
        "provider_team_name": m.get("strTeam"),
    }, on_conflict="provider,external_id").execute(), "ext")

    # cutout_url <- transparent cutout; photo_url <- headshot thumb (fallback cutout)
    cutout_url = photo_url = None
    cb = download_image(cutout)
    if cb:
        cutout_url = upload_to_storage(PLAYER_BUCKET, f"{lid}_cutout.png", cb, "image/png")
        st["cutouts"] += bool(cutout_url)
    tb = download_image(thumb)
    if tb:
        photo_url = upload_to_storage(PLAYER_BUCKET, f"{lid}.jpg", tb, "image/jpeg")
        st["photos"] += bool(photo_url)
    if not photo_url and cutout_url:                    # ensure photo_url set if we have any image
        photo_url = cutout_url

    upd = {}
    if photo_url:
        upd["photo_url"] = photo_url
    if cutout_url:
        upd["cutout_url"] = cutout_url
    if upd:
        _retry(lambda: supabase.table("wc_players").update(upd).eq(
            "lens_wc_player_id", lid).execute(), "player")
        log.info(f"    photo={'Y' if photo_url else 'N'} cutout={'Y' if cutout_url else 'N'}")
    else:
        log.info("    matched but no images available")
    st["matched"] += 1


# ─── STATS ──────────────────────────────────────────────

def show_stats() -> None:
    teams = _paginated("wc_teams", "lens_wc_team_id,badge_url")
    players = _paginated("wc_players", "lens_wc_player_id,photo_url,cutout_url",
                         is_null=["deleted_at"])
    t_badge = sum(1 for t in teams if t.get("badge_url"))
    p_photo = sum(1 for p in players if p.get("photo_url"))
    p_cut = sum(1 for p in players if p.get("cutout_url"))
    log.info("=" * 60)
    log.info("WC TheSportsDB enrichment — current state")
    log.info(f"  teams with badge:   {t_badge}/{len(teams)}")
    log.info(f"  players with photo: {p_photo}/{len(players)}")
    log.info(f"  players with cutout:{p_cut}/{len(players)}")


# ─── MAIN ───────────────────────────────────────────────

def main() -> None:
    parser = argparse.ArgumentParser(description="WC 2026 TheSportsDB enrichment")
    parser.add_argument("--teams-only", action="store_true")
    parser.add_argument("--players-only", action="store_true")
    parser.add_argument("--stats", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--limit", type=int, default=None, help="cap items (smoke test)")
    args = parser.parse_args()

    if args.stats:
        show_stats()
        return
    if not args.players_only:
        enrich_teams(dry_run=args.dry_run, limit=args.limit)
    if not args.teams_only:
        enrich_players(dry_run=args.dry_run, limit=args.limit)


if __name__ == "__main__":
    main()
