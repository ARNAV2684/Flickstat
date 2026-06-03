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
    1. Groups + Teams  — deterministic, from frozen WC_TEAMS_2026   [done]
    2. TM → canonical players (final-squad members only)            [done]
    3. WhoScored → map onto canonical (dob-primary)                 [next]

Finals-only: phase 2 is driven by the squad snapshot (wc_raw_transfermarkt_squad),
NOT the additive players superset — cut players never enter wc_players, and anyone
dropped from a later snapshot is soft-deleted.

Usage:
    python -m wc.resolver.resolver --phase teams     # phase 1 only
    python -m wc.resolver.resolver --phase players   # phases 1-2
    python -m wc.resolver.resolver                   # full run (as phases land)
"""

import argparse
from datetime import datetime, timezone

from db.client import supabase
from utils.helpers import normalize_name, split_name
from utils.logger import get_logger
from wc.wc_teams import WC_TEAMS_2026

logger = get_logger("wc.resolver")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _market_value_to_eur(text: str | None) -> int | None:
    """'€80.00m' -> 80000000, '€800k' -> 800000, '-'/None -> None.
    TM squad values are uniformly '€<num>[mk]' (verified), but stay defensive."""
    if not text:
        return None
    t = text.strip().lstrip("€").strip()
    if not t or t == "-":
        return None
    mult = 1
    if t[-1].lower() == "m":
        mult, t = 1_000_000, t[:-1]
    elif t[-1].lower() == "k":
        mult, t = 1_000, t[:-1]
    try:
        return int(round(float(t) * mult))
    except ValueError:
        logger.warning(f"  unparseable market value: {text!r}")
        return None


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


# ─── PHASE 2: TM → CANONICAL PLAYERS (finals only) ──────

# Fields Phase 2 owns. Listed explicitly so re-runs NEVER clobber columns owned
# by later phases — club_team (Phase 3 / WhoScored) and photo_url/cutout_url
# (TheSportsDB) are deliberately absent.
def _build_player_payload(bio: dict, verein_id: str, shirt: int | None,
                          team_map: dict[str, str]) -> dict:
    name = bio["name_tm"]
    first, last = split_name(name)
    return {
        "full_name": name,
        "normalized_name": normalize_name(name),
        "first_name": first,
        "last_name": last,
        "position": bio.get("position_tm"),
        "date_of_birth": bio.get("dob_tm"),
        "nationality": bio.get("current_international_tm"),   # the WC nation
        "market_value_eur": _market_value_to_eur(bio.get("market_value_tm")),
        "lens_wc_team_id": team_map.get(str(verein_id)),
        "shirt_number": shirt,
        "is_legend": False,
        "international_caps": bio.get("international_caps_tm"),
        "international_goals": bio.get("international_goals_tm"),
        "deleted_at": None,            # (re-)promotion clears any prior soft-delete
    }


def _load_squad_bios() -> tuple[dict[str, dict], dict[str, dict]]:
    """Returns (snapshot {player_id_tm: {verein_id, shirt_number}},
                bios {player_id_tm: tm bio row}) for the CURRENT squads only."""
    snap_rows = supabase.table("wc_raw_transfermarkt_squad").select(
        "verein_id,player_id_tm,shirt_number").execute().data or []
    snap = {r["player_id_tm"]: r for r in snap_rows}

    ids = list(snap)
    bios: dict[str, dict] = {}
    for i in range(0, len(ids), 200):              # chunk to stay under URL limits
        chunk = ids[i:i + 200]
        data = supabase.table("wc_raw_transfermarkt_players").select(
            "player_id_tm,name_tm,dob_tm,position_tm,current_international_tm,"
            "market_value_tm,international_caps_tm,international_goals_tm"
        ).in_("player_id_tm", chunk).execute().data or []
        for b in data:
            bios[b["player_id_tm"]] = b
    return snap, bios


def resolve_players_tm(team_map: dict[str, str]) -> dict[str, int]:
    """Promote CURRENT-squad TM players into canonical wc_players + the
    transfermarkt external-id bridge. Idempotent (keyed on the external id);
    finals-only (driven by the squad snapshot); players dropped from the squad
    are soft-deleted, re-added ones revived."""
    snap, bios = _load_squad_bios()
    promoted = set(snap)

    existing = supabase.table("wc_player_external_ids").select(
        "external_id,lens_wc_player_id").eq("provider", "transfermarkt").execute().data or []
    by_tm = {r["external_id"]: r["lens_wc_player_id"] for r in existing}

    now = _now_iso()
    inserted = updated = skipped = 0
    ext_rows: list[dict] = []

    for pid in promoted:
        bio = bios.get(pid)
        if not bio:                  # should be 0 (verified), but never guess identity
            logger.warning(f"  squad member {pid} has no TM bio - skipping")
            skipped += 1
            continue

        payload = _build_player_payload(bio, snap[pid]["verein_id"],
                                        snap[pid].get("shirt_number"), team_map)
        if pid in by_tm:
            lid = by_tm[pid]
            supabase.table("wc_players").update({**payload, "updated_at": now}).eq(
                "lens_wc_player_id", lid).execute()
            updated += 1
        else:
            lid = supabase.table("wc_players").insert(
                {**payload, "created_at": now, "updated_at": now}
            ).execute().data[0]["lens_wc_player_id"]
            inserted += 1

        ext_rows.append({
            "lens_wc_player_id": lid, "provider": "transfermarkt",
            "external_id": pid, "provider_player_name": bio["name_tm"],
            "last_synced": now,
        })

    for i in range(0, len(ext_rows), 500):
        supabase.table("wc_player_external_ids").upsert(
            ext_rows[i:i + 500], on_conflict="provider,external_id").execute()

    # Cut reconciliation: anyone we previously promoted who is no longer in the
    # snapshot gets soft-deleted (only flip rows not already deleted, for idempotency).
    cut = [tm for tm in by_tm if tm not in promoted]
    soft_deleted = 0
    for tm in cut:
        res = supabase.table("wc_players").update({"deleted_at": now}).eq(
            "lens_wc_player_id", by_tm[tm]).is_("deleted_at", "null").execute()
        soft_deleted += len(res.data or [])

    logger.info(f"Players (transfermarkt): {inserted} inserted, {updated} updated, "
                f"{skipped} skipped(no-bio), {soft_deleted} soft-deleted(cut); "
                f"{len(ext_rows)} external ids")
    return {"inserted": inserted, "updated": updated, "skipped": skipped,
            "soft_deleted": soft_deleted}


def phase_players(team_map: dict[str, str]) -> None:
    """Phase 2 — TM → canonical players (finals only)."""
    logger.info("-" * 50)
    logger.info("PHASE 2 - TM -> canonical players (finals only)")
    resolve_players_tm(team_map)


# ─── MAIN ───────────────────────────────────────────────

def main(phase: str = "all"):
    logger.info("=" * 60)
    logger.info("  WC 2026 RESOLVER")
    logger.info("=" * 60)

    # Teams always run first: cheap, idempotent, and players need the verein→lens map.
    team_map = phase_teams()

    if phase in ("players", "all"):
        phase_players(team_map)

    # phase 3 (WhoScored map onto canonical) lands next.
    logger.info("DONE")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="WC 2026 Resolver")
    parser.add_argument("--phase", choices=["teams", "players", "all"], default="all",
                        help="Which phase(s) to run")
    args = parser.parse_args()
    main(phase=args.phase)
