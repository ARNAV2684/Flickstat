"""
WC 2026 — Resolver (Step 4, isolated wc_ pipeline)
==================================================
Turns the RAW provider tables into the canonical layer:
    wc_groups → wc_teams → wc_players (+ wc_player_external_ids, wc_player_aliases)

Transfermarkt is MASTER (creates canonical players); WhoScored MAPS onto them.
Unlike the EPL resolver (name-fuzzy), the WC flow has `dob` on BOTH sides
(dob_tm + dob_ws), so WhoScored→canonical matching is a dob join + name confirm —
the inverse of the dob-audit we already trust. Idempotent / re-runnable.

Phases:
    1. Groups + Teams  — deterministic, from frozen WC_TEAMS_2026   [THIS FILE, done]
    2. TM → canonical players (final-squad members only)            [next]
    3. WhoScored → map onto canonical (dob-primary)                 [next]

Usage:
    python -m wc.resolver.resolver --phase teams     # phase 1 only
    python -m wc.resolver.resolver                   # full run (as phases land)
"""

import argparse

from db.client import supabase
from utils.helpers import normalize_name
from utils.logger import get_logger
from wc.wc_teams import WC_TEAMS_2026

logger = get_logger("wc.resolver")


# ─── PHASE 1: GROUPS + TEAMS (deterministic) ────────────

def resolve_groups() -> dict[str, str]:
    """Upsert the 12 WC groups (A–L). Returns {group_label: wc_group_id}."""
    labels = sorted({t["group"] for t in WC_TEAMS_2026})
    supabase.table("wc_groups").upsert(
        [{"group_label": g} for g in labels], on_conflict="group_label"
    ).execute()
    rows = supabase.table("wc_groups").select("wc_group_id,group_label").execute().data or []
    group_map = {r["group_label"]: r["wc_group_id"] for r in rows}
    logger.info(f"Groups: {len(group_map)} ({','.join(sorted(group_map))})")
    return group_map


def resolve_teams(group_map: dict[str, str]) -> dict[str, str]:
    """Create/refresh the 48 national teams from the frozen constant.
    `wc_teams` has no natural unique key (only the uuid PK), so we make it
    idempotent by keying on fifa_code: update if present, else insert.
    Returns {verein_id: lens_wc_team_id} for the player phases."""
    existing = supabase.table("wc_teams").select("lens_wc_team_id,fifa_code").execute().data or []
    by_fifa = {r["fifa_code"]: r["lens_wc_team_id"] for r in existing if r["fifa_code"]}

    team_map: dict[str, str] = {}          # verein_id (TM) -> lens_wc_team_id
    inserted = updated = 0
    for t in WC_TEAMS_2026:
        payload = {
            "country_name": t["country"],
            "normalized_name": normalize_name(t["country"]),
            "fifa_code": t["fifa_code"],
            "wc_group_id": group_map[t["group"]],
        }
        if t["fifa_code"] in by_fifa:
            lid = by_fifa[t["fifa_code"]]
            supabase.table("wc_teams").update(payload).eq("lens_wc_team_id", lid).execute()
            updated += 1
        else:
            lid = (supabase.table("wc_teams").insert(payload).execute()).data[0]["lens_wc_team_id"]
            inserted += 1
        team_map[str(t["verein_id"])] = lid

    logger.info(f"Teams: {len(team_map)} ({inserted} inserted, {updated} updated)")
    return team_map


def resolve_team_external_ids(team_map: dict[str, str]) -> int:
    """Bridge TM verein_id → lens_wc_team_id. Upsert on (provider, external_id)."""
    rows = [
        {
            "lens_wc_team_id": team_map[str(t["verein_id"])],
            "provider": "transfermarkt",
            "external_id": str(t["verein_id"]),
            "provider_name": t["country"],
        }
        for t in WC_TEAMS_2026
    ]
    supabase.table("wc_team_external_ids").upsert(
        rows, on_conflict="provider,external_id"
    ).execute()
    logger.info(f"Team external IDs (transfermarkt): {len(rows)} upserted")
    return len(rows)


def phase_teams() -> dict[str, str]:
    """Phase 1 — groups + teams + team external ids. Returns verein→lens_wc_team_id."""
    logger.info("-" * 50)
    logger.info("PHASE 1 - Groups + Teams")
    group_map = resolve_groups()
    team_map = resolve_teams(group_map)
    resolve_team_external_ids(team_map)
    return team_map


# ─── MAIN ───────────────────────────────────────────────

def main(phase: str = "all"):
    logger.info("=" * 60)
    logger.info("  WC 2026 RESOLVER")
    logger.info("=" * 60)

    if phase in ("teams", "all"):
        phase_teams()

    # phases 2 (TM→canonical) and 3 (WhoScored map) land next.
    logger.info("DONE")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="WC 2026 Resolver")
    parser.add_argument("--phase", choices=["teams", "all"], default="all",
                        help="Which phase(s) to run")
    args = parser.parse_args()
    main(phase=args.phase)
