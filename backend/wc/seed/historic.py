"""
WC 2026 — Legends + historic seed (isolated wc_ pipeline)
=========================================================
Loads the CURATED, frozen historic layer from CSVs (no raw landing table — this
data is static and editorially curated, sourced from Wikipedia/RSSSF/FIFA):

    data/wc_legends.csv        -> flags wc_players.is_legend (WC-veteran tribute:
                                  current squad members in their 3rd+ WC or with a
                                  major WC honor). Legends are EXISTING players, not
                                  new rows.
    data/wc_player_history.csv -> wc_player_history (a legend's past-tournament
                                  records: apps/goals/assists/finish).
    data/wc_team_history.csv   -> wc_team_history (a nation's all-time WC record:
                                  finish + P/W/D/L + GF/GA per edition).

Idempotent: the two history tables are owned entirely by this loader, so each run
WIPES + reloads them; is_legend is reset to false then set for the current roster
(so removing a name from the CSV un-flags them). Finish wording -> wc_finish_enum.

Usage:
    python -m wc.seed.historic                      # full (legends + both histories)
    python -m wc.seed.historic --legends-only
    python -m wc.seed.historic --player-history-only
    python -m wc.seed.historic --team-history-only
    python -m wc.seed.historic --validate
    python -m wc.seed.historic --dry-run
"""

import argparse
import csv
from pathlib import Path

from db.client import supabase
from utils.helpers import normalize_name
from utils.logger import get_logger

log = get_logger("wc.seed.historic")

DATA_DIR = Path(__file__).parent / "data"

# Free-text finish wording -> wc_finish_enum
# (enum: Winner, Runner-up, Third, Fourth, Semi-final, Quarter-final, Round of 16,
#  Round of 32, Group stage)
_FINISH_MAP = {
    "winner": "Winner", "winners": "Winner", "champions": "Winner", "champion": "Winner",
    "runner-up": "Runner-up", "runners-up": "Runner-up", "final": "Runner-up",
    "finalist": "Runner-up", "second": "Runner-up", "2nd": "Runner-up",
    "third": "Third", "third place": "Third", "3rd": "Third",
    "fourth": "Fourth", "fourth place": "Fourth", "4th": "Fourth",
    "semi-final": "Semi-final", "semi-finals": "Semi-final", "semifinal": "Semi-final",
    "semifinals": "Semi-final", "semi final": "Semi-final",
    "quarter-final": "Quarter-final", "quarter-finals": "Quarter-final",
    "quarterfinal": "Quarter-final", "quarterfinals": "Quarter-final",
    "quarter final": "Quarter-final",
    "round of 16": "Round of 16", "last 16": "Round of 16", "second round": "Round of 16",
    "round of 32": "Round of 32",
    "group stage": "Group stage", "group": "Group stage", "first round": "Group stage",
    "did not advance": "Group stage", "group phase": "Group stage",
}


def _finish(text: str) -> str | None:
    if not text:
        return None
    key = text.strip().lower()
    val = _FINISH_MAP.get(key)
    if val is None:
        raise ValueError(f"unrecognised finish wording: {text!r} "
                         f"(extend _FINISH_MAP / wc_finish_enum)")
    return val


def _read_csv(name: str) -> list[dict]:
    path = DATA_DIR / name
    if not path.exists():
        log.warning(f"  {name} not found ({path}) - skipping")
        return []
    with path.open(encoding="utf-8-sig", newline="") as f:
        return [row for row in csv.DictReader(f)]


def _int(v):
    v = (v or "").strip()
    return int(v) if v not in ("", "-", "NA", "N/A") else None


# ─── lookup maps ────────────────────────────────────────

def _player_map() -> dict[tuple[str, str], str]:
    """(normalized full_name, normalized nation) -> lens_wc_player_id. Nation guards
    against the rare shared name; full_name alone is unique for our 47 but be safe."""
    rows, start = [], 0
    while True:
        data = (supabase.table("wc_players")
                .select("lens_wc_player_id,full_name,nationality,lens_wc_team_id")
                .is_("deleted_at", "null").order("lens_wc_player_id")
                .range(start, start + 999).execute().data or [])
        rows.extend(data)
        if len(data) < 1000:
            break
        start += 1000
    return {(normalize_name(r["full_name"]), normalize_name(r.get("nationality") or "")):
            {"player": r["lens_wc_player_id"], "team": r["lens_wc_team_id"]} for r in rows}


def _team_map() -> dict[str, str]:
    rows = (supabase.table("wc_teams").select("lens_wc_team_id,country_name")
            .execute().data or [])
    return {normalize_name(r["country_name"]): r["lens_wc_team_id"] for r in rows}


def _team_finish_map() -> dict[tuple[str, int], str]:
    """(lens_wc_team_id, tournament_year) -> finish, so a legend's finish_with_team
    is DERIVED from wc_team_history (single source of truth, always consistent)."""
    rows = (supabase.table("wc_team_history")
            .select("lens_wc_team_id,tournament_year,finish").execute().data or [])
    return {(r["lens_wc_team_id"], r["tournament_year"]): r["finish"] for r in rows}


def _resolve_player(pmap: dict, name: str, nation: str) -> dict | None:
    return pmap.get((normalize_name(name), normalize_name(nation)))


# ─── loaders ────────────────────────────────────────────

def flag_legends(dry_run: bool = False) -> dict:
    log.info("-" * 50)
    log.info("LEGENDS - flag wc_players.is_legend")
    rows = _read_csv("wc_legends.csv")
    pmap = _player_map()

    ids, missing = [], []
    for r in rows:
        m = _resolve_player(pmap, r["full_name"], r["nation"])
        (ids.append(m["player"]) if m else missing.append(f"{r['full_name']} ({r['nation']})"))

    log.info(f"  roster={len(rows)} resolved={len(ids)} unresolved={len(missing)}")
    for m in missing:
        log.warning(f"  UNRESOLVED legend (no canonical match): {m}")
    if dry_run:
        return {"resolved": len(ids), "unresolved": len(missing)}

    # reset then set: removing a name from the CSV un-flags that player.
    supabase.table("wc_players").update({"is_legend": False}).eq("is_legend", True).execute()
    for i in range(0, len(ids), 200):
        chunk = ids[i:i + 200]
        supabase.table("wc_players").update({"is_legend": True}).in_(
            "lens_wc_player_id", chunk).execute()
    log.info(f"  flagged {len(ids)} legends")
    return {"resolved": len(ids), "unresolved": len(missing)}


def load_player_history(dry_run: bool = False) -> dict:
    log.info("-" * 50)
    log.info("PLAYER HISTORY - wc_player_history")
    rows = _read_csv("wc_player_history.csv")
    if not rows:
        return {"rows": 0, "unresolved": 0}
    pmap = _player_map()
    finish_map = _team_finish_map()

    payload, missing, nofinish = [], [], []
    for r in rows:
        m = _resolve_player(pmap, r["full_name"], r["nation"])
        if not m:
            missing.append(f"{r['full_name']} ({r['nation']}) {r.get('tournament_year')}")
            continue
        year = _int(r["tournament_year"])
        # finish is DERIVED from the team's record that year (not stored in the CSV);
        # CSV may override via finish_with_team for edge cases.
        finish = _finish(r["finish_with_team"]) if r.get("finish_with_team") else \
            finish_map.get((m["team"], year))
        if not finish:
            nofinish.append(f"{r['full_name']} {year}")
        payload.append({
            "lens_wc_player_id": m["player"],
            "tournament_year": year,
            "appearances": _int(r.get("appearances")),
            "goals": _int(r.get("goals")),
            "assists": _int(r.get("assists")),
            "finish_with_team": finish,
            "notable_note": (r.get("notable_note") or "").strip() or None,
        })
    for n in nofinish:
        log.warning(f"  no team-history finish derivable for: {n}")
    log.info(f"  rows={len(rows)} resolved={len(payload)} unresolved={len(missing)}")
    for m in missing:
        log.warning(f"  UNRESOLVED player-history row: {m}")
    if dry_run:
        return {"rows": len(payload), "unresolved": len(missing)}

    supabase.table("wc_player_history").delete().neq(
        "id", "00000000-0000-0000-0000-000000000000").execute()   # wipe (owned table)
    for i in range(0, len(payload), 500):
        supabase.table("wc_player_history").insert(payload[i:i + 500]).execute()
    log.info(f"  loaded {len(payload)} player-history rows")
    return {"rows": len(payload), "unresolved": len(missing)}


def load_team_history(dry_run: bool = False) -> dict:
    log.info("-" * 50)
    log.info("TEAM HISTORY - wc_team_history")
    rows = _read_csv("wc_team_history.csv")
    if not rows:
        return {"rows": 0, "unresolved": 0}
    tmap = _team_map()

    payload, missing = [], []
    for r in rows:
        tid = tmap.get(normalize_name(r["nation"]))
        if not tid:
            missing.append(f"{r['nation']} {r.get('tournament_year')}")
            continue
        payload.append({
            "lens_wc_team_id": tid,
            "tournament_year": _int(r["tournament_year"]),
            "tournament_name": (r.get("tournament_name") or "").strip() or None,
            "finish": _finish(r.get("finish")),
            "played": _int(r.get("played")), "won": _int(r.get("won")),
            "drawn": _int(r.get("drawn")), "lost": _int(r.get("lost")),
            "goals_for": _int(r.get("goals_for")), "goals_against": _int(r.get("goals_against")),
            "notable_note": (r.get("notable_note") or "").strip() or None,
        })
    log.info(f"  rows={len(rows)} resolved={len(payload)} unresolved={len(missing)}")
    for m in missing:
        log.warning(f"  UNRESOLVED team-history row: {m}")
    if dry_run:
        return {"rows": len(payload), "unresolved": len(missing)}

    supabase.table("wc_team_history").delete().neq(
        "id", "00000000-0000-0000-0000-000000000000").execute()
    for i in range(0, len(payload), 500):
        supabase.table("wc_team_history").insert(payload[i:i + 500]).execute()
    log.info(f"  loaded {len(payload)} team-history rows")
    return {"rows": len(payload), "unresolved": len(missing)}


def validate() -> bool:
    log.info("-" * 50)
    log.info("VALIDATION")
    ok = True

    def chk(name, cond, detail=""):
        nonlocal ok
        ok = ok and cond
        log.info(f"  [{'PASS' if cond else 'FAIL'}] {name}{(' - ' + detail) if detail else ''}")

    legends = supabase.table("wc_players").select("lens_wc_player_id", count="exact",
              head=True).eq("is_legend", True).execute().count
    roster = len(_read_csv("wc_legends.csv"))
    ph = supabase.table("wc_player_history").select("id", count="exact", head=True).execute().count
    th = supabase.table("wc_team_history").select("id", count="exact", head=True).execute().count
    # every player_history row belongs to a legend
    ph_rows = (supabase.table("wc_player_history").select("lens_wc_player_id").execute().data or [])
    legend_ids = {r["lens_wc_player_id"] for r in
                  (supabase.table("wc_players").select("lens_wc_player_id")
                   .eq("is_legend", True).execute().data or [])}
    orphan_ph = sum(1 for r in ph_rows if r["lens_wc_player_id"] not in legend_ids)

    chk("is_legend count == roster", legends == roster, f"{legends} vs {roster}")
    chk("player_history present", ph > 0, str(ph))
    chk("team_history present", th > 0, str(th))
    chk("no player_history orphans (all belong to a legend)", orphan_ph == 0, f"{orphan_ph} orphans")
    log.info(f"VALIDATION {'PASSED' if ok else 'FAILED'}")
    return ok


def main() -> None:
    parser = argparse.ArgumentParser(description="WC 2026 legends + historic seed")
    parser.add_argument("--legends-only", action="store_true")
    parser.add_argument("--player-history-only", action="store_true")
    parser.add_argument("--team-history-only", action="store_true")
    parser.add_argument("--validate", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    log.info("=" * 60)
    log.info("  WC 2026 LEGENDS + HISTORIC SEED")
    log.info("=" * 60)

    if args.validate:
        validate()
        return

    only = args.legends_only or args.player_history_only or args.team_history_only
    if args.legends_only or not only:
        flag_legends(dry_run=args.dry_run)
    if args.player_history_only or not only:
        load_player_history(dry_run=args.dry_run)
    if args.team_history_only or not only:
        load_team_history(dry_run=args.dry_run)
    if not args.dry_run and not only:
        validate()
    log.info("DONE")


if __name__ == "__main__":
    main()
