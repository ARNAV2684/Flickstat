"""
Lens Data Platform — FPL Identity Resolver
============================================
Bridges raw_fpl_* onto the canonical layer:

    player_external_ids(provider='fpl', external_id=<FPL code>)
    team_external_ids  (provider='fpl', external_id=<FPL team code>)
    match_external_ids (provider='fpl', external_id=<FPL fixture id>)

FPL never CREATES canonical players. Transfermarkt is master, exactly as for
WhoScored and Understat — FPL only maps onto players who already exist. An FPL
player we cannot match is reported, not invented, because inventing one would
produce a canonical player with no Transfermarkt identity that every other
provider would then fail to match against.


NO NEW MATCHING LOGIC
---------------------
find_match(name, dob, team, ...) in resolver_players.py already takes exactly
what FPL provides, and its pipeline (exact name+dob → alias → exact name →
token subset → fuzzy+dob → fuzzy+team) is the one that has been tuned against
three other providers. Writing a second matcher here would mean two
implementations drifting apart, and the recent Isco/Rodri mis-resolution came
from loosening exactly this kind of rule.


EXTERNAL ID IS THE FPL `code`
-----------------------------
Not `id`. See migration 0106 — `id` is reassigned every season, so a mapping
keyed on it silently re-points at a different player at the rollover.


THE DOB AUDIT IS THE BACKSTOP
-----------------------------
Every mapping is checked afterwards: the FPL birth_date should equal the
canonical date_of_birth. On the World Cup scraper, prevention alone still let
four wrong matches through and this audit is what caught them.

But NOT every disagreement is a wrong match. Providers genuinely differ by a
day or two on the same person -- the WC work keeps a standing list of exactly
these. So a disagreement is only treated as a wrong match when the dates are
far apart OR the names do not corroborate. A near-identical name one day out
is the same footballer and is kept, with a line in the log.

Getting this backwards is not harmless: the first run of this resolver dropped
a correct El Hadji Malick Diouf mapping over a single day.

Usage:
    python -m resolver.resolver_fpl              # resolve players + teams
    python -m resolver.resolver_fpl --dry-run    # report, write nothing
    python -m resolver.resolver_fpl --audit-only # just re-run the DOB audit
"""

import argparse
from datetime import date

from rapidfuzz import fuzz

from config.settings import DEFAULT_SEASON_START_YEAR, competition
from db.client import supabase
from utils.logger import get_logger
from utils.helpers import normalize_name
from resolver.resolver_players import (
    find_match,
    insert_external_id,
    load_aliases,
    load_canonical_players,
)

log = get_logger(__name__)

PROVIDER = "fpl"

# A disagreement within this many days, on a name this similar, is the same
# footballer with two providers disagreeing about his birthday -- not a wrong
# match. Both thresholds must be met; see dob_audit().
DOB_TOLERANCE_DAYS = 5
DOB_NAME_CORROBORATION = 85


def _read_all(table: str, columns: str) -> list[dict]:
    out, start = [], 0
    while True:
        rows = (supabase.table(table).select(columns)
                .range(start, start + 999).execute().data)
        out += rows
        if len(rows) < 1000:
            return out
        start += 1000


def _existing_mappings() -> dict[str, str]:
    """external_id -> lens_player_id for provider='fpl'."""
    rows = (supabase.table("player_external_ids")
            .select("external_id, lens_player_id")
            .eq("provider", PROVIDER).range(0, 9999).execute().data)
    return {r["external_id"]: r["lens_player_id"] for r in rows}


def _wrong_pairing(fpl_name: str | None, fpl_dob: str | None,
                   canonical: dict | None) -> tuple[bool, dict]:
    """Is this FPL row mapped onto a DIFFERENT person?

    Returns (is_wrong, detail). Not wrong when either side has no date of
    birth (nothing to contradict), when the dates agree, or when they differ
    slightly on a corroborating name -- providers genuinely disagree by a day
    about the same footballer.
    """
    detail = {"delta_days": None, "name_score": None}
    if not fpl_dob or not canonical or not canonical.get("date_of_birth"):
        return False, detail
    c_dob = canonical["date_of_birth"]
    if fpl_dob == c_dob:
        return False, detail

    delta = abs((date.fromisoformat(fpl_dob) - date.fromisoformat(c_dob)).days)
    score = round(fuzz.token_set_ratio(
        normalize_name(fpl_name or ""), canonical.get("normalized_name") or ""))
    detail = {"delta_days": delta, "name_score": score}
    tolerated = delta <= DOB_TOLERANCE_DAYS and score >= DOB_NAME_CORROBORATION
    return (not tolerated), detail


def _dob_surname_prefix_match(name: str, dob: str | None,
                              canonical: list[dict]) -> tuple:
    """Recover diminutives: FPL "Benjamin White" vs canonical "Ben White".

    FPL sends the legal first name where our canonical layer often has the
    known one, so an exact-name pass misses established players. The date of
    birth is identical in both, which makes them recoverable.

    Requires ALL THREE of: an exact date of birth, an exact surname, and one
    first name being a prefix of the other. The first two alone are NOT enough
    -- Jurrien and Quinten Timber are twins who share both a birthday and a
    surname, so a dob+surname rule would happily map one brother onto the
    other. Neither "quinten" nor "jurrien" is a prefix of the other, so the
    third condition refuses them.

    Fires only when exactly one canonical player qualifies.
    """
    if not dob:
        return None, None
    toks = normalize_name(name).split()
    if len(toks) < 2:
        return None, None
    first, last = toks[0], toks[-1]
    if len(first) < 3:
        return None, None

    hits = []
    for p in canonical:
        if p.get("date_of_birth") != dob:
            continue
        ctoks = (p.get("normalized_name") or "").split()
        if len(ctoks) < 2 or ctoks[-1] != last:
            continue
        cfirst = ctoks[0]
        if len(cfirst) >= 3 and (first.startswith(cfirst) or cfirst.startswith(first)):
            hits.append(p)

    if len(hits) == 1:
        return hits[0]["lens_player_id"], "dob+surname+firstname_prefix"
    return None, None


# ─── teams ──────────────────────────────────────────────────────────────────

def resolve_teams(dry_run: bool = False) -> dict:
    """Map FPL's 20 clubs onto canonical teams by normalized name.

    Twenty rows, so this is name matching without ceremony. FPL's `name` is the
    plain club name ("Arsenal", "Man City"), which does not always match our
    canonical form, so short_name and a few known variants are tried too.
    """
    fpl_teams = _read_all("raw_fpl_teams", "fpl_team_code, fpl_team_id, name, short_name")
    canonical = _read_all("teams", "lens_team_id, name, normalized_name")
    existing = {
        r["external_id"]
        for r in supabase.table("team_external_ids").select("external_id")
        .eq("provider", PROVIDER).execute().data
    }

    by_norm = {t["normalized_name"]: t for t in canonical}
    # FPL uses short forms our canonical layer spells out.
    ALIASES = {
        "man city": "manchester city",
        "man utd": "manchester united",
        "spurs": "tottenham hotspur",
        "nott'm forest": "nottingham forest",
        "forest": "nottingham forest",
    }

    mapped = unmatched = skipped = 0
    for t in fpl_teams:
        code = str(t["fpl_team_code"])
        if code in existing:
            skipped += 1
            continue

        name = t.get("name") or ""
        cands = [normalize_name(name), ALIASES.get(name.lower(), "")]
        hit = next((by_norm[c] for c in cands if c and c in by_norm), None)
        # Last resort: unique containment ("Brighton" in "Brighton & Hove Albion")
        if hit is None:
            n = normalize_name(name)
            near = [v for k, v in by_norm.items() if n and (n in k or k in n)]
            hit = near[0] if len(near) == 1 else None

        if hit is None:
            log.warning(f"  team unmatched: {name} ({t.get('short_name')})")
            unmatched += 1
            continue

        if not dry_run:
            supabase.table("team_external_ids").insert({
                "lens_team_id": hit["lens_team_id"],
                "provider": PROVIDER,
                "external_id": code,
                "provider_name": name,
            }).execute()
        mapped += 1

    log.info(f"  teams: {mapped} mapped, {skipped} already, {unmatched} unmatched")
    return {"mapped": mapped, "skipped": skipped, "unmatched": unmatched}


# ─── players ────────────────────────────────────────────────────────────────

def resolve_players(dry_run: bool = False) -> dict:
    elements = _read_all(
        "raw_fpl_elements",
        "fpl_code, first_name, second_name, web_name, known_name, "
        "birth_date, fpl_team_code, status",
    )
    team_names = {
        t["fpl_team_code"]: t["name"]
        for t in _read_all("raw_fpl_teams", "fpl_team_code, name")
    }
    canonical = load_canonical_players()
    aliases = load_aliases()
    existing = _existing_mappings()
    canon_by_id = {p["lens_player_id"]: p for p in canonical}

    log.info(f"  {len(elements)} FPL players vs {len(canonical)} canonical "
             f"({len(existing)} already mapped)")

    mapped = skipped = 0
    methods: dict[str, int] = {}
    unmatched: list[dict] = []
    to_insert: list[tuple] = []
    claimed: dict[str, str] = {}   # lens_player_id -> fpl_code, within this run

    for e in elements:
        code = str(e["fpl_code"])
        if code in existing:
            skipped += 1
            continue

        full = f"{e.get('first_name') or ''} {e.get('second_name') or ''}".strip()
        team = team_names.get(e.get("fpl_team_code"))
        lens_id, method = find_match(
            full, e.get("birth_date"), team, canonical, aliases, provider=PROVIDER
        )

        # Fall back to the display name for mononyms and nicknames, where
        # first+second is a legal name nobody uses ("Gabriel dos Santos
        # Magalhaes" vs "Gabriel").
        if not lens_id:
            for alt in (e.get("known_name"), e.get("web_name")):
                if alt:
                    lens_id, method = find_match(
                        alt, e.get("birth_date"), team, canonical, aliases,
                        provider=PROVIDER,
                    )
                    if lens_id:
                        method = f"{method}|via_display_name"
                        break

        # Last resort before giving up: diminutive recovery, anchored on dob.
        if not lens_id:
            lens_id, method = _dob_surname_prefix_match(
                full, e.get("birth_date"), canonical
            )

        if not lens_id:
            unmatched.append({"code": code, "name": full or e.get("web_name"),
                              "dob": e.get("birth_date"), "team": team,
                              "status": e.get("status")})
            continue

        # Reject a dob conflict HERE, not in the audit. find_match's exact-name
        # and alias steps do not check the date of birth, which is how FPL's
        # display name "Andre" landed on a different Andre four years older.
        # Leaving it to the audit meant mapping him and dropping him again on
        # every single run, forever, with a scary warning each time.
        bad, why = _wrong_pairing(full, e.get("birth_date"), canon_by_id.get(lens_id))
        if bad:
            log.info(f"  dob conflict, refusing: {full} ({e.get('birth_date')}) "
                     f"-> {canon_by_id[lens_id]['name']} "
                     f"[{why['delta_days']}d, name {why['name_score']}%]")
            unmatched.append({"code": code, "name": full, "dob": e.get("birth_date"),
                              "team": team, "status": e.get("status"),
                              "reason": "dob_conflict"})
            continue

        # One canonical player cannot be two FPL entries. FPL genuinely ships
        # duplicate surnames (two "Palmer"s), so without this a weak name-only
        # match can steal a player already claimed by a stronger one.
        if lens_id in claimed:
            log.warning(f"  double-claim: {full} ({code}) wants a player already "
                        f"taken by {claimed[lens_id]} — skipping")
            unmatched.append({"code": code, "name": full, "dob": e.get("birth_date"),
                              "team": team, "status": e.get("status"),
                              "reason": "double_claim"})
            continue
        claimed[lens_id] = code

        methods[method] = methods.get(method, 0) + 1
        to_insert.append((lens_id, code, full, team))
        mapped += 1

    if not dry_run:
        for lens_id, code, full, team in to_insert:
            insert_external_id(lens_id, PROVIDER, code, full, team)

    log.info(f"  players: {mapped} mapped, {skipped} already, "
             f"{len(unmatched)} unmatched")
    for m, n in sorted(methods.items(), key=lambda kv: -kv[1]):
        log.info(f"      {n:4}  {m}")

    # Unmatched is expected to be non-empty and is not automatically a problem:
    # 'u' players have left the league and youth callups may predate our
    # Transfermarkt scrape. Split them so a real gap stands out from a normal one.
    gone = [u for u in unmatched if u.get("status") == "u"]
    active = [u for u in unmatched if u.get("status") != "u"]
    log.info(f"      unmatched: {len(active)} active, {len(gone)} left the league")
    if active:
        log.info("      NOTE: active unmatched are usually Transfermarkt lag, not a")
        log.info("            resolver fault -- FPL lists a transfer the day it happens,")
        log.info("            and canonical players only exist once the TM scraper has")
        log.info("            seen them. Re-run the TM scraper, then this, before")
        log.info("            treating any of these as a matching bug.")
    for u in active[:20]:
        log.info(f"        {u['name']} ({u['dob']}, {u['team']})")

    return {"mapped": mapped, "skipped": skipped,
            "unmatched_active": len(active), "unmatched_gone": len(gone),
            "methods": methods}


# ─── fixtures ───────────────────────────────────────────────────────────────

def resolve_fixtures(dry_run: bool = False,
                     competition_code: str = "EPL",
                     season_start_year: int | None = None) -> dict:
    """Bridge FPL fixtures onto canonical matches.

    This is the join that makes FPL worth having on Flickstat rather than
    being a parallel silo: without it, a player's gameweek points cannot be
    put next to his shot map, because nothing links FPL fixture 8 to the
    match our own event data describes.

    MATCHED ON TEAMS, NOT NAMES, AND NOT PRIMARILY ON DATE.

    Three naming conventions are in play and no two agree -- matches.home_team
    holds provider text ("Bournemouth", "Spurs" style), teams.name holds the
    canonical form ("AFC Bournemouth", "Tottenham Hotspur"), and FPL has its
    own ("Bournemouth", "Spurs"). Joining on any of them directly matches
    about 60 of 380. Resolving BOTH sides to lens_team_id first matches all
    380.

    (home_team, away_team) is unique within a season -- a double round-robin
    plays each ordered pair exactly once -- so the pair alone identifies the
    fixture. Date is therefore a CHECK, not part of the key: 376 of 380 agree
    exactly and the rest are within a day, which is a late kickoff crossing
    midnight UTC rather than a different match. Keying on date would have
    dropped those four.
    """
    season = season_start_year or DEFAULT_SEASON_START_YEAR
    comp_name = competition(competition_code)["name"]

    fpl_team_lens = {
        r["external_id"]: r["lens_team_id"]
        for r in supabase.table("team_external_ids")
        .select("external_id, lens_team_id").eq("provider", PROVIDER).execute().data
    }
    # Provider text on `matches` -> lens_team_id, via every provider's own name.
    name_lens: dict[str, str] = {}
    for r in _read_all("team_external_ids", "provider_name, lens_team_id"):
        if r.get("provider_name"):
            name_lens.setdefault(r["provider_name"].lower(), r["lens_team_id"])

    canonical: dict[tuple, dict] = {}
    for m in _read_all("matches", "lens_match_id, match_date, home_team, away_team, competition, season"):
        if m.get("competition") != comp_name or str(m.get("season")) != str(season):
            continue
        h = name_lens.get((m.get("home_team") or "").lower())
        a = name_lens.get((m.get("away_team") or "").lower())
        if h and a:
            canonical[(h, a)] = m

    existing = {
        r["external_id"]
        for r in supabase.table("match_external_ids").select("external_id")
        .eq("provider", PROVIDER).range(0, 9999).execute().data
    }

    fixtures = _read_all(
        "raw_fpl_fixtures",
        "fixture_id, event_id, team_h_code, team_a_code, kickoff_time",
    )

    rows, skipped, unmatched, date_warn = [], 0, [], 0
    for f in fixtures:
        fid = str(f["fixture_id"])
        if fid in existing:
            skipped += 1
            continue
        h = fpl_team_lens.get(str(f["team_h_code"]))
        a = fpl_team_lens.get(str(f["team_a_code"]))
        m = canonical.get((h, a)) if h and a else None
        if not m:
            unmatched.append(fid)
            continue

        # Date is corroboration, not identity. A gap beyond a couple of days
        # means the pair matched something that is not this fixture.
        if f.get("kickoff_time") and m.get("match_date"):
            gap = abs((date.fromisoformat(f["kickoff_time"][:10])
                       - date.fromisoformat(m["match_date"])).days)
            if gap > 3:
                log.warning(f"  fixture {fid}: matched on teams but dates are "
                            f"{gap} days apart -- refusing")
                unmatched.append(fid)
                continue
            if gap:
                date_warn += 1

        rows.append({
            "lens_match_id": m["lens_match_id"],
            "provider": PROVIDER,
            "external_id": fid,
            "provider_home": str(f["team_h_code"]),
            "provider_away": str(f["team_a_code"]),
        })

    if not dry_run and rows:
        for i in range(0, len(rows), 500):
            supabase.table("match_external_ids").upsert(
                rows[i:i + 500], on_conflict="provider,external_id"
            ).execute()

    log.info(f"  fixtures: {len(rows)} mapped, {skipped} already, "
             f"{len(unmatched)} unmatched ({date_warn} with a 1-day kickoff offset)")
    if unmatched:
        log.warning(f"  unmatched fixture ids: {unmatched[:15]}")
    return {"mapped": len(rows), "skipped": skipped, "unmatched": len(unmatched)}


# ─── audit ──────────────────────────────────────────────────────────────────

def dob_audit(drop: bool = False) -> dict:
    """Check every FPL mapping against the canonical date of birth.

    Splits disagreements into two kinds:

      wrong    dates far apart, or names that do not corroborate -> a mapping
               onto a different person. Dropped when `drop`, because a wrong
               mapping is worse than none: everything downstream trusts it.
      tolerated  near-identical name within a few days -> the same footballer,
               with two providers disagreeing about his birthday. Kept.
    """
    mappings = (supabase.table("player_external_ids")
                .select("external_id, lens_player_id, provider_player_name")
                .eq("provider", PROVIDER).range(0, 9999).execute().data)
    if not mappings:
        return {"wrong": [], "tolerated": []}

    fpl_dob = {str(r["fpl_code"]): r["birth_date"]
               for r in _read_all("raw_fpl_elements", "fpl_code, birth_date")}
    canon = {r["lens_player_id"]: r for r in load_canonical_players()}

    wrong, tolerated = [], []
    for m in mappings:
        f_dob = fpl_dob.get(m["external_id"])
        c = canon.get(m["lens_player_id"])
        if not f_dob or not c or not c.get("date_of_birth"):
            continue  # no anchor on one side; nothing to contradict
        if f_dob == c["date_of_birth"]:
            continue

        bad, why = _wrong_pairing(m.get("provider_player_name"), f_dob, c)
        row = {
            "external_id": m["external_id"],
            "fpl_name": m.get("provider_player_name"),
            "fpl_dob": f_dob,
            "canonical_name": c["name"],
            "canonical_dob": c["date_of_birth"],
            **why,
        }
        (wrong if bad else tolerated).append(row)

    for t in tolerated:
        log.info(f"  DOB differs by {t['delta_days']}d but name matches "
                 f"({t['name_score']}%) — keeping: {t['fpl_name']}")
    if wrong:
        log.warning(f"  DOB AUDIT: {len(wrong)} wrong mapping(s)")
        for b in wrong:
            log.warning(f"    {b['fpl_name']} ({b['fpl_dob']}) -> "
                        f"{b['canonical_name']} ({b['canonical_dob']}) "
                        f"[{b['delta_days']}d apart, name {b['name_score']}%]")
        if drop:
            for b in wrong:
                (supabase.table("player_external_ids").delete()
                 .eq("provider", PROVIDER).eq("external_id", b["external_id"])
                 .execute())
            log.warning(f"  dropped {len(wrong)} wrong mapping(s)")
    else:
        log.info("  DOB AUDIT: no wrong mappings")
    return {"wrong": wrong, "tolerated": tolerated}


def run(dry_run: bool = False, audit_only: bool = False) -> dict:
    log.info("FPL resolver starting")
    if audit_only:
        return {"audit": dob_audit(drop=False)}

    teams = resolve_teams(dry_run=dry_run)
    fixtures = resolve_fixtures(dry_run=dry_run)
    players = resolve_players(dry_run=dry_run)
    audit = {"wrong": [], "tolerated": []} if dry_run else dob_audit(drop=True)

    log.info("FPL resolver complete")
    return {"teams": teams, "fixtures": fixtures, "players": players,
            "audit_wrong": len(audit["wrong"]),
            "audit_tolerated": len(audit["tolerated"])}


def main() -> None:
    ap = argparse.ArgumentParser(description="Resolve FPL ids onto canonical players")
    ap.add_argument("--dry-run", action="store_true", help="Report, write nothing")
    ap.add_argument("--audit-only", action="store_true", help="Only re-run the DOB audit")
    args = ap.parse_args()
    run(dry_run=args.dry_run, audit_only=args.audit_only)


if __name__ == "__main__":
    main()
