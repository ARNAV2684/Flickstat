"""
Manual merges for nickname players that no algorithm can match.
Each entry: (ws_full_name, dob, tm_canonical_name, dob) — matched by DOB confirmation.
"""

import uuid
from db.client import supabase
from utils.helpers import normalize_name
from utils.logger import get_logger

log = get_logger("manual_merges")

# (WS orphan name, DOB, TM canonical name to merge into)
MERGE_PAIRS = [
    ("Sávio Moreira de Oliveira",              "2004-04-10", "Savinho"),
    ("Carlos Henrique Casimiro",                "1992-02-23", "Casemiro"),
    ("Lucas Tolentino Coelho de Lima",          "1997-08-27", "Lucas Paquetá"),
    ("Norberto Bercique Gomes Betuncal",        "1998-01-31", "Beto"),
    ("Tote António Gomes",                      "1999-01-16", "Toti Gomes"),
    ("Luis Guilherme Lira dos Santos",          "2006-02-09", "Luis Guilherme"),
]


def find_player_by_name_dob(name, dob):
    """Find a canonical player by normalized name + DOB."""
    norm = normalize_name(name)
    res = supabase.table("players") \
        .select("lens_player_id, name, normalized_name, date_of_birth") \
        .eq("normalized_name", norm) \
        .eq("date_of_birth", dob) \
        .execute()
    if res.data and len(res.data) == 1:
        return res.data[0]
    # Fallback: try just DOB + partial name
    if not res.data:
        res2 = supabase.table("players") \
            .select("lens_player_id, name, normalized_name, date_of_birth") \
            .eq("date_of_birth", dob) \
            .execute()
        for p in (res2.data or []):
            if norm in p["normalized_name"] or p["normalized_name"] in norm:
                return p
    return None


def run():
    log.info("=" * 60)
    log.info("  MANUAL MERGES — Nickname Players")
    log.info("=" * 60)

    merged = 0
    skipped = 0

    for ws_name, dob, tm_name in MERGE_PAIRS:
        log.info(f"\n  Processing: {ws_name} → {tm_name}")

        # Find the WS orphan canonical
        ws_player = find_player_by_name_dob(ws_name, dob)
        if not ws_player:
            log.info(f"    ⚠ WS orphan NOT FOUND: {ws_name} (dob={dob}) — already merged?")
            skipped += 1
            continue

        # Find the TM canonical
        tm_player = find_player_by_name_dob(tm_name, dob)
        if not tm_player:
            log.info(f"    ⚠ TM canonical NOT FOUND: {tm_name} (dob={dob})")
            skipped += 1
            continue

        if ws_player["lens_player_id"] == tm_player["lens_player_id"]:
            log.info(f"    ⚠ Same player — already merged")
            skipped += 1
            continue

        ws_id = ws_player["lens_player_id"]
        tm_id = tm_player["lens_player_id"]

        log.info(f"    WS orphan: {ws_player['name']} ({ws_id[:8]}...)")
        log.info(f"    TM target: {tm_player['name']} ({tm_id[:8]}...)")

        # 1. Move all external_ids from WS orphan → TM canonical
        ext_res = supabase.table("player_external_ids") \
            .select("id, provider, external_id") \
            .eq("lens_player_id", ws_id).execute()

        for ext in (ext_res.data or []):
            supabase.table("player_external_ids") \
                .update({"lens_player_id": tm_id}) \
                .eq("id", ext["id"]).execute()
            log.info(f"    Moved {ext['provider']}:{ext['external_id']} → {tm_id[:8]}...")

        # 2. Move any aliases
        supabase.table("player_aliases") \
            .update({"lens_player_id": tm_id}) \
            .eq("lens_player_id", ws_id).execute()

        # 3. Add WS full name as alias on TM canonical
        ws_norm = normalize_name(ws_name)
        tm_norm = tm_player["normalized_name"]
        if ws_norm != tm_norm:
            # Check if alias already exists
            existing = supabase.table("player_aliases") \
                .select("id").eq("lens_player_id", tm_id) \
                .eq("alias", ws_name).execute()
            if not existing.data:
                supabase.table("player_aliases").insert({
                    "id": str(uuid.uuid4()),
                    "lens_player_id": tm_id,
                    "alias": ws_name,
                    "source": "whoscored_full_name",
                }).execute()
                log.info(f"    Added alias: '{ws_name}'")

        # 4. Delete orphan canonical
        supabase.table("players").delete().eq("lens_player_id", ws_id).execute()
        log.info(f"    ✓ Deleted orphan: {ws_player['name']}")

        merged += 1

    log.info(f"\n{'='*60}")
    log.info(f"  DONE: {merged} merged, {skipped} skipped")
    final = supabase.table("players").select("*", count="exact").limit(0).execute()
    log.info(f"  Canonical players remaining: {final.count}")
    log.info("=" * 60)


if __name__ == "__main__":
    run()
