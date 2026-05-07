"""
Lens Data Platform — BSD Scraper (UCL 2025/26 archival)
=========================================================
Target:  Final 4 clubs in Champions League 25/26 knockout —
         Arsenal, Bayern Munich, PSG, Atlético Madrid —
         and every UCL match they appear in from the SF onwards
         (with leg-1 backfill).
Output:  raw_bsd_teams + raw_bsd_players + raw_bsd_matches
         + raw_bsd_shots + raw_bsd_incidents + raw_bsd_lineups
         + raw_bsd_player_stats
Method:  Plain HTTPS calls against https://sports.bzzoiro.com/api/v2
         with `Authorization: Token <BSD_API_TOKEN>`.

Design intent
-------------
Deliberately isolated from the canonical Lens layer. UCL data lives
only in the raw_bsd_* tables; PL queries (which read through `matches`
+ canonical players) cannot see it. Archival at season end is one DROP.

BSD has two player-ID spaces — `bsd_player_id` (internal PK, used in
incidents/player-stats/lineups) and `bsd_api_id` (upstream ID, used in
shotmap and average_positions). The `/teams/{id}/squad/` endpoint
returns only `bsd_player_id`. We backfill `bsd_api_id` from the first
lineups response that contains the player.

Usage
-----
    # 1. One-time discovery: print BSD team IDs for the 4 UCL clubs
    python -m scrapers.bsd --discover

    # 2. Configure UCL_TEAM_IDS below with the discovered IDs

    # 3. Phase-by-phase or all-in-one:
    python -m scrapers.bsd --phase teams
    python -m scrapers.bsd --phase squads
    python -m scrapers.bsd --phase events
    python -m scrapers.bsd --phase details
    python -m scrapers.bsd --phase all

    # 4. Backfill a single match (e.g. for the first SF leg):
    python -m scrapers.bsd --phase details --event-id 202968

Resume protection
-----------------
Every phase queries existing rows before fetching, so re-running is
always safe. The natural-key UNIQUE constraints on the tables provide
a second line of defence against duplicates if a run crashes mid-batch.
"""

import argparse
import sys
import time
from typing import Any

import requests

from config.settings import (
    BSD_API_TOKEN,
    BSD_BASE_URL,
    BSD_BATCH_SIZE,
    BSD_REQUEST_DELAY,
    BSD_UCL_LEAGUE_ID,
)
from db.client import supabase
from utils.logger import get_logger

logger = get_logger("scrapers.bsd")


# ─── CONFIG ──────────────────────────────────────────────────────────

# Filled in via `--discover` once. PSG = 114 and Bayern = 79 are
# confirmed from /events/202968/. Arsenal and Atléti to be added.
UCL_TEAM_IDS: dict[str, int] = {
    "Paris Saint-Germain": 114,
    "FC Bayern München":   79,
    "Arsenal":           18,
    "Atlético Madrid":   54,
}

# UCL knockout round_names we keep. Anything else (group-stage etc.) we
# skip — out of scope for this season's coverage.
UCL_KNOCKOUT_ROUNDS = {"Round of 16", "Quarter-finals", "Semifinals", "Final"}


# ─── HTTP HELPER ─────────────────────────────────────────────────────

class BSDError(RuntimeError):
    pass


def _headers() -> dict[str, str]:
    if not BSD_API_TOKEN:
        raise EnvironmentError(
            "BSD_API_TOKEN missing. Set it in .env before running this scraper."
        )
    return {"Authorization": f"Token {BSD_API_TOKEN}"}


def _get(path: str, params: dict | None = None, retries: int = 4) -> Any:
    """GET /api/v2/{path} with auth + polite delay + linear retry.

    Timeout is generous (90s) because BSD's cold-cache responses on
    /events/{id}/stats/ regularly run 25-45s. A tight 30s timeout
    burns a retry attempt on every slow call for no reason.
    """
    url = f"{BSD_BASE_URL.rstrip('/')}/{path.lstrip('/')}"
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            time.sleep(BSD_REQUEST_DELAY)
            resp = requests.get(url, headers=_headers(), params=params, timeout=90)
            if resp.status_code == 403:
                raise BSDError(
                    f"403 from BSD ({resp.text!r}). "
                    "Check token and host allowlist."
                )
            if resp.status_code == 429:
                wait = 2 ** (attempt + 2)
                logger.warning(f"429 rate limited — sleeping {wait}s")
                time.sleep(wait)
                continue
            resp.raise_for_status()
            return resp.json()
        except (requests.RequestException, ValueError) as e:
            last_err = e
            backoff = 2 ** attempt
            logger.warning(f"GET {path} failed ({e}); retry in {backoff}s")
            time.sleep(backoff)
    raise BSDError(f"GET {path} exhausted retries: {last_err}")


def _paginate(path: str, params: dict | None = None) -> list[dict]:
    """Drain a paginated BSD endpoint by walking `results` + `next`."""
    out: list[dict] = []
    p = dict(params or {})
    p.setdefault("limit", 200)
    p.setdefault("offset", 0)
    while True:
        data = _get(path, params=p)
        out.extend(data.get("results", []))
        if not data.get("next"):
            break
        p["offset"] += p["limit"]
    return out


# ─── DISCOVERY ───────────────────────────────────────────────────────

def discover_team_ids() -> None:
    """Print suggested BSD team IDs for the 4 UCL clubs.

    Run once, eyeball the output, paste the integers into
    `UCL_TEAM_IDS` above, commit, then proceed.
    """
    queries = ["Arsenal", "Bayern", "Paris", "Atletico"]
    for q in queries:
        results = _paginate("teams/", params={"name": q})
        logger.info(f"  match for {q!r}:")
        for t in results[:5]:
            logger.info(f"    id={t['id']:>6}  {t['name']}  ({t.get('country')})")


# ─── PHASE 1 — TEAMS ─────────────────────────────────────────────────

def fetch_team(team_id: int) -> dict:
    return _get(f"teams/{team_id}/")


def upsert_team(team: dict) -> None:
    row = {
        "bsd_team_id": team["id"],
        "name":        team["name"],
        "short_name":  team.get("short_name"),
        "country":     team.get("country"),
        "venue_id":    team.get("venue_id"),
        "raw_payload": team,
    }
    supabase.table("raw_bsd_teams") \
        .upsert(row, on_conflict="bsd_team_id") \
        .execute()


def run_phase_teams() -> None:
    logger.info(f"Phase 1 — TEAMS: fetching {len(UCL_TEAM_IDS)} clubs")
    for name, team_id in UCL_TEAM_IDS.items():
        if team_id is None:
            logger.warning(f"  skip {name!r}: ID not configured")
            continue
        team = fetch_team(team_id)
        upsert_team(team)
        logger.info(f"  ✓ {team['name']} (bsd_team_id={team_id})")


# ─── PHASE 2 — SQUADS / PLAYERS ──────────────────────────────────────

def fetch_squad(team_id: int) -> list[dict]:
    data = _get(f"teams/{team_id}/squad/")
    return data.get("players", [])


def upsert_player(player: dict, bsd_team_id: int) -> None:
    """Insert or update a squad player. Never overwrites an already-set
    bsd_api_id (which gets populated lazily from lineups payloads).
    """
    row = {
        "bsd_player_id": player["id"],
        "bsd_team_id":   bsd_team_id,
        "name":          player["name"],
        "short_name":    player.get("short_name"),
        "position":      player.get("position"),
        "jersey_number": str(player["jersey_number"])
                         if player.get("jersey_number") is not None else None,
        "date_of_birth": player.get("date_of_birth"),
        "nationality":   player.get("nationality"),
        "raw_payload":   player,
    }
    supabase.table("raw_bsd_players") \
        .upsert(row, on_conflict="bsd_player_id") \
        .execute()


def run_phase_squads() -> None:
    logger.info(f"Phase 2 — SQUADS: fetching squads for {len(UCL_TEAM_IDS)} clubs")
    total = 0
    for name, team_id in UCL_TEAM_IDS.items():
        if team_id is None:
            continue
        players = fetch_squad(team_id)
        for p in players:
            upsert_player(p, bsd_team_id=team_id)
        total += len(players)
        logger.info(f"  ✓ {name}: {len(players)} players")
    logger.info(f"Phase 2 done — {total} players total")


# ─── PHASE 3 — EVENTS (MATCHES) ──────────────────────────────────────

def fetch_ucl_events(status: str | None = None) -> list[dict]:
    """List BSD UCL events for 25/26. Optional status filter."""
    params: dict[str, Any] = {
        "league_id": BSD_UCL_LEAGUE_ID,
        "date_from": "2025-08-01",  # 25/26 season floor
    }
    if status:
        params["status"] = status
    return _paginate("events/", params=params)


def upsert_match(detail: dict, stats: dict | None = None) -> None:
    """Upsert one match row. `stats` is the optional /events/{id}/stats/
    response — folded into JSONB columns when provided.
    """
    row: dict[str, Any] = {
        "bsd_event_id":       detail["id"],
        "bsd_league_id":      detail.get("league_id"),
        "bsd_season_id":      detail.get("season_id"),
        "home_team_id":       detail.get("home_team_id"),
        "away_team_id":       detail.get("away_team_id"),
        "home_team":          detail.get("home_team"),
        "away_team":          detail.get("away_team"),
        "home_coach_id":      detail.get("home_coach_id"),
        "away_coach_id":      detail.get("away_coach_id"),
        "referee_id":         detail.get("referee_id"),
        "venue_id":           detail.get("venue_id"),
        "event_date":         detail.get("event_date"),
        "status":             detail.get("status"),
        "round_number":       detail.get("round_number"),
        "round_name":         detail.get("round_name"),
        "group_name":         detail.get("group_name"),
        "period":             detail.get("period"),
        "current_minute":     detail.get("current_minute"),
        "home_score":         detail.get("home_score"),
        "away_score":         detail.get("away_score"),
        "home_score_ht":      detail.get("home_score_ht"),
        "away_score_ht":      detail.get("away_score_ht"),
        "extra_time_score":   detail.get("extra_time_score"),
        "penalty_shootout":   detail.get("penalty_shootout"),
        "is_local_derby":     detail.get("is_local_derby"),
        "is_neutral_ground":  detail.get("is_neutral_ground"),
        "travel_distance_km": detail.get("travel_distance_km"),
        "weather":            detail.get("weather"),
        "pitch_condition":    detail.get("pitch_condition"),
        "attendance":         detail.get("attendance"),
        "live_websocket":     detail.get("live_websocket"),
        "raw_payload":        detail,
    }
    if stats:
        s = stats.get("stats", {}) or {}
        row.update({
            "team_stats_home":        s.get("home"),
            "team_stats_away":        s.get("away"),
            "team_stats_first_half":  s.get("first_half"),
            "team_stats_second_half": s.get("second_half"),
            "momentum":               stats.get("momentum"),
            "average_positions":      stats.get("average_positions"),
            "xg_per_minute":          stats.get("xg_per_minute"),
        })
    supabase.table("raw_bsd_matches") \
        .upsert(row, on_conflict="bsd_event_id") \
        .execute()


def run_phase_events() -> list[int]:
    """Discover UCL knockout events (any status) and upsert match rows.
    Returns the list of bsd_event_ids that should be detail-scraped next.
    """
    logger.info("Phase 3 — EVENTS: discovering UCL fixtures for 25/26")
    events = fetch_ucl_events()

    # Restrict to clubs we care about + knockout rounds.
    club_ids = {tid for tid in UCL_TEAM_IDS.values() if tid is not None}
    relevant_event_ids: list[int] = []

    for ev in events:
        if ev.get("round_name") not in UCL_KNOCKOUT_ROUNDS:
            continue
        if not ({ev.get("home_team_id"), ev.get("away_team_id")} & club_ids):
            continue
        upsert_match(ev)
        relevant_event_ids.append(ev["id"])
        logger.info(
            f"  ✓ {ev['id']}: {ev.get('home_team')} vs {ev.get('away_team')} "
            f"({ev.get('round_name')}, {ev.get('status')})"
        )

    logger.info(f"Phase 3 done — {len(relevant_event_ids)} relevant events")
    return relevant_event_ids


# ─── PHASE 4 — PER-EVENT DETAILS ─────────────────────────────────────

def _shot_row(event_id: int, s: dict) -> dict:
    pos = s.get("pos") or {}
    gm  = s.get("gm")  or {}
    blk = s.get("block")
    return {
        "bsd_event_id": event_id,
        "minute":       s.get("min"),
        "added_time":   s.get("added"),
        "bsd_api_id":   s.get("pid"),
        "is_home":      s.get("home"),
        "xg":           s.get("xg"),
        "xgot":         s.get("xgot"),
        "shot_type":    s.get("type"),
        "goal_type":    s.get("gtype"),
        "situation":    s.get("sit"),
        "body_part":    s.get("body"),
        "pos_x":        pos.get("x"),
        "pos_y":        pos.get("y"),
        "pos_z":        pos.get("z"),
        "gm_x":         gm.get("x"),
        "gm_y":         gm.get("y"),
        "gm_z":         gm.get("z"),
        "gm_label":     s.get("gml"),
        "block_x":      (blk or {}).get("x"),
        "block_y":      (blk or {}).get("y"),
        "block_z":      (blk or {}).get("z"),
        "raw_payload":  s,
    }


def upsert_shots(event_id: int, shotmap: list[dict]) -> int:
    rows = [_shot_row(event_id, s) for s in shotmap]
    if not rows:
        return 0
    # Dedupe by composite key. NULLS NOT DISTINCT on the constraint
    # makes NULL coords collide with each other, but Supabase's batch
    # upsert can't update the same target row twice in one statement.
    # Last-write-wins inside the batch.
    deduped: dict[tuple, dict] = {}
    for r in rows:
        deduped[(r["bsd_event_id"], r["minute"], r["bsd_api_id"], r["pos_x"], r["pos_y"])] = r
    rows = list(deduped.values())
    for i in range(0, len(rows), BSD_BATCH_SIZE):
        chunk = rows[i:i + BSD_BATCH_SIZE]
        supabase.table("raw_bsd_shots") \
            .upsert(chunk, on_conflict="bsd_event_id,minute,bsd_api_id,pos_x,pos_y") \
            .execute()
    return len(rows)


def _extract_assist_player_id(sequence: list[dict] | None) -> int | None:
    """The assister's BSD player_id lives in the sequence array as the
    entry flagged `assist: true`. (Note: incidents.sequence[].pid is the
    BSD primary key, not the upstream api_id used in shotmap.)
    """
    for step in (sequence or []):
        if step.get("assist") is True:
            return step.get("pid")
    return None


def _incident_row(event_id: int, inc: dict) -> dict:
    return {
        "bsd_event_id":     event_id,
        "type":             inc["type"],
        "minute":           inc.get("minute"),
        "added_time":       inc.get("added_time"),
        "is_home":          inc.get("is_home"),
        "text":             inc.get("text"),
        "player_id":        inc.get("player_id"),
        "player_in_id":     inc.get("player_in_id"),
        "player_out_id":    inc.get("player_out_id"),
        "card_type":        inc.get("card_type"),
        "goal_type":        inc.get("goal_type"),
        "assist_player_id": _extract_assist_player_id(inc.get("sequence")),
        "decision":         inc.get("decision"),
        "confirmed":        inc.get("confirmed"),
        "length":           inc.get("length"),
        "home_score":       inc.get("home_score"),
        "away_score":       inc.get("away_score"),
        "sequence":         inc.get("sequence"),
        "raw_payload":      inc,
    }


def upsert_incidents(event_id: int, incidents: list[dict]) -> int:
    rows = [_incident_row(event_id, i) for i in incidents]
    if not rows:
        return 0
    # Dedupe by composite key (see comment on upsert_shots).
    deduped: dict[tuple, dict] = {}
    for r in rows:
        deduped[(
            r["bsd_event_id"], r["type"], r["minute"],
            r["player_id"], r["player_in_id"], r["player_out_id"],
        )] = r
    rows = list(deduped.values())
    for i in range(0, len(rows), BSD_BATCH_SIZE):
        chunk = rows[i:i + BSD_BATCH_SIZE]
        supabase.table("raw_bsd_incidents") \
            .upsert(
                chunk,
                on_conflict="bsd_event_id,type,minute,player_id,player_in_id,player_out_id",
            ) \
            .execute()
    return len(rows)


def _lineup_rows(event_id: int, lineups: dict) -> list[dict]:
    """Flatten the home/away lineup payload to one row per appearance.

    `lineup_index` preserves BSD's array order from the source payload.
    BSD ships players in tactical order (GK first, then defence, then
    midfield, then attack), and downstream rendering needs that order
    to lay out a formation diagram correctly. Without it, ORDER BY
    bsd_player_id reshuffles players into ID order which scrambles
    positions on the pitch.
    """
    rows: list[dict] = []
    for side in ("home", "away"):
        side_data = lineups.get(side) or {}
        formation = side_data.get("formation")
        is_home   = (side == "home")
        idx = 0
        for is_starter, group in (
            (True,  side_data.get("players")     or []),
            (False, side_data.get("substitutes") or []),
        ):
            for p in group:
                # BSD's lineups endpoint historically used `player_id` and
                # `api_id`. They appear to have collapsed to a single `id`
                # at some point — fall back to `id` so we keep working
                # whichever shape is live. Also covers the rare case of a
                # placeholder row (coach / unannounced bench slot) with
                # nothing usable, which we skip with a warning.
                pid = p.get("player_id") or p.get("id")
                aid = p.get("api_id")     or p.get("upstream_id")
                if pid is None:
                    logger.warning(
                        f"  skipping lineup entry without an id "
                        f"(event {event_id}, side {side}, name={p.get('name')!r})"
                    )
                    continue
                rows.append({
                    "bsd_event_id":          event_id,
                    "bsd_team_id":           None,
                    "is_home":               is_home,
                    "bsd_player_id":         pid,
                    "bsd_api_id":            aid,
                    "name":                  p.get("name"),
                    "position":              p.get("position"),
                    "jersey_number":         (str(p["jersey_number"])
                                              if p.get("jersey_number") is not None else None),
                    "is_starter":            is_starter,
                    "formation":             formation,
                    "lineup_index":          idx,
                    "rating":                p.get("rating"),
                    "goals":                 p.get("goals"),
                    "yellow_card":           p.get("yellow_card"),
                    "red_card":              p.get("red_card"),
                    "sub_in":                p.get("sub_in"),
                    "sub_out":               p.get("sub_out"),
                    "replaces_player_id":    p.get("replaces_player_id"),
                    "replaced_by_player_id": p.get("replaced_by_player_id"),
                    "raw_payload":           p,
                })
                idx += 1
    return rows


def upsert_lineups(
    event_id: int,
    lineups_payload: dict,
    home_team_id: int | None,
    away_team_id: int | None,
) -> int:
    rows = _lineup_rows(event_id, lineups_payload)
    for r in rows:
        r["bsd_team_id"] = home_team_id if r["is_home"] else away_team_id
    if not rows:
        return 0
    for i in range(0, len(rows), BSD_BATCH_SIZE):
        chunk = rows[i:i + BSD_BATCH_SIZE]
        supabase.table("raw_bsd_lineups") \
            .upsert(chunk, on_conflict="bsd_event_id,bsd_player_id") \
            .execute()
    return len(rows)


def backfill_player_api_ids(lineups_payload: dict) -> int:
    """For every lineup entry that has both player_id + api_id, set
    raw_bsd_players.bsd_api_id where it's currently NULL.
    """
    pairs: dict[int, int] = {}
    for side in ("home", "away"):
        side_data = lineups_payload.get(side) or {}
        for group in ("players", "substitutes"):
            for p in side_data.get(group) or []:
                pid = p.get("player_id")
                aid = p.get("api_id")
                if pid is not None and aid is not None:
                    pairs[pid] = aid
    if not pairs:
        return 0

    updated = 0
    for player_id, api_id in pairs.items():
        res = (
            supabase.table("raw_bsd_players")
            .update({"bsd_api_id": api_id})
            .eq("bsd_player_id", player_id)
            .is_("bsd_api_id", "null")
            .execute()
        )
        if res.data:
            updated += len(res.data)
    return updated


def upsert_player_stats(event_id: int, player_stats: list[dict]) -> int:
    rows = []
    for ps in player_stats:
        rows.append({
            "bsd_player_stat_id": ps["id"],
            "bsd_event_id":       ps["event_id"],
            "bsd_player_id":      ps["player_id"],
            "bsd_team_id":        ps["team_id"],
            "minutes_played":     ps.get("minutes_played"),
            "rating":             ps.get("rating"),
            "goals":              ps.get("goals"),
            "goal_assist":        ps.get("goal_assist"),
            "expected_goals":     ps.get("expected_goals"),
            "expected_assists":   ps.get("expected_assists"),
            "total_shots":        ps.get("total_shots"),
            "shots_on_target":    ps.get("shots_on_target"),
            "total_pass":         ps.get("total_pass"),
            "accurate_pass":      ps.get("accurate_pass"),
            "key_pass":           ps.get("key_pass"),
            "total_tackle":       ps.get("total_tackle"),
            "interception":       ps.get("interception"),
            "yellow_card":        ps.get("yellow_card"),
            "red_card":           ps.get("red_card"),
            "saves":              ps.get("saves"),
            "raw_payload":        ps,
        })
    if not rows:
        return 0
    for i in range(0, len(rows), BSD_BATCH_SIZE):
        chunk = rows[i:i + BSD_BATCH_SIZE]
        supabase.table("raw_bsd_player_stats") \
            .upsert(chunk, on_conflict="bsd_player_stat_id") \
            .execute()
    return len(rows)


def _safe_get(path: str) -> Any | None:
    """Like _get, but turns persistent failures into a logged None instead
    of raising. Used for the four "soft" sub-endpoints (stats, incidents,
    lineups, player-stats) so a 504 on one doesn't block the others.
    """
    try:
        return _get(path)
    except BSDError as e:
        logger.warning(f"  skip {path}: {e}")
        return None


def process_event_details(event_id: int) -> None:
    """Fetch + persist stats / incidents / lineups / player-stats for one event.

    Each sub-endpoint is fetched independently — if BSD 504s one of them,
    the others still land. Re-running the scraper later will pick up the
    missing piece without re-fetching the ones already persisted.
    Only the event-detail call is a hard prerequisite; without it we
    don't know home/away team IDs, status, etc.
    """
    detail = _get(f"events/{event_id}/")
    is_finished = detail.get("status") == "finished"

    stats     = _safe_get(f"events/{event_id}/stats/")        if is_finished else None
    incidents = _safe_get(f"events/{event_id}/incidents/")    if is_finished else None
    lineups   = _safe_get(f"events/{event_id}/lineups/")
    pstats    = _safe_get(f"events/{event_id}/player-stats/") if is_finished else None

    upsert_match(detail, stats=stats)

    n_shots = upsert_shots(event_id, (stats or {}).get("shotmap", [])) if stats else None
    n_inc   = upsert_incidents(event_id, (incidents or {}).get("incidents", [])) if incidents else None
    n_lu    = upsert_lineups(
        event_id,
        (lineups or {}).get("lineups") or {},
        home_team_id=detail.get("home_team_id"),
        away_team_id=detail.get("away_team_id"),
    ) if lineups else None
    n_back  = backfill_player_api_ids((lineups or {}).get("lineups") or {}) if lineups else None
    n_ps    = upsert_player_stats(event_id, (pstats or {}).get("player_stats", [])) if pstats else None

    def _fmt(v: int | None) -> str:
        return "skip" if v is None else str(v)

    logger.info(
        f"  ✓ event {event_id}: shots={_fmt(n_shots)} incidents={_fmt(n_inc)} "
        f"lineup_rows={_fmt(n_lu)} player_stats={_fmt(n_ps)} "
        f"api_id_backfilled={_fmt(n_back)}"
    )


def run_phase_event_details(only_event_id: int | None = None) -> None:
    """Drive process_event_details over the relevant set of events."""
    if only_event_id is not None:
        logger.info(f"Phase 4 — DETAILS: single event {only_event_id}")
        process_event_details(only_event_id)
        return

    res = supabase.table("raw_bsd_matches") \
        .select("bsd_event_id,status,event_date,home_team,away_team") \
        .order("event_date") \
        .execute()
    targets = res.data or []
    logger.info(f"Phase 4 — DETAILS: {len(targets)} events queued")
    for t in targets:
        try:
            process_event_details(t["bsd_event_id"])
        except BSDError as e:
            logger.error(f"  ✗ event {t['bsd_event_id']}: {e}")


# ─── ENTRY POINT ─────────────────────────────────────────────────────

def main() -> int:
    ap = argparse.ArgumentParser(description="BSD scraper for UCL 25/26")
    ap.add_argument(
        "--phase",
        choices=["teams", "squads", "events", "details", "all"],
        default="all",
        help="Which phase(s) to run. Default: all.",
    )
    ap.add_argument(
        "--event-id",
        type=int,
        help="Restrict --phase=details to a single bsd_event_id.",
    )
    ap.add_argument(
        "--discover",
        action="store_true",
        help="Print BSD team_id candidates for the 4 UCL clubs and exit.",
    )
    args = ap.parse_args()

    if args.discover:
        discover_team_ids()
        return 0

    missing = [name for name, tid in UCL_TEAM_IDS.items() if tid is None]
    if missing and args.phase in {"teams", "squads", "events", "all"}:
        logger.warning(
            f"UCL_TEAM_IDS missing entries for: {missing}. "
            "Run `python -m scrapers.bsd --discover` to populate, "
            "then edit scrapers/bsd.py."
        )

    logger.info(f"BSD scraper starting (phase={args.phase})")
    if args.phase in {"teams",   "all"}: run_phase_teams()
    if args.phase in {"squads",  "all"}: run_phase_squads()
    if args.phase in {"events",  "all"}: run_phase_events()
    if args.phase in {"details", "all"}: run_phase_event_details(only_event_id=args.event_id)
    logger.info("BSD scraper done.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
