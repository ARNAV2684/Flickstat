"""
WC 2026 — Fixtures + standings seed (isolated wc_ pipeline)
===========================================================
Loads the full 104-match schedule (72 group + 32 knockout) into `wc_matches` and
seeds `wc_group_standings`. Sourced from Wikipedia's per-group + knockout pages,
validated (each group a complete 4-team round-robin; bracket linkage complete).

Idempotent: upserts on the canonical FIFA `match_no` (1-104), so re-runs keep
stable lens_wc_match_id (live scores / bsd_event_id survive). Knockout bracket
linkage (`feeds_into_match_id`) is DERIVED from the slot labels — a match with a
"Winner Match N" slot is fed by match N.

    data/wc_fixtures.csv columns:
      match_no, stage, grp, home, away, home_slot, away_slot,
      date, local_time, utc_offset, stadium, city

Usage:
    python -m wc.seed.fixtures                 # load fixtures + seed standings
    python -m wc.seed.fixtures --standings     # (re)compute standings only
    python -m wc.seed.fixtures --validate
    python -m wc.seed.fixtures --dry-run
"""

import argparse
import csv
from datetime import datetime, timedelta, timezone
from itertools import combinations
from pathlib import Path

from db.client import supabase
from utils.helpers import normalize_name
from utils.logger import get_logger

log = get_logger("wc.seed.fixtures")

DATA = Path(__file__).parent / "data" / "wc_fixtures.csv"


def _read() -> list[dict]:
    with DATA.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def _team_map() -> dict[str, str]:
    rows = supabase.table("wc_teams").select("lens_wc_team_id,country_name").execute().data or []
    return {normalize_name(r["country_name"]): r["lens_wc_team_id"] for r in rows}


def _group_map() -> dict[str, str]:
    rows = supabase.table("wc_groups").select("wc_group_id,group_label").execute().data or []
    return {r["group_label"]: r["wc_group_id"] for r in rows}


def _kickoff_utc(row: dict) -> str | None:
    """Local wall time + UTC offset -> UTC ISO. Knockout rows have no time yet ->
    store the date at 00:00 UTC (date is fixed; per-slot kickoff times TBD)."""
    date = (row.get("date") or "").strip()
    if not date:
        return None
    t = (row.get("local_time") or "").strip()
    off = (row.get("utc_offset") or "").strip()
    if t and off:
        local = datetime.strptime(f"{date} {t}", "%Y-%m-%d %H:%M")
        return (local - timedelta(hours=int(off))).replace(tzinfo=timezone.utc).isoformat()
    return datetime.strptime(date, "%Y-%m-%d").replace(tzinfo=timezone.utc).isoformat()


def load_fixtures(dry_run: bool = False) -> dict:
    log.info("-" * 50)
    log.info("FIXTURES - wc_matches")
    rows = _read()
    tmap, gmap = _team_map(), _group_map()
    missing = []

    payloads = []
    for r in rows:
        no = int(r["match_no"])
        home = tmap.get(normalize_name(r["home"])) if r.get("home") else None
        away = tmap.get(normalize_name(r["away"])) if r.get("away") else None
        if r.get("home") and not home:
            missing.append(f"M{no} home {r['home']}")
        if r.get("away") and not away:
            missing.append(f"M{no} away {r['away']}")
        payloads.append({
            "match_no": no, "stage": r["stage"].strip(),
            "wc_group_id": gmap.get(r["grp"].strip()) if r.get("grp") else None,
            "home_team_id": home, "away_team_id": away,
            "home_slot_label": (r.get("home_slot") or "").strip() or None,
            "away_slot_label": (r.get("away_slot") or "").strip() or None,
            "kickoff_utc": _kickoff_utc(r), "status": "scheduled",
            "stadium": (r.get("stadium") or "").strip() or None,
        })

    log.info(f"  rows={len(payloads)} group={sum(1 for p in payloads if p['wc_group_id'])} "
             f"knockout={sum(1 for p in payloads if not p['wc_group_id'])} unresolved-teams={len(missing)}")
    for m in missing:
        log.warning(f"  UNRESOLVED team: {m}")
    if dry_run:
        return {"matches": len(payloads), "unresolved": len(missing)}

    # pass 1: upsert all matches on the canonical match_no (stable ids)
    for i in range(0, len(payloads), 100):
        supabase.table("wc_matches").upsert(payloads[i:i + 100], on_conflict="match_no").execute()

    # pass 2: derive feeds_into from "Winner Match N" slots (match N -> this match)
    idmap = {m["match_no"]: m["lens_wc_match_id"] for m in
             (supabase.table("wc_matches").select("match_no,lens_wc_match_id").execute().data or [])}
    feeds = {}                                   # source match_no -> dest lens_wc_match_id
    for r in rows:
        dest_no = int(r["match_no"])
        for slot in (r.get("home_slot"), r.get("away_slot")):
            s = (slot or "").strip().lower()
            if s.startswith("winner match "):
                src = int(s.rsplit(" ", 1)[1])
                feeds[src] = idmap[dest_no]
    for src_no, dest_id in feeds.items():
        supabase.table("wc_matches").update({"feeds_into_match_id": dest_id}).eq(
            "match_no", src_no).execute()
    log.info(f"  loaded {len(payloads)} matches; {len(feeds)} bracket feeds_into links set")
    return {"matches": len(payloads), "unresolved": len(missing), "feeds": len(feeds)}


def recompute_standings(dry_run: bool = False) -> dict:
    """(Re)seed wc_group_standings: one row per team per group, computed from
    FINISHED group matches. Pre-tournament (all scheduled) -> all zeros."""
    log.info("-" * 50)
    log.info("STANDINGS - wc_group_standings")
    teams = (supabase.table("wc_teams").select("lens_wc_team_id,country_name,wc_group_id")
             .execute().data or [])
    matches = (supabase.table("wc_matches")
               .select("wc_group_id,home_team_id,away_team_id,home_score,away_score,status")
               .eq("stage", "Group stage").execute().data or [])

    # init every team at zero
    tbl = {t["lens_wc_team_id"]: {"wc_group_id": t["wc_group_id"], "lens_wc_team_id": t["lens_wc_team_id"],
                                  "played": 0, "won": 0, "drawn": 0, "lost": 0,
                                  "gf": 0, "ga": 0, "gd": 0, "points": 0}
           for t in teams if t["wc_group_id"]}
    for m in matches:
        if m["status"] != "finished" or m["home_score"] is None or m["away_score"] is None:
            continue
        h, a = tbl.get(m["home_team_id"]), tbl.get(m["away_team_id"])
        if not h or not a:
            continue
        hs, as_ = m["home_score"], m["away_score"]
        for s, gf, ga in ((h, hs, as_), (a, as_, hs)):
            s["played"] += 1; s["gf"] += gf; s["ga"] += ga; s["gd"] = s["gf"] - s["ga"]
        if hs > as_:
            h["won"] += 1; h["points"] += 3; a["lost"] += 1
        elif hs < as_:
            a["won"] += 1; a["points"] += 3; h["lost"] += 1
        else:
            h["drawn"] += 1; a["drawn"] += 1; h["points"] += 1; a["points"] += 1

    # rank within group (points, gd, gf) — pre-tournament all tied -> stable by name
    by_group: dict[str, list] = {}
    for row in tbl.values():
        by_group.setdefault(row["wc_group_id"], []).append(row)
    name = {t["lens_wc_team_id"]: t["country_name"] for t in teams}
    payload = []
    for g, rows in by_group.items():
        rows.sort(key=lambda r: (-r["points"], -r["gd"], -r["gf"], name[r["lens_wc_team_id"]]))
        for i, row in enumerate(rows, 1):
            payload.append({**row, "rank_in_group": i})

    log.info(f"  standings rows: {len(payload)} (from "
             f"{sum(1 for m in matches if m['status']=='finished')} finished group matches)")
    if dry_run:
        return {"rows": len(payload)}
    supabase.table("wc_group_standings").delete().neq(
        "lens_wc_team_id", "00000000-0000-0000-0000-000000000000").execute()
    for i in range(0, len(payload), 200):
        supabase.table("wc_group_standings").insert(payload[i:i + 200]).execute()
    log.info(f"  seeded {len(payload)} standings rows")
    return {"rows": len(payload)}


def validate() -> bool:
    log.info("-" * 50)
    log.info("VALIDATION")
    ok = True

    def chk(n, c, d=""):
        nonlocal ok
        ok = ok and c
        log.info(f"  [{'PASS' if c else 'FAIL'}] {n}{(' - ' + d) if d else ''}")

    rows = _read()
    m = (supabase.table("wc_matches").select(
        "match_no,stage,wc_group_id,home_team_id,away_team_id,feeds_into_match_id").execute().data or [])
    grp = [x for x in m if x["wc_group_id"]]
    ko = [x for x in m if not x["wc_group_id"]]
    st = supabase.table("wc_group_standings").select("lens_wc_team_id", count="exact", head=True).execute().count

    chk("104 matches", len(m) == 104, str(len(m)))
    chk("72 group + 32 knockout", len(grp) == 72 and len(ko) == 32, f"{len(grp)}/{len(ko)}")
    chk("every group match has both teams", all(x["home_team_id"] and x["away_team_id"] for x in grp))
    # each of the 12 groups: 6 matches forming a complete round-robin
    from collections import defaultdict
    gm = defaultdict(list)
    for x in grp:
        gm[x["wc_group_id"]].append((x["home_team_id"], x["away_team_id"]))
    rr_ok = len(gm) == 12 and all(
        len(v) == 6 and {frozenset(p) for p in v} == set(map(frozenset, combinations(
            {t for pair in v for t in pair}, 2))) and len({t for pair in v for t in pair}) == 4
        for v in gm.values())
    chk("every group is a complete 6-match round-robin", rr_ok)
    # feeds_into: 30 source matches (73-102) should each feed a later match; 103/104 terminal
    feeds = sum(1 for x in m if x["feeds_into_match_id"])
    chk("bracket feeds_into links (30: matches 73-102)", feeds == 30, str(feeds))
    chk("48 standings rows", st == 48, str(st))
    log.info(f"VALIDATION {'PASSED' if ok else 'FAILED'}")
    return ok


def main() -> None:
    ap = argparse.ArgumentParser(description="WC 2026 fixtures + standings")
    ap.add_argument("--standings", action="store_true", help="(re)compute standings only")
    ap.add_argument("--validate", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    log.info("=" * 60)
    log.info("  WC 2026 FIXTURES + STANDINGS")
    log.info("=" * 60)
    if args.validate:
        validate()
        return
    if args.standings:
        recompute_standings(dry_run=args.dry_run)
        return
    load_fixtures(dry_run=args.dry_run)
    recompute_standings(dry_run=args.dry_run)
    if not args.dry_run:
        validate()
    log.info("DONE")


if __name__ == "__main__":
    main()
