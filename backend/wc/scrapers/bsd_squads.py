"""
World Cup 2026 — BSD squad harvest + resolve (proactive bsd_player_id bridge)
=============================================================================
BSD has no /squad/ for national teams, but /players/?national_team_id=X returns
the full national pool with dob + nationality. This harvests all 48 pools into
wc_raw_bsd_squads, then bridges every canonical wc_player to its bsd_player_id
in wc_player_external_ids(provider='bsd') — BEFORE matches are played, so the
player pages accumulate live BSD stats from match 1.

Matching is per-nation (the BSD national_team_id gates candidates to one squad),
then dob-anchored (exact dob + name confirm = near-certain) with a name-only
fallback. Idempotent — skips players already bridged, never double-claims a bsd id.

Run from backend/:
  python -m wc.scrapers.bsd_squads            # fetch + resolve
  python -m wc.scrapers.bsd_squads --fetch    # harvest raw only
  python -m wc.scrapers.bsd_squads --resolve  # resolve only (uses stored raw)
"""

import argparse
import time

import requests
from rapidfuzz import fuzz

from config.settings import BSD_API_TOKEN, BSD_BASE_URL
from db.client import supabase
from utils.helpers import normalize_name
from utils.logger import get_logger
from wc.scripts.sync_bsd_matches import fetch_bsd_wc_events, build_team_map

log = get_logger("wc.bsd_squads")

NAME_MIN = 88        # name-only acceptance (no dob corroboration)
NAME_MIN_DOB = 70    # name floor when dob is an EXACT match within the nation

# Hand-verified bridges the fuzzy matcher can't make: mononyms / nicknames /
# real-names where BSD's label shares no tokens with our canonical name. Keyed by
# canonical full_name → bsd_player_id. Each verified via exact (or ±1 day) dob in
# the correct national pool.
_OVERRIDES = {
    "Roberto Lopes": 22089,  # BSD "Pico" (nickname) — exact dob 1992-06-17
    "Kaku": 54884,           # BSD "Alejandro Romero" (real name) — exact dob 1995-01-11
    "Benchimol": 22070,      # BSD "Gilson Tavares" — dob off-by-1 (28 vs 29) + name + nation
    # Shararh → BSD "Mohammad Abu Zrayq" shares exact dob 1997-12-30 but NO name
    # overlap — left out pending verification (avoid a plausible-but-wrong bridge).
    # Abdullah Al-Hamdan / Hassan Kadesh / Ali Majrashi: genuinely absent from
    # BSD's Saudi pool — will bridge via match lineups if/when they play.
}


def _team_map() -> dict[int, str]:
    """{bsd_national_team_id: lens_wc_team_id} for all 48, via the fixtures."""
    return build_team_map(fetch_bsd_wc_events())


def fetch_pool(bsd_team_id: int) -> list[dict]:
    headers = {"Authorization": f"Token {BSD_API_TOKEN}"}
    out, offset, limit = [], 0, 200
    while True:
        r = requests.get(
            f"{BSD_BASE_URL}/players/", headers=headers,
            params={"national_team_id": bsd_team_id, "limit": limit, "offset": offset},
            timeout=20,
        )
        r.raise_for_status()
        j = r.json()
        rows = j.get("results") or []
        out.extend(rows)
        if len(rows) < limit or not j.get("next"):
            break
        offset += limit
    return out


def harvest(team_map: dict[int, str]) -> None:
    total = 0
    for bsd_team_id in team_map:
        pool = fetch_pool(bsd_team_id)
        rows = [{
            "bsd_player_id": p["id"],
            "bsd_team_id": bsd_team_id,
            "name": p.get("name"),
            "date_of_birth": p.get("date_of_birth"),
            "nationality": p.get("nationality"),
            "position": p.get("position"),
            "jersey_number": p.get("jersey_number"),
        } for p in pool if p.get("id") is not None]
        for i in range(0, len(rows), 200):
            supabase.table("wc_raw_bsd_squads").upsert(
                rows[i:i + 200], on_conflict="bsd_team_id,bsd_player_id").execute()
        total += len(rows)
        log.info(f"  team {bsd_team_id}: {len(rows)} players")
        time.sleep(0.5)
    log.info(f"Harvested {total} squad rows across {len(team_map)} nations")


def resolve(team_map: dict[int, str]) -> None:
    lens_to_bsd = {lens: bsd for bsd, lens in team_map.items()}

    # canonical players that already have a bsd bridge → skip
    bridges = supabase.table("wc_player_external_ids").select(
        "lens_wc_player_id,external_id").eq("provider", "bsd").execute().data or []
    mapped_lens = {b["lens_wc_player_id"] for b in bridges}
    used_bsd = {b["external_id"] for b in bridges}

    players = supabase.table("wc_players").select(
        "lens_wc_player_id,full_name,normalized_name,date_of_birth,lens_wc_team_id"
    ).is_("deleted_at", "null").execute().data or []

    squads = supabase.table("wc_raw_bsd_squads").select(
        "bsd_player_id,bsd_team_id,name,date_of_birth").execute().data or []
    pool_by_team: dict[int, list[dict]] = {}
    for s in squads:
        s["_norm"] = normalize_name(s.get("name") or "")
        pool_by_team.setdefault(s["bsd_team_id"], []).append(s)

    by_team_players: dict[str, list[dict]] = {}
    for p in players:
        if p.get("lens_wc_team_id"):
            by_team_players.setdefault(p["lens_wc_team_id"], []).append(p)

    new_rows: list[dict] = []
    matched = already = 0
    unmatched: list[tuple[str, str]] = []

    for lens_team, plist in by_team_players.items():
        cands = pool_by_team.get(lens_to_bsd.get(lens_team), []) if lens_to_bsd.get(lens_team) else []
        for p in plist:
            if p["lens_wc_player_id"] in mapped_lens:
                already += 1
                continue
            # Override — hand-verified bridge, applied before fuzzy.
            ov = _OVERRIDES.get(p["full_name"])
            if ov is not None and str(ov) not in used_bsd:
                used_bsd.add(str(ov))
                new_rows.append({
                    "lens_wc_player_id": p["lens_wc_player_id"],
                    "provider": "bsd",
                    "external_id": str(ov),
                    "provider_player_name": p["full_name"],
                })
                matched += 1
                continue

            pnorm = p["normalized_name"]
            pdob = p.get("date_of_birth")
            best, best_score = None, 0

            # Pass A — exact dob within nation (very strong), name just confirms.
            if pdob:
                for c in cands:
                    if str(c["bsd_player_id"]) in used_bsd:
                        continue
                    if c.get("date_of_birth") == pdob:
                        s = max(fuzz.token_sort_ratio(pnorm, c["_norm"]),
                                fuzz.partial_ratio(pnorm, c["_norm"]))
                        if s >= NAME_MIN_DOB and s > best_score:
                            best, best_score = c, s
            # Pass B — name-only fallback (no dob anchor → stricter floor).
            if best is None:
                for c in cands:
                    if str(c["bsd_player_id"]) in used_bsd:
                        continue
                    s = max(fuzz.token_sort_ratio(pnorm, c["_norm"]),
                            fuzz.partial_ratio(pnorm, c["_norm"]))
                    if s >= NAME_MIN and s > best_score:
                        best, best_score = c, s

            if best:
                used_bsd.add(str(best["bsd_player_id"]))
                new_rows.append({
                    "lens_wc_player_id": p["lens_wc_player_id"],
                    "provider": "bsd",
                    "external_id": str(best["bsd_player_id"]),
                    "provider_player_name": best["name"],
                })
                matched += 1
            else:
                unmatched.append((p["full_name"], lens_team))

    for i in range(0, len(new_rows), 500):
        if new_rows[i:i + 500]:
            supabase.table("wc_player_external_ids").upsert(
                new_rows[i:i + 500], on_conflict="provider,external_id").execute()

    total = len(players)
    covered = already + matched
    log.info("=" * 56)
    log.info(f"  canonical players: {total}")
    log.info(f"  bsd-bridged: {covered} ({100*covered//max(total,1)}%) "
             f"= {already} already + {matched} new")
    log.info(f"  unmatched: {len(unmatched)}")
    for name, _ in unmatched[:25]:
        log.warning(f"    UNMATCHED: {name}")
    if len(unmatched) > 25:
        log.warning(f"    ... and {len(unmatched)-25} more")
    log.info("=" * 56)


def main() -> int:
    ap = argparse.ArgumentParser(description="WC BSD squad harvest + resolve")
    ap.add_argument("--fetch", action="store_true", help="Harvest raw pools only")
    ap.add_argument("--resolve", action="store_true", help="Resolve only (stored raw)")
    args = ap.parse_args()
    do_fetch = args.fetch or not args.resolve
    do_resolve = args.resolve or not args.fetch

    tmap = _team_map()
    if do_fetch:
        harvest(tmap)
    if do_resolve:
        resolve(tmap)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
