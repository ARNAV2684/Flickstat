"""
World Cup 2026 — BSD match-id sync
===================================
Maps BSD WC fixtures to canonical wc_matches by setting `bsd_event_id` (and the
wc_match_external_ids(provider='bsd') bridge). This is what lets the live relay
AUTO-DISCOVER every match (it intersects BSD's live list with wc_matches that
have a bsd_event_id) — without it, only manually-wired matches are found.

Scope: GROUP STAGE + KNOCKOUT. Knockout `wc_matches` rows get their team ids
from `wc.resolver.knockout` (run just before this in pipeline Step 1); BSD fills
the real teams into its knockout events once decided, so the same team-pair
matcher bridges them. Still-TBD bracket slots in BSD ("W101"/"L102") carry
placeholder names that don't resolve to a canonical team, so they're skipped.

For knockouts we ALSO write `kickoff_utc` from BSD's `event_date` (the seed left
knockout kickoffs at a date-level 00:00 placeholder). Group kickoffs are left
untouched (already correct + already bridged).

Matching is by UNORDERED team pair within the same stage bucket (group events →
group rows, knockout events → knockout rows), so a pairing that recurs across
stages can't cross-map. Robust to home/away orientation differences.

Run from backend/:  python -m wc.scripts.sync_bsd_matches [--dry-run]
Idempotent / re-runnable.
"""

import argparse
import re
from datetime import datetime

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

# BSD's undecided-bracket placeholders: "W73" (winner of event 73), "L101" (loser).
_PLACEHOLDER_RE = re.compile(r"^[WL]\d+$", re.I)


def fetch_bsd_wc_events() -> list[dict]:
    """All league-27 / season-188 events with both team ids (group + knockout).

    Knockout events only carry REAL team names once the tie is decided; still-TBD
    bracket slots ("W101"/"L102") have placeholder names that won't resolve to a
    canonical team and are dropped downstream by the team-pair matcher.
    """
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
    fixtures = [
        e for e in out
        if e.get("season_id") == WC_SEASON_ID
        and e.get("home_team_id") and e.get("away_team_id")
    ]
    n_group = sum(1 for e in fixtures if e.get("group_name"))
    log.info(f"BSD league {WC_LEAGUE_ID}: {len(out)} events, {len(fixtures)} finals "
             f"fixtures ({n_group} group, {len(fixtures) - n_group} knockout incl. TBD)")
    return fixtures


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
        # Undecided bracket slots ("W101", "L102") are BSD placeholders, not real
        # teams — skip quietly so they don't spam "UNMATCHED" every cycle.
        if _PLACEHOLDER_RE.match(name.strip()):
            continue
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


def _same_instant(a: str | None, b: str | None) -> bool:
    """True if two ISO timestamps are the same instant (avoids needless rewrites
    from format/offset differences)."""
    if not a or not b:
        return a == b
    try:
        return datetime.fromisoformat(a) == datetime.fromisoformat(b)
    except ValueError:
        return a == b


def run(dry_run: bool = False) -> None:
    events = fetch_bsd_wc_events()
    if not events:
        log.warning("No BSD WC fixtures found — nothing to map.")
        return
    team_map = build_team_map(events)

    matches = supabase.table("wc_matches").select(
        "match_no,lens_wc_match_id,stage,home_team_id,away_team_id,bsd_event_id,kickoff_utc"
    ).execute().data or []

    # Bucket canonical rows by stage so a pairing that recurs across stages can't
    # cross-map (group event → group row; knockout event → knockout row).
    def is_group(stage: str | None) -> bool:
        return stage == "Group stage"

    by_pair_group: dict[frozenset, dict] = {}
    by_pair_ko: dict[frozenset, dict] = {}
    for m in matches:
        if m["home_team_id"] and m["away_team_id"]:
            bucket = by_pair_group if is_group(m["stage"]) else by_pair_ko
            bucket[frozenset((m["home_team_id"], m["away_team_id"]))] = m

    mapped = skipped = already = unresolved = 0
    for e in events:
        hl = team_map.get(e["home_team_id"])
        al = team_map.get(e["away_team_id"])
        if not hl or not al:
            unresolved += 1   # TBD bracket slot or an unmapped team — skip quietly
            continue
        ev_is_group = bool(e.get("group_name"))
        m = (by_pair_group if ev_is_group else by_pair_ko).get(frozenset((hl, al)))
        if not m:
            log.warning(f"  no wc_matches {'group' if ev_is_group else 'knockout'} row "
                        f"for BSD {e['id']} ({e['home_team']} v {e['away_team']})")
            skipped += 1
            continue

        upd: dict = {}
        if m.get("bsd_event_id") != e["id"]:
            upd["bsd_event_id"] = e["id"]
        # Knockout kickoffs were seeded as date-level placeholders — adopt BSD's
        # real event_date. Group kickoffs are already correct; leave them be.
        if not is_group(m["stage"]):
            ed = e.get("event_date")
            if ed and not _same_instant(ed, m.get("kickoff_utc")):
                upd["kickoff_utc"] = ed
        if not upd:
            already += 1
            continue

        if dry_run:
            log.info(f"  [dry] match_no {m['match_no']:>3} ({m['stage']}) <- BSD {e['id']} "
                     f"({e['home_team']} v {e['away_team']}) {sorted(upd)}")
            mapped += 1
            continue

        supabase.table("wc_matches").update(upd).eq("match_no", m["match_no"]).execute()
        if "bsd_event_id" in upd:
            supabase.table("wc_match_external_ids").upsert({
                "lens_wc_match_id": m["lens_wc_match_id"],
                "provider": "bsd",
                "external_id": str(e["id"]),
                "provider_home": e["home_team"],
                "provider_away": e["away_team"],
            }, on_conflict="provider,external_id").execute()
        # Keep the prediction-game window's kickoff in lockstep with the real
        # knockout kickoff — its lock/lineup gating reads pg_match_windows.kickoff_at,
        # not wc_matches. UPDATE-only (the row already exists for every match;
        # a missing row simply no-ops) and only kickoff_at — never touches
        # predictions_open / lineups_released_at.
        if "kickoff_utc" in upd:
            supabase.table("pg_match_windows").update(
                {"kickoff_at": upd["kickoff_utc"]}
            ).eq("match_no", m["match_no"]).execute()
        mapped += 1

    log.info("=" * 56)
    log.info(f"  mapped {mapped} | already {already} | "
             f"no-canonical-row {skipped} | team-unresolved/TBD {unresolved}")
    log.info("=" * 56)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Bulk-map BSD WC fixtures → wc_matches")
    ap.add_argument("--dry-run", action="store_true", help="Preview, no writes")
    args = ap.parse_args()
    run(dry_run=args.dry_run)
