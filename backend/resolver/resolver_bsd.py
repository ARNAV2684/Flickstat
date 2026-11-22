"""
Lens Data Platform — BSD league resolver (the Understat shots fallback)
=========================================================================
Bridges the raw_bsd_league_* tables onto canonical ids:

    resolve_teams()    -> team_external_ids(provider='bsd')
    resolve_matches()  -> match_external_ids(provider='bsd')
    resolve_players()  -> player_external_ids(provider='bsd')

Plan: docs/BSD_SHOTS_FALLBACK_PLAN.md, section 7. Never creates a canonical
team, match or player: Transfermarkt and WhoScored stay the masters, and
anything BSD cannot be linked to is logged and left alone. A shot by an
unlinked player still shows on the match map under BSD's name.

Usage (from backend/):
    python -m resolver.resolver_bsd --competition EPL [--dry-run]
"""

from __future__ import annotations

import argparse
import difflib
import unicodedata
from datetime import date

from rapidfuzz import fuzz

from config.settings import DEFAULT_SEASON_START_YEAR, competition
from db.client import supabase
from resolver.resolver_players import (
    find_match,
    insert_external_id,
    load_aliases,
    load_canonical_players,
)
from resolver.resolver_fpl import _read_all, _wrong_pairing
from utils.helpers import normalize_name
from utils.logger import get_logger

log = get_logger(__name__)

PROVIDER = "bsd"

# A BSD team name must score at least this against one of the season's
# teams, and beat the runner-up by TEAM_MARGIN. Both, so a weak best guess
# between two similar names is refused rather than picked.
TEAM_MIN_SCORE = 0.8
TEAM_MARGIN = 0.1

# The team pair identifies a fixture; the date only corroborates it. Beyond
# this many days apart it is not the same match. The date compared is
# WhoScored's when we have one: matches.match_date is stale for rescheduled
# fixtures by up to 35 days (see migration 0156).
MAX_DATE_GAP_DAYS = 3

# Shirt number + this name score, within one team's lineup for one match.
LINEUP_NAME_WITH_SHIRT = 60
# Name alone, within the same lineup, when the shirt numbers disagree.
LINEUP_NAME_ONLY = 90

_STOP_TOKENS = {"fc", "cf", "afc", "cd", "rcd", "ud", "sd", "ca", "sc", "rc",
                "club", "de", "the", "deportivo"}


# ─── PURE HELPERS (tested in tests/test_bsd_fallback.py) ───────────────

def normalise_team(name: str | None) -> str:
    """Lower-case, strip accents and club-form tokens ("FC", "CF", ...)."""
    if not name:
        return ""
    s = unicodedata.normalize("NFKD", name)
    s = "".join(ch for ch in s if not unicodedata.combining(ch)).lower()
    s = s.replace("&", " and ").replace(".", " ").replace("-", " ")
    return " ".join(t for t in s.split() if t not in _STOP_TOKENS)


def team_similarity(a: str | None, b: str | None) -> float:
    """1.0 when one normalised name contains the other as whole words
    ("Brighton" in "Brighton and Hove Albion"), else a sequence ratio."""
    na, nb = normalise_team(a), normalise_team(b)
    if not na or not nb:
        return 0.0
    if f" {na} " in f" {nb} " or f" {nb} " in f" {na} ":
        return 1.0
    return difflib.SequenceMatcher(None, na, nb).ratio()


# BSD names that share no usable word with any of ours. Normalised BSD name ->
# one of our names for the club.
TEAM_ALIASES = {
    "real racing": "Racing Santander",     # BSD "Real Racing Club"
}


def pick_team(bsd_name: str, season_teams: dict[str, set[str]]) -> tuple[str | None, float]:
    """Best season team for a BSD name: (lens_team_id, score), or (None, best)
    when no team clears TEAM_MIN_SCORE by TEAM_MARGIN.

    An exact normalised name wins outright when exactly one club has it.
    Containment alone cannot separate "FC Barcelona" from Espanyol, whose
    Transfermarkt name is "RCD Espanyol Barcelona": both score 1.0 and the
    margin rule refused Barcelona altogether.
    """
    bsd_name = TEAM_ALIASES.get(normalise_team(bsd_name), bsd_name)
    norm = normalise_team(bsd_name)
    exact = [lens for lens, names in season_teams.items()
             if norm and any(normalise_team(n) == norm for n in names)]
    if len(exact) == 1:
        return exact[0], 1.0
    scored = sorted(
        ((max(team_similarity(bsd_name, n) for n in names), lens)
         for lens, names in season_teams.items() if names),
        reverse=True,
    )
    if not scored:
        return None, 0.0
    best, lens = scored[0]
    runner = scored[1][0] if len(scored) > 1 else 0.0
    if best >= TEAM_MIN_SCORE and best - runner >= TEAM_MARGIN:
        return lens, best
    return None, best


def date_gap_days(a: str | None, b: str | None) -> int | None:
    if not a or not b:
        return None
    return abs((date.fromisoformat(str(a)[:10]) - date.fromisoformat(str(b)[:10])).days)


def name_score(a: str | None, b: str | None) -> int:
    return round(fuzz.token_set_ratio(normalize_name(a or ""), normalize_name(b or "")))


def match_in_lineup(bsd_player: dict, ws_lineup: list[dict]) -> dict | None:
    """The WhoScored lineup row for a BSD player, from the SAME team in the
    SAME match. Shirt number and a reasonable name, or a near-exact name.
    Exactly one candidate must qualify; two means guessing, so none."""
    shirt = (bsd_player.get("raw_payload") or {}).get("jersey_number")
    names = (bsd_player.get("name"), bsd_player.get("short_name"))
    hits = []
    for w in ws_lineup:
        score = max(name_score(n, w.get("player_name_ws")) for n in names)
        same_shirt = shirt is not None and w.get("shirt_number_ws") == shirt
        if (same_shirt and score >= LINEUP_NAME_WITH_SHIRT) or score >= LINEUP_NAME_ONLY:
            hits.append(w)
    return hits[0] if len(hits) == 1 else None


# ─── DATA ACCESS ─────────────────────────────────────────────────────

def _season_matches(competition_code: str, season: int) -> list[dict]:
    comp_name = competition(competition_code)["name"]
    return [m for m in _read_all("matches",
                                 "lens_match_id, match_date, home_team, away_team, competition, season")
            if m.get("competition") == comp_name and str(m.get("season")) == str(season)]


def _name_to_lens() -> dict[str, str]:
    out: dict[str, str] = {}
    for r in _read_all("team_external_ids", "provider, provider_name, lens_team_id"):
        if r.get("provider_name") and r.get("provider") != PROVIDER:
            out.setdefault(r["provider_name"].lower(), r["lens_team_id"])
    return out


def _bridges(table: str, provider: str, key: str) -> dict[str, str]:
    """external_id -> lens id for one provider."""
    return {r["external_id"]: r[key]
            for r in _read_all(table, f"external_id, {key}, provider")
            if r.get("provider") == provider}


def _bsd_events(competition_code: str, season: int) -> list[dict]:
    return (supabase.table("raw_bsd_league_matches")
            .select("bsd_event_id, home_team_id, away_team_id, home_team, away_team, event_date")
            .eq("competition_code", competition_code)
            .eq("season_start_year", season)
            .execute().data or [])


# ─── TEAMS ───────────────────────────────────────────────────────────

def resolve_teams(competition_code: str = "EPL", season: int | None = None,
                  dry_run: bool = False) -> dict:
    """BSD team ids onto the season's canonical teams, by name.

    Only the teams that play in this competition this season are candidates
    (20), with every name any provider uses for them. That is what makes name
    matching safe here: the choice is between twenty clubs, not every club.
    """
    season = season or DEFAULT_SEASON_START_YEAR
    name_lens = _name_to_lens()
    season_teams: dict[str, set[str]] = {}
    for m in _season_matches(competition_code, season):
        for side in ("home_team", "away_team"):
            lens = name_lens.get((m.get(side) or "").lower())
            if lens:
                season_teams.setdefault(lens, set()).add(m[side])
    for r in _read_all("team_external_ids", "provider_name, lens_team_id"):
        if r["lens_team_id"] in season_teams and r.get("provider_name"):
            season_teams[r["lens_team_id"]].add(r["provider_name"])
    for t in _read_all("teams", "lens_team_id, name"):
        if t["lens_team_id"] in season_teams:
            season_teams[t["lens_team_id"]].add(t["name"])

    existing = _bridges("team_external_ids", PROVIDER, "lens_team_id")
    bsd_teams: dict[str, str] = {}
    for e in _bsd_events(competition_code, season):
        for side in ("home", "away"):
            if e.get(f"{side}_team_id") is not None:
                bsd_teams[str(e[f"{side}_team_id"])] = e.get(f"{side}_team") or ""

    mapped, unmatched, claimed = [], [], {}
    for bsd_id, name in sorted(bsd_teams.items()):
        if bsd_id in existing:
            continue
        lens, score = pick_team(name, season_teams)
        if lens is None or lens in claimed:
            log.warning(f"  team unmatched: {name} ({bsd_id}), best score {score:.2f}"
                        + (f", already claimed by {claimed[lens]}" if lens in claimed else ""))
            unmatched.append(name)
            continue
        claimed[lens] = name
        mapped.append({"lens_team_id": lens, "provider": PROVIDER,
                       "external_id": bsd_id, "provider_name": name})
    if mapped and not dry_run:
        supabase.table("team_external_ids").upsert(
            mapped, on_conflict="provider,external_id").execute()
    log.info(f"  teams: {len(mapped)} mapped, {len(unmatched)} unmatched, "
             f"{len(existing)} already")
    return {"mapped": len(mapped), "unmatched": unmatched}


# ─── MATCHES ─────────────────────────────────────────────────────────

def resolve_matches(competition_code: str = "EPL", season: int | None = None,
                    dry_run: bool = False) -> dict:
    """BSD events onto canonical matches, on the team pair (as
    resolver_fpl.resolve_fixtures does), with the date as a check."""
    season = season or DEFAULT_SEASON_START_YEAR
    team_lens = _bridges("team_external_ids", PROVIDER, "lens_team_id")
    name_lens = _name_to_lens()

    # WhoScored's date per canonical match, where there is one.
    ws_of = {v: k for k, v in _bridges("match_external_ids", "whoscored", "lens_match_id").items()}
    ws_dates = {str(r["whoscored_match_id"]): r["match_date"]
                for r in _read_all("raw_whoscored_matches", "whoscored_match_id, match_date")}

    canonical: dict[tuple, dict] = {}
    for m in _season_matches(competition_code, season):
        h = name_lens.get((m.get("home_team") or "").lower())
        a = name_lens.get((m.get("away_team") or "").lower())
        if h and a:
            m["played_on"] = ws_dates.get(ws_of.get(m["lens_match_id"], ""), m.get("match_date"))
            canonical[(h, a)] = m

    existing = _bridges("match_external_ids", PROVIDER, "lens_match_id")
    taken = set(existing.values())
    rows, unmatched = [], []
    for e in _bsd_events(competition_code, season):
        eid = str(e["bsd_event_id"])
        if eid in existing:
            continue
        h = team_lens.get(str(e.get("home_team_id")))
        a = team_lens.get(str(e.get("away_team_id")))
        m = canonical.get((h, a)) if h and a else None
        if not m or m["lens_match_id"] in taken:
            unmatched.append(f"{e.get('home_team')} v {e.get('away_team')} ({eid})")
            continue
        gap = date_gap_days(e.get("event_date"), m.get("played_on"))
        if gap is not None and gap > MAX_DATE_GAP_DAYS:
            log.warning(f"  event {eid}: teams match {m['home_team']} v {m['away_team']} "
                        f"but dates are {gap} days apart -- refusing")
            unmatched.append(f"{e.get('home_team')} v {e.get('away_team')} ({eid})")
            continue
        taken.add(m["lens_match_id"])
        rows.append({"lens_match_id": m["lens_match_id"], "provider": PROVIDER,
                     "external_id": eid, "provider_home": e.get("home_team"),
                     "provider_away": e.get("away_team")})
    if rows and not dry_run:
        supabase.table("match_external_ids").upsert(
            rows, on_conflict="provider,external_id").execute()
    log.info(f"  matches: {len(rows)} mapped, {len(unmatched)} unmatched, "
             f"{len(existing)} already")
    for u in unmatched[:15]:
        log.info(f"      unmatched: {u}")
    return {"mapped": len(rows), "unmatched": unmatched}


# ─── PLAYERS ─────────────────────────────────────────────────────────

def resolve_players(competition_code: str = "EPL", season: int | None = None,
                    dry_run: bool = False) -> dict:
    """BSD players onto canonical players.

    First through the lineup of a match both providers cover: the BSD player
    and a WhoScored player on the SAME team in the SAME match, with the same
    shirt number and a similar name. WhoScored's id is already bridged, so
    that is a link between two lineups of twenty-odd players each, not a
    search of every player we know. A date of birth that contradicts the
    canonical one still refuses it.

    Only then, for a player no shared lineup places, the general name + date
    of birth matcher, and only its methods that use the date of birth.
    """
    season = season or DEFAULT_SEASON_START_YEAR
    existing = _bridges("player_external_ids", PROVIDER, "lens_player_id")
    players = [p for p in _read_all("raw_bsd_league_players",
                                    "bsd_api_id, bsd_team_id, name, short_name, "
                                    "date_of_birth, raw_payload")
               if str(p["bsd_api_id"]) not in existing]
    if not players:
        log.info("  players: nothing new to link")
        return {"mapped": 0, "unmatched": []}

    # WhoScored lineups for every match bridged to a BSD event, by BSD team id.
    bsd_match = _bridges("match_external_ids", PROVIDER, "lens_match_id")
    ws_match_of = {v: k for k, v in _bridges("match_external_ids", "whoscored", "lens_match_id").items()}
    team_lens = _bridges("team_external_ids", PROVIDER, "lens_team_id")
    ws_team_lens = {r["provider_name"]: r["lens_team_id"]
                    for r in _read_all("team_external_ids", "provider, provider_name, lens_team_id")
                    if r.get("provider") == "whoscored" and r.get("provider_name")}
    ws_player_lens = _bridges("player_external_ids", "whoscored", "lens_player_id")

    events = {str(e["bsd_event_id"]): e for e in _bsd_events(competition_code, season)}
    # lens team -> WhoScored match id -> that team's lineup in that match
    lineups: dict[str, dict[str, list[dict]]] = {}
    ws_ids = [ws_match_of[lm] for eid, lm in bsd_match.items()
              if eid in events and lm in ws_match_of]
    for i in range(0, len(ws_ids), 100):
        rows = (supabase.table("raw_whoscored_lineups")
                .select("match_id_ws, team_name_ws, player_id_ws, player_name_ws, shirt_number_ws")
                .in_("match_id_ws", ws_ids[i:i + 100]).execute().data or [])
        for r in rows:
            lens_team = ws_team_lens.get(r["team_name_ws"])
            if lens_team:
                lineups.setdefault(lens_team, {}).setdefault(r["match_id_ws"], []).append(r)

    canonical = load_canonical_players()
    canon_by_id = {p["lens_player_id"]: p for p in canonical}
    aliases = load_aliases()
    claimed = set(existing.values())
    to_insert, unmatched, methods = [], [], {}

    for p in players:
        lens_team = team_lens.get(str(p.get("bsd_team_id")))
        lens_id, method = None, None
        # His row in each of his team's lineups, one per match. Two different
        # WhoScored ids across matches would be two people, so that refuses.
        hits = {}
        for lineup in lineups.get(lens_team, {}).values():
            hit = match_in_lineup(p, lineup)
            if hit:
                hits[hit["player_id_ws"]] = hit
        if len(hits) == 1:
            ws_id = next(iter(hits))
            lens_id = ws_player_lens.get(ws_id)
            method = "shared_lineup" if lens_id else None
        if not lens_id and p.get("date_of_birth"):
            lens_id, method = find_match(p.get("name"), p.get("date_of_birth"), lens_team,
                                         canonical, aliases, provider=PROVIDER)
            if method and "dob" not in method:
                lens_id, method = None, None

        if lens_id:
            # BSD's dates of birth are unreliable: on 19 Nov 2026, 11 LaLiga
            # players linked through a shared lineup had a BSD date that
            # Transfermarkt and WhoScored both contradict (day and month
            # swapped, a year out, 1 January placeholders). A shared-lineup
            # link (same match, same team, shirt and name) is stronger
            # evidence than that date, so the date is checked only for the
            # name + date matcher, where it is the evidence.
            bad, why = (False, None) if method == "shared_lineup" else _wrong_pairing(
                p.get("name"), p.get("date_of_birth"), canon_by_id.get(lens_id))
            if bad:
                log.info(f"  dob conflict, refusing: {p.get('name')} -> "
                         f"{canon_by_id[lens_id]['name']} [{why}]")
                lens_id = None
            elif lens_id in claimed:
                log.warning(f"  {p.get('name')} wants {canon_by_id.get(lens_id, {}).get('name')},"
                            " already linked to another BSD id -- skipping")
                lens_id = None
        if not lens_id:
            unmatched.append(f"{p.get('name')} ({p['bsd_api_id']})")
            continue
        claimed.add(lens_id)
        methods[method] = methods.get(method, 0) + 1
        to_insert.append((lens_id, p))

    if not dry_run:
        for lens_id, p in to_insert:
            insert_external_id(lens_id, PROVIDER, p["bsd_api_id"], p.get("name"), None)
    log.info(f"  players: {len(to_insert)} mapped, {len(unmatched)} unmatched, "
             f"{len(existing)} already  {methods}")
    for u in unmatched[:20]:
        log.info(f"      unmatched: {u}")
    return {"mapped": len(to_insert), "unmatched": unmatched, "methods": methods}


def run(competition_code: str = "EPL", season: int | None = None,
        dry_run: bool = False) -> dict:
    return {
        "teams": resolve_teams(competition_code, season, dry_run),
        "matches": resolve_matches(competition_code, season, dry_run),
        "players": resolve_players(competition_code, season, dry_run),
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Bridge BSD league data onto canonical ids")
    ap.add_argument("--competition", default="EPL")
    ap.add_argument("--season", type=int, default=DEFAULT_SEASON_START_YEAR)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    run(args.competition, args.season, args.dry_run)


if __name__ == "__main__":
    main()
