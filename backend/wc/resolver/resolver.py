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
from collections import Counter, defaultdict
from datetime import datetime, timezone

from rapidfuzz import fuzz

from db.client import supabase
from utils.helpers import normalize_name, split_name
from utils.logger import get_logger
from wc.wc_teams import WC_TEAMS_2026

logger = get_logger("wc.resolver")

# WhoScored→canonical name thresholds. The dob join already corroborates identity,
# so a dob-anchored match only needs the name to CONFIRM (loose floor). A name-only
# fallback (dob missing / providers disagree on dob) has no corroboration, so it
# demands a much stronger name match.
WS_NAME_MIN_DOB = 80
WS_NAME_MIN_FALLBACK = 88
# Exact dob is overwhelming corroboration: when it also matches nationality AND the
# surname is a near-exact hit, accept a weaker overall name score. This recovers
# apostrophe/token quirks (canonical "Ngal'ayel"->"ngalayel" vs WS "Ngal Ayel") while
# the surname gate blocks same-dob-different-person coincidences.
WS_NAME_MIN_DOB_NAT = 60
WS_SURNAME_MIN = 85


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


# ─── PHASE 3: WHOSCORED → MAP ONTO CANONICAL ────────────

def _ws_name_score(canon_norm: str, ws: dict) -> float:
    """Best name agreement between a canonical (normalized) name and a WS profile,
    trying both name_ws and full_name_ws, token_sort OR token_set (set covers the
    middle names WS often carries). Mirrors the scraper's accepted-match logic."""
    best = 0.0
    for cand in (ws["norm_name"], ws["norm_full"]):
        if not cand:
            continue
        best = max(best, fuzz.token_sort_ratio(canon_norm, cand),
                   fuzz.token_set_ratio(canon_norm, cand))
    return best


def _ws_surname_score(canon_norm: str, ws: dict) -> float:
    """Similarity of the LAST name token only — the strongest identity discriminator,
    used to back the lenient dob+nationality path."""
    ct = canon_norm.split()
    if not ct:
        return 0.0
    cl, best = ct[-1], 0.0
    for cand in (ws["norm_name"], ws["norm_full"]):
        toks = cand.split()
        if toks:
            best = max(best, fuzz.ratio(cl, toks[-1]))
    return best


def _load_ws_profiles() -> list[dict]:
    rows = supabase.table("wc_raw_whoscored_player_profiles").select(
        "player_id_ws,name_ws,full_name_ws,team_name_ws,dob_ws,nationality_ws"
    ).execute().data or []
    for r in rows:
        r["norm_name"] = normalize_name(r.get("name_ws") or "")
        r["norm_full"] = normalize_name(r.get("full_name_ws") or "")
    return rows


def _load_finals() -> list[dict]:
    return supabase.table("wc_players").select(
        "lens_wc_player_id,full_name,normalized_name,date_of_birth,nationality"
    ).is_("deleted_at", "null").execute().data or []


def _nat_agrees(ws: dict, f: dict) -> bool:
    if not ws.get("nationality_ws") or not f.get("nationality"):
        return False
    return normalize_name(ws["nationality_ws"]) == normalize_name(f["nationality"])


def resolve_players_ws() -> dict[str, int]:
    """Map WhoScored profiles onto the canonical finals players.

    Pass A (dob-anchored): join canonical date_of_birth == dob_ws, then CONFIRM by
        name (>= WS_NAME_MIN_DOB). The inverse of the dob-audit we trust.
    Pass B (name fallback): for finals not matched in A (null dob / providers
        disagree on dob), match by a strong name score (>= WS_NAME_MIN_FALLBACK);
        nationality breaks near-ties but is never required.
    Global greedy assignment guarantees each player_id_ws is claimed by at most one
        canonical player (dob-anchored wins over name-anchored; higher score wins).
    Writes: wc_player_external_ids(provider='whoscored'), wc_players.club_team
        (from team_name_ws), wc_player_aliases(source='whoscored'). Idempotent."""
    finals = _load_finals()
    ws_list = _load_ws_profiles()
    dob_index: dict[str, list] = defaultdict(list)
    for w in ws_list:
        if w["dob_ws"]:
            dob_index[w["dob_ws"]].append(w)

    # best proposal per canonical player: (anchor_rank, score, ws). anchor 0=dob, 1=name.
    proposals: dict[str, tuple[int, float, dict]] = {}
    for f in finals:
        cnorm = f["normalized_name"]
        lens = f["lens_wc_player_id"]

        # Pass A — dob anchored
        cands = dob_index.get(f["date_of_birth"]) if f["date_of_birth"] else None
        if cands:
            best = max(cands, key=lambda w: _ws_name_score(cnorm, w))
            s = _ws_name_score(cnorm, best)
            if s >= WS_NAME_MIN_DOB or (
                s >= WS_NAME_MIN_DOB_NAT and _nat_agrees(best, f)
                and _ws_surname_score(cnorm, best) >= WS_SURNAME_MIN):
                proposals[lens] = (0, s, best)
                continue

        # Pass B — name fallback (no dob corroboration -> stricter)
        scored = sorted(((_ws_name_score(cnorm, w), w) for w in ws_list),
                        key=lambda x: x[0], reverse=True)
        if scored and scored[0][0] >= WS_NAME_MIN_FALLBACK:
            s, w = scored[0]
            near = [(sc, ww) for sc, ww in scored if sc >= s - 1.0]
            if len(near) > 1:                          # nationality breaks near-ties
                nat = [(sc, ww) for sc, ww in near if _nat_agrees(ww, f)]
                if nat:
                    s, w = nat[0]
            proposals[lens] = (1, s, w)

    # Greedy assignment: most-confident first, one canonical per ws id.
    by_lens = {f["lens_wc_player_id"]: f for f in finals}
    ordered = sorted(proposals.items(), key=lambda kv: (kv[1][0], -kv[1][1]))
    assignment: dict[str, dict] = {}     # lens -> ws
    taken: dict[str, str] = {}           # ws_id -> lens
    conflicts = 0
    for lens, (anchor, score, w) in ordered:
        wid = w["player_id_ws"]
        if wid in taken:
            conflicts += 1
            logger.warning(f"  conflict: WS {wid} ({w['name_ws']}) wanted by "
                           f"{by_lens[lens]['full_name']} but already taken - skipped")
            continue
        taken[wid] = lens
        assignment[lens] = w
        if anchor == 1:                  # log every name-fallback for eyeballing
            logger.info(f"  name-fallback: {by_lens[lens]['full_name']} -> WS {wid} "
                        f"'{w['name_ws']}' club={w['team_name_ws'] or '-'} "
                        f"dob_ws={w['dob_ws']} score={score:.0f}")

    now = _now_iso()
    ext_rows, club_updates, alias_rows = [], 0, []
    for lens, w in assignment.items():
        club = (w["team_name_ws"] or "").strip() or None
        ext_rows.append({
            "lens_wc_player_id": lens, "provider": "whoscored",
            "external_id": w["player_id_ws"], "provider_player_name": w["name_ws"],
            "provider_team_name": club, "last_synced": now,
        })
        supabase.table("wc_players").update({"club_team": club, "updated_at": now}).eq(
            "lens_wc_player_id", lens).execute()
        club_updates += 1
        canon_norm = by_lens[lens]["normalized_name"]
        for alias in {w["name_ws"], w["full_name_ws"]}:
            if alias and normalize_name(alias) != canon_norm:
                alias_rows.append({"lens_wc_player_id": lens, "alias": alias,
                                   "source": "whoscored"})

    for i in range(0, len(ext_rows), 500):
        supabase.table("wc_player_external_ids").upsert(
            ext_rows[i:i + 500], on_conflict="provider,external_id").execute()

    # Aliases are owned entirely by this phase -> wipe + rebuild (idempotent; the
    # table has no natural unique key to upsert on).
    supabase.table("wc_player_aliases").delete().eq("source", "whoscored").execute()
    for i in range(0, len(alias_rows), 500):
        if alias_rows[i:i + 500]:
            supabase.table("wc_player_aliases").insert(alias_rows[i:i + 500]).execute()

    matched = len(assignment)
    logger.info(f"WhoScored: {matched}/{len(finals)} finals mapped "
                f"({len(finals) - matched} unmatched, {conflicts} conflicts); "
                f"{club_updates} club_team set, {len(alias_rows)} aliases")
    return {"matched": matched, "unmatched": len(finals) - matched, "conflicts": conflicts}


def phase_whoscored() -> None:
    """Phase 3 — WhoScored → map onto canonical."""
    logger.info("-" * 50)
    logger.info("PHASE 3 - WhoScored -> map onto canonical")
    resolve_players_ws()


# ─── VALIDATION (read-only health check) ────────────────

def _fetch_all(table: str, columns: str, eq: dict | None = None,
               is_null: list[str] | None = None) -> list[dict]:
    """Page through a table 1000 rows at a time (supabase caps a select at 1000).
    MUST order by a stable unique column or .range() boundaries shift between pages
    and rows get duplicated/dropped. Callers put a unique column first in `columns`."""
    order_col = columns.split(",")[0].strip()
    rows, start, step = [], 0, 1000
    while True:
        q = supabase.table(table).select(columns).order(order_col)
        for k, v in (eq or {}).items():
            q = q.eq(k, v)
        for k in (is_null or []):
            q = q.is_(k, "null")
        data = q.range(start, start + step - 1).execute().data or []
        rows.extend(data)
        if len(data) < step:
            return rows
        start += step


def validate() -> bool:
    """Assert the canonical invariants. Read-only; safe to run anytime. ASCII-only
    log lines (the Windows cp1252 console can't encode many unicode chars)."""
    logger.info("-" * 50)
    logger.info("VALIDATION")
    ok = True

    def check(name: str, cond: bool, detail: str = "") -> None:
        nonlocal ok
        if not cond:
            ok = False
        logger.info(f"  [{'PASS' if cond else 'FAIL'}] {name}"
                    f"{(' - ' + detail) if detail else ''}")

    groups = _fetch_all("wc_groups", "group_label")
    teams = _fetch_all("wc_teams", "lens_wc_team_id,wc_group_id,fifa_code")
    team_ext = _fetch_all("wc_team_external_ids", "external_id", eq={"provider": "transfermarkt"})
    players = _fetch_all("wc_players", "lens_wc_player_id,lens_wc_team_id,nationality",
                         is_null=["deleted_at"])
    p_tm = _fetch_all("wc_player_external_ids", "external_id", eq={"provider": "transfermarkt"})
    p_ws = _fetch_all("wc_player_external_ids", "external_id,lens_wc_player_id",
                      eq={"provider": "whoscored"})
    snap = _fetch_all("wc_raw_transfermarkt_squad", "player_id_tm")

    n = len(players)
    gc = Counter(t["wc_group_id"] for t in teams)
    tc = Counter(p["lens_wc_team_id"] for p in players)
    off = {k: v for k, v in tc.items() if not 25 <= v <= 26}
    ws_ids = [r["external_id"] for r in p_ws]
    ws_lens = [r["lens_wc_player_id"] for r in p_ws]
    snap_ids = {s["player_id_tm"] for s in snap}
    tm_ext_ids = {r["external_id"] for r in p_tm}

    check("12 groups", len(groups) == 12, str(len(groups)))
    check("48 teams", len(teams) == 48, str(len(teams)))
    check("every team has a group", all(t["wc_group_id"] for t in teams))
    check("every group has exactly 4 teams", len(gc) == 12 and all(v == 4 for v in gc.values()))
    check("48 team external ids (tm)", len(team_ext) == 48, str(len(team_ext)))

    check("active players == snapshot size", n == len(snap), f"{n} vs {len(snap)}")
    check("tm external ids == active players", len(p_tm) == n, f"{len(p_tm)} vs {n}")
    check("every active player team-linked", all(p["lens_wc_team_id"] for p in players))
    check("every active player has nationality", all(p["nationality"] for p in players))
    check("every team has 25-26 players", len(tc) == 48 and not off, f"off-size={len(off)}")
    check("snapshot is subset of canonical (no missing finals)", snap_ids <= tm_ext_ids,
          f"missing={len(snap_ids - tm_ext_ids)}")

    check("no whoscored id double-claimed", len(ws_ids) == len(set(ws_ids)),
          f"{len(ws_ids) - len(set(ws_ids))} dup")
    check("each player has <=1 whoscored map", len(ws_lens) == len(set(ws_lens)))
    logger.info(f"  WhoScored coverage: {len(p_ws)}/{n}")

    logger.info(f"VALIDATION {'PASSED' if ok else 'FAILED'}")
    return ok


# ─── MAIN ───────────────────────────────────────────────

def main(phase: str = "all"):
    logger.info("=" * 60)
    logger.info("  WC 2026 RESOLVER")
    logger.info("=" * 60)

    if phase == "validate":            # read-only; no writes
        validate()
        return

    # Teams always run first: cheap, idempotent, and players need the verein→lens map.
    team_map = phase_teams()

    if phase in ("players", "whoscored", "all"):
        phase_players(team_map)        # canonical players must exist before WS maps on
    if phase in ("whoscored", "all"):
        phase_whoscored()
    if phase == "all":
        validate()                     # auto-check invariants after a full run

    logger.info("DONE")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="WC 2026 Resolver")
    parser.add_argument("--phase", choices=["teams", "players", "whoscored", "all", "validate"],
                        default="all", help="Which phase(s) to run")
    args = parser.parse_args()
    main(phase=args.phase)
