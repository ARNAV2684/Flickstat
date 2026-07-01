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


# ─── PHASE 4: BSD → CANONICAL (teams + players bridge) ──

import re

# BSD-name → canonical: fuzzier than WhoScored since we have no dob to anchor.
# Squad is small (~26 per nation) so candidate space is narrow; threshold can
# afford to be permissive. Lower bound matches the WS surname gate.
BSD_NAME_MIN = 85
# Surname-anchored fallback: BSD often ships "A. Maamar" while canonical has
# "Achraf Maamar" — a token_sort score in the 60-80s. Strip the initials, match
# the surname alone against canonical last_name. Stricter threshold (no
# first-name corroboration) AND must be a UNIQUE-surname hit within the squad.
BSD_SURNAME_MIN = 90
_INITIALS_RE = re.compile(r"^((?:[A-Z]\.\s*)+)(.+)$")

# Editorial overrides for BSD names the fuzzy matcher can't disambiguate
# (mononyms / nicknames). Keys are normalize_name'd BSD names; values are the
# canonical wc_players.full_name (also normalised before lookup). Mirrors the
# WhoScored _ws_overrides.json convention — small, hand-verified, additive.
_BSD_ALIASES: dict[str, str] = {
    "bono": "Yassine Bounou",   # Morocco GK
}

# BSD TEAM-name aliases — provider names that don't normalize to the canonical
# country. Keys/values are re-normalized at runtime. Mirrors _WS_TEAM_ALIASES.
_BSD_TEAM_ALIASES: dict[str, str] = {
    "Cabo Verde": "Cape Verde",
    "Côte d'Ivoire": "Ivory Coast",
}


def _bsd_surname(name: str) -> str | None:
    """Extract surname when the BSD name looks like '<initials> <surname>'.
    Returns None for full-name strings (no initial pattern at the start)."""
    m = _INITIALS_RE.match(name.strip())
    return m.group(2).strip() if m else None


def resolve_teams_bsd() -> dict[int, str]:
    """Map every BSD team_id seen in `wc_raw_bsd_matches` to canonical
    `lens_wc_team_id` by normalized country name. Writes
    `wc_team_external_ids(provider='bsd')`. Returns {bsd_team_id: lens_wc_team_id}.
    """
    # Existing canonical teams + already-bridged BSD ids.
    teams = supabase.table("wc_teams").select(
        "lens_wc_team_id,country_name,normalized_name").execute().data or []
    by_norm = {t["normalized_name"]: t["lens_wc_team_id"] for t in teams}

    existing = supabase.table("wc_team_external_ids").select(
        "external_id,lens_wc_team_id").eq("provider", "bsd").execute().data or []
    bridged: dict[int, str] = {}
    for r in existing:
        try:
            bridged[int(r["external_id"])] = r["lens_wc_team_id"]
        except (TypeError, ValueError):
            pass

    # All (bsd_team_id, name) pairs from BSD matches.
    raws = supabase.table("wc_raw_bsd_matches").select(
        "home_team_id,home_team,away_team_id,away_team").execute().data or []
    candidates: dict[int, str] = {}
    for r in raws:
        for tid, name in (
            (r.get("home_team_id"), r.get("home_team")),
            (r.get("away_team_id"), r.get("away_team")),
        ):
            if tid is not None and name and tid not in candidates:
                candidates[tid] = name

    out: dict[int, str] = dict(bridged)
    new_rows: list[dict] = []
    unmatched: list[tuple[int, str]] = []
    for bsd_tid, name in candidates.items():
        if bsd_tid in bridged:
            continue
        lens = by_norm.get(normalize_name(name))
        if lens is None:
            # Explicit alias (e.g. "Cabo Verde" → Cape Verde,
            # "Côte d'Ivoire" → Ivory Coast) before the fuzzy fallback.
            for raw, canon in _BSD_TEAM_ALIASES.items():
                if normalize_name(name) == normalize_name(raw):
                    lens = by_norm.get(normalize_name(canon))
                    break
        if lens is None:
            # Light fuzz fallback for cases like "USA" vs "United States" (rare —
            # the BSD team name is generally the official short country name).
            best, best_score = None, 0
            for norm, lid in by_norm.items():
                s = max(fuzz.token_sort_ratio(normalize_name(name), norm),
                        fuzz.partial_ratio(normalize_name(name), norm))
                if s > best_score:
                    best, best_score = lid, s
            if best_score >= 90:
                lens = best
        if lens is None:
            unmatched.append((bsd_tid, name))
            continue
        out[bsd_tid] = lens
        new_rows.append({
            "lens_wc_team_id": lens,
            "provider": "bsd",
            "external_id": str(bsd_tid),
            "provider_name": name,
        })

    if new_rows:
        supabase.table("wc_team_external_ids").upsert(
            new_rows, on_conflict="provider,external_id").execute()

    logger.info(
        f"BSD teams: {len(out)} bridged "
        f"(+{len(new_rows)} new; {len(unmatched)} unmatched)"
    )
    for tid, name in unmatched:
        logger.warning(f"  unmatched BSD team {tid}: {name!r}")
    return out


def resolve_players_bsd(team_map: dict[int, str]) -> dict:
    """Map every (bsd_team_id, bsd_player_id, name) row in wc_raw_bsd_lineups
    to canonical lens_wc_player_id by fuzzy name match within the resolved
    team's squad. Writes wc_player_external_ids(provider='bsd'). Idempotent.

    Strategy:
    - Normalize the lineup name + candidate name (accent-fold + lowercase).
    - rapidfuzz token_sort + partial; accept the best candidate if its score
      clears BSD_NAME_MIN.
    - Greedy assignment: same bsd_player_id may appear across many matches —
      keep ONE row per bsd_player_id (skip subsequent collisions).
    """
    # Existing bridges (skip already-mapped player ids). Paginated — this table
    # is already past Supabase's 1000-row default cap (2,400+ bsd bridges), so an
    # unpaginated select was silently dropping rows past row 1000 and causing
    # already-mapped players to look unmapped (wasted re-matching work, not data
    # loss, but still wrong bookkeeping).
    existing = _fetch_all(
        "wc_player_external_ids", "id,external_id", eq={"provider": "bsd"})
    already_mapped = {r["external_id"] for r in existing}

    # Canonical players grouped by team for narrow candidate spaces. Paginated —
    # wc_players is ~1,248 rows (past the 1000-row cap from the start of the
    # tournament), so an unpaginated select was silently missing ~248 players as
    # match candidates, causing real BSD lineup entries to go unmatched.
    players = _fetch_all(
        "wc_players",
        "lens_wc_player_id,full_name,normalized_name,last_name,lens_wc_team_id",
        is_null=["deleted_at"],
    )
    by_team: dict[str, list[dict]] = defaultdict(list)
    for p in players:
        if p.get("lens_wc_team_id"):
            by_team[p["lens_wc_team_id"]].append(p)

    # Aliases for the mononym/nickname fallback ("Bono" → Yassine Bounou).
    # Paginated defensively — under 1000 rows today but will grow.
    aliases = _fetch_all("wc_player_aliases", "id,lens_wc_player_id,alias")
    by_lens_to_aliases: dict[str, list[str]] = defaultdict(list)
    for a in aliases:
        by_lens_to_aliases[a["lens_wc_player_id"]].append(normalize_name(a["alias"]))

    # All BSD lineup rows (deduplicated by bsd_player_id — first seen wins).
    # Paginated — this table is ~9,800 rows (nearly 10x the 1000-row cap), so an
    # unpaginated select was silently working from only the first ~1,000 rows,
    # missing the large majority of lineup entries every single run.
    lineups = _fetch_all(
        "wc_raw_bsd_lineups", "bsd_lineup_id,bsd_player_id,bsd_team_id,name")
    seen: dict[int, dict] = {}
    for r in lineups:
        pid = r.get("bsd_player_id")
        if pid is None or pid in seen:
            continue
        seen[pid] = r

    new_rows: list[dict] = []
    matched = unmatched = no_team = 0
    weak: list[tuple[int, str, int]] = []
    for pid, r in seen.items():
        if str(pid) in already_mapped:
            matched += 1
            continue
        lens_team = team_map.get(r["bsd_team_id"]) if r.get("bsd_team_id") else None
        if lens_team is None:
            no_team += 1
            continue
        cands = by_team.get(lens_team, [])
        if not cands:
            no_team += 1
            continue
        bsd_norm = normalize_name(r.get("name") or "")
        # Editorial override (mononyms / nicknames) before fuzzy.
        if bsd_norm in _BSD_ALIASES:
            target_norm = normalize_name(_BSD_ALIASES[bsd_norm])
            hits = [c for c in cands if c["normalized_name"] == target_norm]
            if len(hits) == 1:
                best, best_score = hits[0], 100
                new_rows.append({
                    "lens_wc_player_id": best["lens_wc_player_id"],
                    "provider": "bsd",
                    "external_id": str(pid),
                    "provider_player_name": r.get("name"),
                    "provider_team_name": None,
                })
                matched += 1
                continue
        best, best_score = None, 0
        for c in cands:
            s = max(
                fuzz.token_sort_ratio(bsd_norm, c["normalized_name"]),
                fuzz.partial_ratio(bsd_norm, c["normalized_name"]),
            )
            if s > best_score:
                best, best_score = c, s
        if best is None or best_score < BSD_NAME_MIN:
            # Fallback 1 — surname-anchored. "A. Maamar" → "Maamar" vs last_name.
            # Must be a UNIQUE-surname hit in the squad to avoid claiming the
            # wrong player when two surnames share the same root.
            surname = _bsd_surname(r.get("name") or "")
            if surname:
                surname_n = normalize_name(surname)
                hits = []
                for c in cands:
                    last_n = normalize_name(c.get("last_name") or "")
                    if not last_n:
                        continue
                    s = max(
                        fuzz.token_sort_ratio(surname_n, last_n),
                        fuzz.partial_ratio(surname_n, last_n),
                    )
                    if s >= BSD_SURNAME_MIN:
                        hits.append((c, s))
                if len(hits) == 1:
                    best, best_score = hits[0]
            # Fallback 2 — alias check (mononym / nickname). "Bono" → Bounou.
            if best is None or best_score < BSD_NAME_MIN:
                bsd_n = normalize_name(r.get("name") or "")
                alias_hits = [
                    c for c in cands
                    if bsd_n in by_lens_to_aliases.get(c["lens_wc_player_id"], [])
                ]
                if len(alias_hits) == 1:
                    best, best_score = alias_hits[0], 100
        if best is None or best_score < BSD_NAME_MIN:
            unmatched += 1
            weak.append((pid, r.get("name") or "", best_score))
            continue
        new_rows.append({
            "lens_wc_player_id": best["lens_wc_player_id"],
            "provider": "bsd",
            "external_id": str(pid),
            "provider_player_name": r.get("name"),
            "provider_team_name": None,
        })
        matched += 1

    if new_rows:
        for i in range(0, len(new_rows), 500):
            supabase.table("wc_player_external_ids").upsert(
                new_rows[i:i + 500], on_conflict="provider,external_id").execute()

    logger.info(
        f"BSD players: {matched} bridged (+{len(new_rows)} new), "
        f"{unmatched} unmatched, {no_team} skipped (team not resolved or no squad)"
    )
    for pid, name, score in weak[:10]:
        logger.warning(f"  unmatched BSD player {pid} ({name!r}): best score {score}")
    if len(weak) > 10:
        logger.warning(f"  ... and {len(weak)-10} more unmatched")
    return {"matched": matched, "new": len(new_rows), "unmatched": unmatched, "no_team": no_team}


def phase_bsd() -> None:
    """Phase 4 — BSD → map onto canonical (teams + players)."""
    logger.info("-" * 50)
    logger.info("PHASE 4 - BSD -> map onto canonical")
    team_map = resolve_teams_bsd()
    resolve_players_bsd(team_map)


# ─── PHASE 5: WHOSCORED MATCH → CANONICAL wc_matches BRIDGE ──
# Unlike the EPL match resolver (which CREATES canonical matches), wc_matches
# already exist (seeded from fixtures, carry bsd_event_id). We only need the
# mapping wc_match_external_ids(provider='whoscored') so the match page's
# pass-network / heatmap readers can resolve match_id_ws → lens_wc_match_id.
# Without this the WhoScored events are orphaned.

# WhoScored country name → canonical wc_teams.normalized_name, for the WS names
# that don't match after normalization (all others match exactly). Keyed on the
# RAW name (re-normalized at runtime so it tracks normalize_name's rules).
# NOTE "Cabo Verde": WhoScored renamed Cape Verde mid-tournament, so its events
# carry "Cabo Verde" while the canonical team is "Cape Verde" — without this
# alias the match bridge stores a stale name and team analytics drop Cape Verde.
_WS_TEAM_ALIASES = {
    "Republic of Korea": "South Korea",
    "Bosnia and Herzegovina": "Bosnia",
    "Cabo Verde": "Cape Verde",
}


def _resolve_ws_team(ws_name: str | None, by_norm: dict[str, str]) -> str | None:
    """WhoScored team name → lens_wc_team_id: exact normalized, then explicit
    alias, then a >=90 fuzzy fallback (mirrors resolve_teams_bsd)."""
    n = normalize_name(ws_name or "")
    if not n:
        return None
    if n in by_norm:
        return by_norm[n]
    for raw, canon in _WS_TEAM_ALIASES.items():
        if n == normalize_name(raw):
            return by_norm.get(normalize_name(canon))
    best, best_score = None, 0
    for norm, lid in by_norm.items():
        s = max(fuzz.token_sort_ratio(n, norm), fuzz.partial_ratio(n, norm))
        if s > best_score:
            best, best_score = lid, s
    return best if best_score >= 90 else None


def resolve_matches_whoscored() -> dict:
    """Bridge WhoScored match ids → canonical wc_matches via the (home, away)
    team PAIR. Each WC group pairing is unique, so the unordered team-id pair is
    an unambiguous key (knockout matches still carry slot labels / null team ids,
    so they're naturally excluded). Idempotent (upsert on provider,external_id)."""
    teams = supabase.table("wc_teams").select(
        "lens_wc_team_id,normalized_name").execute().data or []
    by_norm = {t["normalized_name"]: t["lens_wc_team_id"] for t in teams}

    matches = supabase.table("wc_matches").select(
        "lens_wc_match_id,home_team_id,away_team_id").execute().data or []
    by_pair: dict[frozenset, str] = {}
    for m in matches:
        h, a = m.get("home_team_id"), m.get("away_team_id")
        if h and a:
            by_pair[frozenset((h, a))] = m["lens_wc_match_id"]

    ws_matches = supabase.table("wc_raw_whoscored_matches").select(
        "whoscored_match_id,home_team,away_team").execute().data or []

    new_rows: list[dict] = []
    unmatched: list[tuple] = []
    for w in ws_matches:
        ext_id = str(w["whoscored_match_id"])
        hid = _resolve_ws_team(w.get("home_team"), by_norm)
        aid = _resolve_ws_team(w.get("away_team"), by_norm)
        if not hid or not aid:
            unmatched.append((ext_id, w.get("home_team"), w.get("away_team"), "team"))
            continue
        lens = by_pair.get(frozenset((hid, aid)))
        if not lens:
            unmatched.append((ext_id, w.get("home_team"), w.get("away_team"), "fixture"))
            continue
        new_rows.append({
            "lens_wc_match_id": lens,
            "provider": "whoscored",
            "external_id": ext_id,
            "provider_home": w.get("home_team"),
            "provider_away": w.get("away_team"),
        })

    for i in range(0, len(new_rows), 500):
        supabase.table("wc_match_external_ids").upsert(
            new_rows[i:i + 500], on_conflict="provider,external_id").execute()

    logger.info(f"WhoScored matches: {len(new_rows)} bridged, {len(unmatched)} unmatched")
    for ext_id, h, a, why in unmatched[:10]:
        logger.warning(f"  unmatched WS match {ext_id} ({h} vs {a}): {why}")
    return {"matched": len(new_rows), "unmatched": len(unmatched)}


def phase_matches() -> None:
    """Phase 5 — WhoScored match-id → canonical wc_matches bridge."""
    logger.info("-" * 50)
    logger.info("PHASE 5 - WhoScored -> canonical matches")
    resolve_matches_whoscored()


def resolve_players_whoscored_lineups() -> dict:
    """Bridge WhoScored lineup players that the profile-based Phase 3 missed.

    Phase 3 maps WhoScored *profiles* (scraped pre-kickoff by name search) onto
    canonical players. Players with no scraped profile — late call-ups, fringe
    squad members, backup keepers — therefore stay unmapped, and once they feature
    in a match their events/lineups show up as "Unknown" on the match page.

    They ARE in the canonical squad, though, so we bridge them by their match-day
    SHIRT NUMBER: jersey numbers are unique within a national squad, and the
    match's own team mapping (wc_match_external_ids.provider_home/away →
    wc_matches.home/away_team_id) resolves the nation without relying on team-name
    spelling (WhoScored "Republic of Korea" vs canonical naming). Only UNIQUE
    (team, shirt) matches are bridged; ambiguous/missing ones are left for the
    name-based fallback. Idempotent — skips player_id_ws already bridged.
    """
    existing = {r["external_id"] for r in _fetch_all(
        "wc_player_external_ids", "external_id,provider", eq={"provider": "whoscored"})}

    mx = _fetch_all("wc_match_external_ids",
                    "external_id,lens_wc_match_id,provider_home,provider_away",
                    eq={"provider": "whoscored"})
    matches = {m["lens_wc_match_id"]: m for m in _fetch_all(
        "wc_matches", "lens_wc_match_id,home_team_id,away_team_id")}
    match_team: dict[str, dict] = {}
    for x in mx:
        m = matches.get(x["lens_wc_match_id"])
        if m:
            match_team[x["external_id"]] = {**x, **m}

    # Canonical squad index: (lens_wc_team_id, shirt) → [players]; >1 ⇒ ambiguous.
    squad: dict[tuple, list] = {}
    for p in _fetch_all("wc_players",
                        "lens_wc_player_id,lens_wc_team_id,shirt_number,full_name",
                        is_null=["deleted_at"]):
        if p.get("lens_wc_team_id") is None or p.get("shirt_number") is None:
            continue
        squad.setdefault((p["lens_wc_team_id"], p["shirt_number"]), []).append(p)

    lineups = _fetch_all(
        "wc_raw_whoscored_lineups",
        "whoscored_lineup_id,match_id_ws,player_id_ws,team_name_ws,shirt_number")

    seen: set[str] = set()
    new_rows: list[dict] = []
    for ln in lineups:
        pid = ln.get("player_id_ws")
        if not pid or pid in existing or pid in seen or ln.get("shirt_number") is None:
            continue
        mt = match_team.get(ln.get("match_id_ws"))
        if not mt:
            continue
        team_id = (mt["home_team_id"] if ln.get("team_name_ws") == mt.get("provider_home")
                   else mt["away_team_id"])
        cands = squad.get((team_id, ln["shirt_number"]))
        if not cands or len(cands) != 1:
            continue
        p = cands[0]
        seen.add(pid)
        new_rows.append({
            "provider": "whoscored",
            "external_id": pid,
            "lens_wc_player_id": p["lens_wc_player_id"],
            "provider_player_name": p["full_name"],
            "provider_team_name": ln.get("team_name_ws"),
            "last_synced": _now_iso(),
        })

    for i in range(0, len(new_rows), 500):
        supabase.table("wc_player_external_ids").upsert(
            new_rows[i:i + 500], on_conflict="provider,external_id").execute()
    logger.info(f"WhoScored lineup players: {len(new_rows)} newly bridged by shirt")
    return {"bridged": len(new_rows)}


def phase_lineups() -> None:
    """Phase 6 — bridge WhoScored lineup players the profile match missed (by shirt)."""
    logger.info("-" * 50)
    logger.info("PHASE 6 - WhoScored lineup players -> canonical (by shirt)")
    resolve_players_whoscored_lineups()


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

    if phase in ("players", "whoscored", "bsd", "all"):
        phase_players(team_map)        # canonical players must exist before WS/BSD map on
    if phase in ("whoscored", "all"):
        phase_whoscored()
    if phase in ("bsd", "all"):
        phase_bsd()                    # canonical players must exist (Phase 2) first
    if phase in ("matches", "all"):
        phase_matches()                # WhoScored match-id → wc_matches bridge
    if phase in ("matches", "lineups", "all"):
        phase_lineups()                # WhoScored lineup players → canonical (by shirt)
    if phase == "all":
        validate()                     # auto-check invariants after a full run

    logger.info("DONE")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="WC 2026 Resolver")
    parser.add_argument("--phase",
                        choices=["teams", "players", "whoscored", "bsd", "matches",
                                 "lineups", "all", "validate"],
                        default="all", help="Which phase(s) to run")
    args = parser.parse_args()
    main(phase=args.phase)
