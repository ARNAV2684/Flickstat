"""
World Cup 2026 — BSD match-id sync
===================================
Maps BSD WC fixtures to canonical wc_matches by setting `bsd_event_id` (and the
wc_match_external_ids(provider='bsd') bridge). This is what lets the live relay
AUTO-DISCOVER every match (it intersects BSD's live list with wc_matches that
have a bsd_event_id) — without it, only manually-wired matches are found.

Scope: GROUP STAGE only. Knockout matches (73–104) carry slot labels until the
bracket resolves, so they have no team ids to match on yet — deferred until
groups finish (re-run then).

Matching is by UNORDERED team pair (each group pairing plays exactly once, so a
pair is unique within the group stage — robust to home/away orientation
differences between BSD and our fixtures).

Run from backend/:  python -m wc.scripts.sync_bsd_matches [--dry-run]
Idempotent / re-runnable.
"""

import argparse

import requests
from rapidfuzz import fuzz

from config.settings import BSD_API_TOKEN, BSD_BASE_URL
from db.client import supabase
from utils.helpers import normalize_name
from utils.logger import get_logger

log = get_logger("wc.sync_bsd_matches")

WC_LEAGUE_ID = 27
WC_SEASON_ID = 188
TEAM_NAME_MIN = 88   # rapidfuzz floor for a BSD-name → canonical fallback match

# BSD display name → our wc_teams.country_name, for spellings fuzzy can't bridge.
TEAM_ALIASES = {
    "Cabo Verde": "Cape Verde",
    "Côte d'Ivoire": "Ivory Coast",
}
# normalized both sides so the lookup always lines up with by_norm.
_ALIAS_NORM = {normalize_name(k): normalize_name(v) for k, v in TEAM_ALIASES.items()}


def fetch_bsd_wc_events() -> list[dict]:
    """All league-27 / season-188 events with a group_name (group stage)."""
    headers = {"Authorization": f"Token {BSD_API_TOKEN}"}
    out: list[dict] = []
    offset, limit = 0, 200
    while True:
        r = requests.get(
            f"{BSD_BASE_URL}/events/",
            headers=headers,
            params={"league_id": WC_LEAGUE_ID, "limit": limit, "offset": offset},
            timeout=20,
        )
        r.raise_for_status()
        data = r.json()
        rows = data.get("results") or []
        if not rows:
            break
        out.extend(rows)
        if len(rows) < limit or not data.get("next"):
            break
        offset += limit
    # Finals group stage only.
    group = [
        e for e in out
        if e.get("season_id") == WC_SEASON_ID
        and e.get("group_name")
        and e.get("home_team_id") and e.get("away_team_id")
    ]
    log.info(f"BSD league {WC_LEAGUE_ID}: {len(out)} events, "
             f"{len(group)} group-stage finals fixtures")
    return group


def build_team_map(events: list[dict]) -> dict[int, str]:
    """BSD team_id → lens_wc_team_id, by normalized country name + fuzzy fallback."""
    teams = supabase.table("wc_teams").select(
        "lens_wc_team_id,country_name,normalized_name").execute().data or []
    by_norm = {t["normalized_name"]: t["lens_wc_team_id"] for t in teams}

    # collect unique BSD teams from the fixtures
    bsd_teams: dict[int, str] = {}
    for e in events:
        for tid, name in ((e["home_team_id"], e["home_team"]),
                          (e["away_team_id"], e["away_team"])):
            if tid is not None and name:
                bsd_teams.setdefault(tid, name)

    out: dict[int, str] = {}
    unmatched: list[tuple[int, str]] = []
    for tid, name in bsd_teams.items():
        n = normalize_name(name)
        n = _ALIAS_NORM.get(n, n)
        lens = by_norm.get(n)
        if lens is None:
            best, score = None, 0
            for norm, lid in by_norm.items():
                s = max(fuzz.token_sort_ratio(n, norm), fuzz.partial_ratio(n, norm))
                if s > score:
                    best, score = lid, s
            if score >= TEAM_NAME_MIN:
                lens = best
        if lens:
            out[tid] = lens
        else:
            unmatched.append((tid, name))

    log.info(f"BSD teams matched: {len(out)}/{len(bsd_teams)}")
    for tid, name in unmatched:
        log.warning(f"  UNMATCHED BSD team {tid}: {name!r} (add an alias)")
    return out


def run(dry_run: bool = False) -> None:
    events = fetch_bsd_wc_events()
    if not events:
        log.warning("No BSD WC group fixtures found — nothing to map.")
        return
    team_map = build_team_map(events)

    # canonical group matches keyed by unordered lens-team pair
    matches = supabase.table("wc_matches").select(
        "match_no,lens_wc_match_id,home_team_id,away_team_id,bsd_event_id"
    ).eq("stage", "Group stage").execute().data or []
    by_pair: dict[frozenset, dict] = {}
    for m in matches:
        if m["home_team_id"] and m["away_team_id"]:
            by_pair[frozenset((m["home_team_id"], m["away_team_id"]))] = m

    mapped = skipped = already = unresolved = 0
    for e in events:
        hl = team_map.get(e["home_team_id"])
        al = team_map.get(e["away_team_id"])
        if not hl or not al:
            unresolved += 1
            continue
        m = by_pair.get(frozenset((hl, al)))
        if not m:
            log.warning(f"  no wc_matches group row for BSD {e['id']} "
                        f"({e['home_team']} v {e['away_team']})")
            skipped += 1
            continue
        if m.get("bsd_event_id") == e["id"]:
            already += 1
            continue
        if dry_run:
            log.info(f"  [dry] match_no {m['match_no']:>2} <- BSD {e['id']} "
                     f"({e['home_team']} v {e['away_team']})")
            mapped += 1
            continue
        supabase.table("wc_matches").update({"bsd_event_id": e["id"]}).eq(
            "match_no", m["match_no"]).execute()
        supabase.table("wc_match_external_ids").upsert({
            "lens_wc_match_id": m["lens_wc_match_id"],
            "provider": "bsd",
            "external_id": str(e["id"]),
            "provider_home": e["home_team"],
            "provider_away": e["away_team"],
        }, on_conflict="provider,external_id").execute()
        mapped += 1

    log.info("=" * 56)
    log.info(f"  mapped {mapped} | already {already} | "
             f"no-canonical-row {skipped} | team-unresolved {unresolved}")
    log.info(f"  (knockouts deferred — re-run after groups resolve)")
    log.info("=" * 56)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Bulk-map BSD WC fixtures → wc_matches")
    ap.add_argument("--dry-run", action="store_true", help="Preview, no writes")
    args = ap.parse_args()
    run(dry_run=args.dry_run)
