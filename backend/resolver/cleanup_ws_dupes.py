"""
Cleanup script: Fix WS duplicate canonical entries caused by full_name_ws bug.

The bug: Phase 4b used `full_name_ws` (long formal name like "Bruno Miguel Borges Fernandes")
instead of `name_ws` ("Bruno Fernandes") for matching. This caused ~24 players to create
duplicate canonical entries instead of matching their existing TM canonical.

This script:
1. Finds WS-only canonical players (have WS mapping but no TM mapping)
2. For each, tries to find the correct TM canonical via DOB + substring/fuzzy name match
3. Merges: moves the WS external_id to the TM canonical, deletes orphan
"""

import sys
from rapidfuzz import fuzz

from db.client import supabase
from utils.helpers import normalize_name
from utils.logger import get_logger

log = get_logger("cleanup_ws_dupes")

FUZZY_THRESHOLD = 70  # Lower than resolver — we have DOB confirmation


def run():
    # 1. Get all canonical players with their external IDs
    log.info("Loading canonical players and external IDs...")

    ext_rows = []
    offset = 0
    while True:
        res = supabase.table("player_external_ids") \
            .select("lens_player_id, provider, external_id, id") \
            .range(offset, offset + 999).execute()
        if not res.data:
            break
        ext_rows.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    # Build: lens_player_id → set of providers
    player_providers = {}
    player_ext_details = {}
    for r in ext_rows:
        pid = r["lens_player_id"]
        player_providers.setdefault(pid, set()).add(r["provider"])
        player_ext_details.setdefault(pid, []).append(
            (r["provider"], r["external_id"], r["id"]))

    # 2. Find WS-only canonical players (have whoscored but NOT transfermarkt)
    ws_only = []
    for pid, providers in player_providers.items():
        if "whoscored" in providers and "transfermarkt" not in providers:
            ws_only.append(pid)

    log.info(f"Found {len(ws_only)} WS-only canonical players")

    # 3. Load all canonical players
    players = []
    offset = 0
    while True:
        res = supabase.table("players") \
            .select("lens_player_id, name, normalized_name, date_of_birth") \
            .range(offset, offset + 999).execute()
        if not res.data:
            break
        players.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    player_map = {p["lens_player_id"]: p for p in players}

    # Build TM player lookups
    tm_players = []
    tm_by_dob = {}  # dob → list of TM canonical players
    tm_by_name = {}
    for pid, providers in player_providers.items():
        if "transfermarkt" in providers and pid in player_map:
            p = player_map[pid]
            tm_players.append(p)
            dob = p.get("date_of_birth")
            if dob:
                tm_by_dob.setdefault(dob, []).append(p)
            tm_by_name.setdefault(p["normalized_name"], []).append(p)

    # 4. For each WS-only player, try to find matching TM canonical
    merge_plan = []
    no_match = []

    for ws_pid in ws_only:
        if ws_pid not in player_map:
            continue
        ws_player = player_map[ws_pid]
        ws_norm = ws_player["normalized_name"]
        ws_dob = ws_player.get("date_of_birth")

        match = None
        method = None

        # --- Strategy 1: Exact normalized name + DOB ---
        if ws_dob:
            for p in tm_by_dob.get(ws_dob, []):
                if p["normalized_name"] == ws_norm:
                    match = p
                    method = "exact_name+dob"
                    break

        # --- Strategy 2: Exact normalized name only (single match) ---
        if not match:
            candidates = tm_by_name.get(ws_norm, [])
            if len(candidates) == 1:
                match = candidates[0]
                method = "exact_name"

        # --- Strategy 3: DOB + substring containment ---
        # "bruno miguel borges fernandes" contains "bruno fernandes"? No.
        # But "bruno fernandes" is contained in "bruno miguel borges fernandes"? No.
        # We need token-level: all tokens of TM name appear in WS name
        if not match and ws_dob:
            ws_tokens = set(ws_norm.split())
            substring_hits = []
            for p in tm_by_dob.get(ws_dob, []):
                tm_tokens = set(p["normalized_name"].split())
                # All TM tokens must appear in WS tokens (TM is shorter)
                if tm_tokens and tm_tokens.issubset(ws_tokens):
                    substring_hits.append(p)
            if len(substring_hits) == 1:
                match = substring_hits[0]
                method = "dob+token_subset"

        # --- Strategy 4: DOB + fuzzy name match ---
        if not match and ws_dob:
            best_score = 0
            best_candidate = None
            for p in tm_by_dob.get(ws_dob, []):
                score = fuzz.token_sort_ratio(ws_norm, p["normalized_name"])
                if score > best_score:
                    best_score = score
                    best_candidate = p
            if best_candidate and best_score >= FUZZY_THRESHOLD:
                match = best_candidate
                method = f"dob+fuzzy({best_score:.0f}%)"

        if match:
            merge_plan.append({
                "ws_canonical_id": ws_pid,
                "ws_name": ws_player["name"],
                "tm_canonical_id": match["lens_player_id"],
                "tm_name": match["name"],
                "method": method,
            })
        else:
            no_match.append(ws_player)

    log.info(f"\n{'='*60}")
    log.info(f"MERGE PLAN: {len(merge_plan)} WS duplicates → TM canonicals")
    log.info(f"{'='*60}")
    for m in merge_plan:
        log.info(f"  {m['ws_name']:50s} → {m['tm_name']:25s} ({m['method']})")

    if no_match:
        log.info(f"\nNO MATCH (legitimate new WS players): {len(no_match)}")
        for p in no_match:
            log.info(f"  {p['name']} (dob={p.get('date_of_birth')})")

    # 5. Execute merges
    if not merge_plan:
        log.info("Nothing to merge!")
        return

    if "--execute" not in sys.argv:
        log.info(f"\nDry run complete. Pass --execute to merge {len(merge_plan)} duplicates.")
        return

    log.info(f"\nExecuting {len(merge_plan)} merges...")
    merged = 0
    for m in merge_plan:
        ws_cid = m["ws_canonical_id"]
        tm_cid = m["tm_canonical_id"]

        # Move all external_ids from WS canonical to TM canonical
        for provider, ext_id, row_id in player_ext_details.get(ws_cid, []):
            supabase.table("player_external_ids") \
                .update({"lens_player_id": tm_cid}) \
                .eq("id", row_id).execute()
            log.info(f"  Moved {provider}:{ext_id} → {tm_cid[:8]}...")

        # Move any aliases too
        supabase.table("player_aliases") \
            .update({"lens_player_id": tm_cid}) \
            .eq("lens_player_id", ws_cid).execute()

        # Add the WS full name as alias on the TM canonical
        ws_name = m["ws_name"]
        ws_norm = normalize_name(ws_name)
        tm_norm = normalize_name(m["tm_name"])
        if ws_norm != tm_norm:
            import uuid
            supabase.table("player_aliases").insert({
                "id": str(uuid.uuid4()),
                "lens_player_id": tm_cid,
                "alias": ws_name,
                "source": "whoscored_full_name",
            }).execute()

        # Delete orphan canonical entry
        supabase.table("players") \
            .delete().eq("lens_player_id", ws_cid).execute()
        log.info(f"  Deleted orphan: {m['ws_name']}")

        merged += 1

    log.info(f"\n{'='*60}")
    log.info(f"DONE: Merged {merged} duplicates")

    # Final count
    final = supabase.table("players").select("*", count="exact").limit(0).execute()
    log.info(f"Canonical players remaining: {final.count}")


if __name__ == "__main__":
    run()
