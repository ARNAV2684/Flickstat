"""
World Cup 2026 — BSD Scraper
============================
Ported from `scrapers/bsd.py` (UCL build). Writes ONLY `wc_` tables:
    wc_raw_bsd_matches, wc_raw_bsd_shots, wc_raw_bsd_player_stats,
    wc_raw_bsd_lineups, wc_live_snapshots, wc_odds_snapshots

Source: HTTPS calls to BSD (`https://sports.bzzoiro.com/api/v2`) with
`Authorization: Token <BSD_API_TOKEN>`.

BSD has two player-ID spaces — `bsd_player_id` (PK; player-stats/lineups/
incidents) and `bsd_api_id` (upstream; shotmap/average_positions). The lineups
payload carries both, so `wc_raw_bsd_lineups` is the bridge the resolver uses to
map both spaces to one `lens_wc_player_id`.

The WC competition isn't in BSD until kickoff. Pre-tournament, scrape a known
finished event for verification:
    python -m wc.scrapers.bsd --event-id 206693      # one match
During the tournament:
    python -m wc.scrapers.bsd --league-id <wc_id> --date-from 2026-06-11
    python -m wc.scrapers.bsd --league-id <wc_id> --sync-only   # just match state

Resume-safe: every write is an idempotent upsert on a stable key.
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
)
from db.client import supabase
from utils.logger import get_logger

logger = get_logger("wc.scrapers.bsd")

# Self-heal (backfill_finished_gaps) only looks at the N most recent finished
# matches — keeps that check flat/cheap regardless of tournament progress. A real
# gap older than this window is assumed already resolved; rerun with --event-id
# manually if not.
BACKFILL_WINDOW = 18


# ─── HTTP HELPERS ────────────────────────────────────────────────────

class BSDError(RuntimeError):
    pass


def _headers() -> dict[str, str]:
    if not BSD_API_TOKEN:
        raise EnvironmentError("BSD_API_TOKEN missing. Set it in .env.")
    return {"Authorization": f"Token {BSD_API_TOKEN}"}


def _get(path: str, params: dict | None = None, retries: int = 4) -> Any:
    """GET /api/v2/{path} with auth + polite delay + linear retry.
    Generous 90s timeout — BSD's cold /events/{id}/stats/ runs 25-45s."""
    url = f"{BSD_BASE_URL.rstrip('/')}/{path.lstrip('/')}"
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            time.sleep(BSD_REQUEST_DELAY)
            resp = requests.get(url, headers=_headers(), params=params, timeout=90)
            if resp.status_code == 403:
                raise BSDError(f"403 from BSD ({resp.text!r}). Check token/host allowlist.")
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


def _safe_get(path: str) -> Any | None:
    """_get that logs persistent failures as None (for the soft sub-endpoints)."""
    try:
        return _get(path)
    except BSDError as e:
        logger.warning(f"  skip {path}: {e}")
        return None


# ─── MATCH BRIDGE ────────────────────────────────────────────────────

def _lens_match_id(event_id: int) -> str | None:
    """Resolve our lens_wc_match_id from a BSD event_id (set on wc_matches)."""
    res = (
        supabase.table("wc_matches")
        .select("lens_wc_match_id")
        .eq("bsd_event_id", event_id)
        .limit(1)
        .execute()
    )
    rows = res.data or []
    return rows[0]["lens_wc_match_id"] if rows else None


# ─── RAW MATCH ───────────────────────────────────────────────────────

def upsert_match(detail: dict, stats: dict | None = None) -> None:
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
    supabase.table("wc_raw_bsd_matches").upsert(row, on_conflict="bsd_event_id").execute()


# ─── RAW SHOTS ───────────────────────────────────────────────────────

def _shot_row(event_id: int, s: dict) -> dict:
    pos = s.get("pos") or {}
    gm  = s.get("gm")  or {}
    blk = s.get("block") or {}
    return {
        "bsd_event_id": event_id,
        "minute":       s.get("min"),
        "added_time":   s.get("added"),
        "bsd_api_id":   s.get("player_id") or s.get("pid"),  # current API: player_id (api-id space)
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
        "block_x":      blk.get("x"),
        "block_y":      blk.get("y"),
        "block_z":      blk.get("z"),
        "raw_payload":  s,
    }


def upsert_shots(event_id: int, shotmap: list[dict]) -> int:
    rows = [_shot_row(event_id, s) for s in shotmap]
    if not rows:
        return 0
    # Natural shot identity: same event + minute + side + spot = same shot.
    # bsd_api_id is intentionally NOT in the key, so a later scrape that fills
    # it in (the field name shifted from `pid` to `player_id` upstream) updates
    # the row instead of inserting a duplicate. Constraint set in migration 0009.
    deduped: dict[tuple, dict] = {}
    for r in rows:
        deduped[(r["bsd_event_id"], r["minute"], r["is_home"], r["pos_x"], r["pos_y"])] = r
    rows = list(deduped.values())
    for i in range(0, len(rows), BSD_BATCH_SIZE):
        supabase.table("wc_raw_bsd_shots").upsert(
            rows[i:i + BSD_BATCH_SIZE],
            on_conflict="bsd_event_id,minute,is_home,pos_x,pos_y",
        ).execute()
    return len(rows)


# ─── RAW PLAYER STATS ────────────────────────────────────────────────

def upsert_player_stats(player_stats: list[dict]) -> int:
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
        supabase.table("wc_raw_bsd_player_stats").upsert(
            rows[i:i + BSD_BATCH_SIZE], on_conflict="bsd_player_stat_id"
        ).execute()
    return len(rows)


# ─── RAW LINEUPS (the api_id ↔ player_id bridge) ─────────────────────

def _lineup_rows(event_id: int, lineups: dict, home_id: int | None, away_id: int | None) -> list[dict]:
    rows: list[dict] = []
    for side in ("home", "away"):
        side_data = lineups.get(side) or {}
        formation = side_data.get("formation")
        is_home   = (side == "home")
        team_id   = home_id if is_home else away_id
        idx = 0
        for is_starter, group in (
            (True,  side_data.get("players")     or []),
            (False, side_data.get("substitutes") or []),
        ):
            for p in group:
                pid = p.get("player_id") or p.get("id")
                aid = p.get("api_id") or p.get("upstream_id")
                if pid is None:
                    logger.warning(f"  lineup entry without id (event {event_id}, {side}, {p.get('name')!r})")
                    continue
                rows.append({
                    "bsd_event_id":          event_id,
                    "bsd_team_id":           team_id,
                    "is_home":               is_home,
                    "bsd_player_id":         pid,
                    "bsd_api_id":            aid,
                    "name":                  p.get("name"),
                    "position":              p.get("position"),
                    "jersey_number":         (str(p["jersey_number"]) if p.get("jersey_number") is not None else None),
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


def upsert_lineups(event_id: int, lineups_response: dict, home_id: int | None, away_id: int | None) -> int:
    """Persists ONLY confirmed lineups. BSD's `/lineups/` endpoint returns an
    AI-PREDICTED probable XI (per-player `ai_score`) until the real one is
    announced — flagged by the top-level `lineup_status` field ('predicted' vs
    'confirmed'). Predicted rows use unstable, ephemeral player ids that don't
    line up with our stable roster ids (`wc_raw_bsd_squads`): the same real
    player gets a different numeric id almost every poll, which caused wrong
    players to display (an id collision with an unrelated already-bridged
    player) and whole squads to vanish (predicted ids that never matched the
    squad table at all). Takes the RAW top-level response (not pre-unwrapped)
    so this status check can't be bypassed by a caller forgetting to check it."""
    if lineups_response.get("lineup_status") != "confirmed":
        logger.debug(
            f"  event {event_id} lineups not confirmed yet "
            f"(status={lineups_response.get('lineup_status')!r}) — skipping"
        )
        return 0
    rows = _lineup_rows(event_id, lineups_response.get("lineups") or {}, home_id, away_id)
    if not rows:
        return 0
    for i in range(0, len(rows), BSD_BATCH_SIZE):
        supabase.table("wc_raw_bsd_lineups").upsert(
            rows[i:i + BSD_BATCH_SIZE], on_conflict="bsd_event_id,bsd_player_id"
        ).execute()
    return len(rows)


# ─── authoritative match clock (shared with the live relay) ──────────
# BSD's REST events/{id}/ carries the real lifecycle (current_minute /
# period 1H·HT·2H·FT·AET·PEN / status). We normalize it to frontend-friendly
# fields and carry the penalty-shootout tally on EVERY result, so a knockout
# decided on penalties renders "1-1 (4-2 pens)" instead of a bare level score.
# This is the canonical copy; live_relay.py imports it so both the live path
# and the post-match pipeline agree on minute/period/status/penalty handling.
# (Consistent with sync_match_state's rule: home_score/away_score already fold
# in extra_time_score; the shootout tally is carried separately, never folded.)
FINISHED_LABELS = {
    "finished", "ended", "ft", "after_extra_time", "aet",
    "penalties", "after_penalties", "aftermatch",
}
PERIOD_MAP = {"1H": "1st_half", "2H": "2nd_half", "ET": "extra_time", "P": "penalties"}


def normalize_clock(detail: dict) -> dict:
    """REST events/{id}/ → {minute, period, status, penalty_home, penalty_away}.
    `minute` is None at HT/FT/penalties so the UI shows the label, not a stale
    number (BSD's WS `minute` is period-relative and reads garbage in a
    shootout). A shootout (period "PEN") stays LIVE until `status` flips to a
    finished label; only then does the final shootout tally settle."""
    status = str(detail.get("status") or "").lower()
    period = str(detail.get("period") or "").upper()
    pen = detail.get("penalty_shootout") or {}
    base = {"penalty_home": pen.get("home"), "penalty_away": pen.get("away")}

    if status in FINISHED_LABELS or period in ("FT", "AET"):
        return {**base, "minute": None, "period": "finished", "status": "finished"}
    if period == "PEN":   # shootout in progress — live, not FT
        return {**base, "minute": None, "period": "penalties", "status": "live"}
    if period == "HT":
        return {**base, "minute": None, "period": "halftime", "status": "live"}
    if status in ("notstarted", "ns", "not_started", ""):
        return {**base, "minute": None, "period": "notstarted", "status": "notstarted"}
    return {**base, "minute": detail.get("current_minute"),
            "period": PERIOD_MAP.get(period, period.lower() or "live"),
            "status": "live"}


# ─── LIVE + ODDS SNAPSHOTS (latest-only; need a mapped match) ────────

def upsert_live_snapshot(event_id: int, detail: dict, stats: dict | None) -> bool:
    lens_id = _lens_match_id(event_id)
    if not lens_id:
        return False
    s = (stats or {}).get("stats", {}) or {}
    home, away = s.get("home") or {}, s.get("away") or {}
    clock = normalize_clock(detail)
    row = {
        "lens_wc_match_id": lens_id,
        "bsd_event_id":     event_id,
        "home_score":       detail.get("home_score"),
        "away_score":       detail.get("away_score"),
        "minute":           clock["minute"],
        "period":           clock["period"],
        "status":           clock["status"],
        "penalty_home":     clock["penalty_home"],
        "penalty_away":     clock["penalty_away"],
        "stats_home":       home or None,
        "stats_away":       away or None,
        "xg_home":          (home.get("xg") or {}).get("actual") if isinstance(home.get("xg"), dict) else home.get("xg"),
        "xg_away":          (away.get("xg") or {}).get("actual") if isinstance(away.get("xg"), dict) else away.get("xg"),
        "momentum_json":    (stats or {}).get("momentum"),
    }
    supabase.table("wc_live_snapshots").upsert(row, on_conflict="lens_wc_match_id").execute()
    return True


# Markets we surface from BSD's rich odds/?event_id= feed (per-bookmaker prices
# across ~16 books). The two "consensus" pseudo-books are the reference line;
# everything else is a real bookmaker we scan for the best (highest) price.
_DETAILED_MARKETS = {
    "1x2", "double_chance", "draw_no_bet",
    "over_under_15", "over_under_25", "over_under_35",
    "btts", "total_corners", "corners_1x2",
}
_CONSENSUS_BOOKS = {"consensus", "oddssafari-consensus"}


def _transform_detailed_odds(rows: list[dict]) -> dict | None:
    """Collapse the per-bookmaker feed into a compact, display-ready blob:
    market → outcome → {consensus, best, best_book, movement, line}. Keeps only
    the reference (consensus) price + the single best bookmaker price per
    outcome, so the stored JSON stays small while still powering best-price
    highlighting and movement arrows."""
    markets: dict[str, dict] = {}
    books: set[str] = set()
    for r in rows:
        mk = r.get("market")
        if mk not in _DETAILED_MARKETS:
            continue
        d = r.get("decimal_odds")
        if not isinstance(d, (int, float)):
            continue
        book = r.get("bookmaker_slug")
        line = r.get("line")
        outcome = r.get("outcome")
        key = f"{outcome}@{line}" if line is not None else str(outcome)
        slot = markets.setdefault(mk, {}).setdefault(key, {
            "outcome": outcome,
            "outcome_name": r.get("outcome_name"),
            "line": line,
            "consensus": None,
            "best": None,
            "best_book": None,
            "movement": None,
        })
        if book in _CONSENSUS_BOOKS:
            if slot["consensus"] is None:
                slot["consensus"] = d
            if not slot["movement"]:
                slot["movement"] = r.get("movement") or None
        else:
            books.add(book)
            if slot["best"] is None or d > slot["best"]:
                slot["best"] = d
                slot["best_book"] = r.get("bookmaker_name")
    markets = {m: o for m, o in markets.items() if o}
    if not markets:
        return None
    return {"markets": markets, "bookmaker_count": len(books)}


def fetch_detailed_odds(event_id: int) -> dict | None:
    """Soft fetch of the rich per-bookmaker odds feed for one event. Failure is
    non-fatal (returns None) so it can never block the consensus odds write."""
    try:
        rows = _paginate("odds/", {"event_id": event_id})
    except BSDError as e:
        logger.warning(f"  detailed odds fetch failed for {event_id}: {e}")
        return None
    return _transform_detailed_odds(rows)


def upsert_odds_snapshot(
    event_id: int, odds: dict | None, detailed: dict | None = None
) -> bool:
    lens_id = _lens_match_id(event_id)
    if not lens_id or (not odds and not detailed):
        return False
    # Only include columns we actually have — a PostgREST upsert leaves omitted
    # columns untouched on conflict, so the consensus and detailed blobs don't
    # clobber each other when one fetch succeeds and the other doesn't.
    row: dict = {"lens_wc_match_id": lens_id, "bsd_event_id": event_id}
    if odds is not None:
        row["odds_json"] = odds
    if detailed is not None:
        row["odds_detailed_json"] = detailed
    supabase.table("wc_odds_snapshots").upsert(
        row, on_conflict="lens_wc_match_id",
    ).execute()
    return True


# ─── PER-EVENT DRIVER ────────────────────────────────────────────────

def process_event_details(event_id: int) -> None:
    """Fetch + persist everything BSD has for one event. Each sub-endpoint is
    independent — a 504 on one doesn't block the others; a re-run fills gaps."""
    detail = _get(f"events/{event_id}/")
    finished = detail.get("status") == "finished"

    stats   = _safe_get(f"events/{event_id}/stats/")        if finished else None
    lineups = _safe_get(f"events/{event_id}/lineups/")
    pstats  = _safe_get(f"events/{event_id}/player-stats/") if finished else None
    odds    = _safe_get(f"events/{event_id}/odds/")
    odds_detailed = fetch_detailed_odds(event_id)

    upsert_match(detail, stats=stats)
    n_shots = upsert_shots(event_id, (stats or {}).get("shotmap", [])) if stats else None
    n_lu    = upsert_lineups(
        event_id, lineups or {},
        detail.get("home_team_id"), detail.get("away_team_id"),
    ) if lineups else None
    n_ps    = upsert_player_stats((pstats or {}).get("player_stats", [])) if pstats else None
    live    = upsert_live_snapshot(event_id, detail, stats)
    odds_ok = upsert_odds_snapshot(event_id, odds, odds_detailed)

    def _f(v):
        return "skip" if v is None else str(v)

    logger.info(
        f"  OK event {event_id} ({detail.get('home_team')} v {detail.get('away_team')}, "
        f"{detail.get('status')}): shots={_f(n_shots)} lineups={_f(n_lu)} "
        f"player_stats={_f(n_ps)} live={'y' if live else 'unmapped'} odds={'y' if odds_ok else 'unmapped'}"
    )

    # Visibility: a FINISHED match with no player-stats means BSD's slow,
    # 504-prone /player-stats/ endpoint wasn't ready/failed. Surface it loudly so
    # the gap isn't silent; backfill_finished_gaps() re-fetches it next cycle.
    if finished and not n_ps:
        logger.warning(
            f"  event {event_id} FINISHED but player_stats missing — "
            f"BSD /player-stats/ not ready or failed; will self-heal next cycle"
        )


def scrape_lineups(event_id: int) -> int | None:
    """Fetch + upsert ONLY the lineups for one event — the lineups-only slice of
    process_event_details, for pre-kickoff capture by the live relay. Lets us grab
    the CONFIRMED XI in the ~kickoff-1h window WITHOUT writing a premature
    'notstarted' live snapshot (or pulling stats/odds). upsert_lineups itself
    no-ops until BSD's `lineup_status` actually flips to 'confirmed', so a poll
    inside the window before the real announcement correctly writes nothing.
    Reuses upsert_lineups (same (bsd_event_id, bsd_player_id) conflict key), so
    it is idempotent and cannot duplicate or diverge from the post-match scrape.
    Returns rows upserted."""
    detail = _get(f"events/{event_id}/")
    lineups = _safe_get(f"events/{event_id}/lineups/")
    if not lineups:
        return None
    n = upsert_lineups(
        event_id, lineups,
        detail.get("home_team_id"), detail.get("away_team_id"),
    )
    logger.info(f"  lineups event {event_id} "
                f"({detail.get('home_team')} v {detail.get('away_team')}, "
                f"{detail.get('status')}): {n}")
    return n


def backfill_finished_gaps(window: int = BACKFILL_WINDOW) -> int:
    """Self-heal: re-process the most recent `window` FINISHED, bridged matches
    whose player-stats didn't land. BSD's /player-stats/ is its slowest, most
    504-prone sub-endpoint and is sometimes not ready right at FT — this catches
    those gaps on a later cycle. Windowed to the most recent matches (2 queries
    total) instead of scanning every finished match one-by-one, so this stays
    cheap and flat no matter how far into the tournament we are. Idempotent
    (process_event_details re-fetches + upserts). Returns # reprocessed."""
    finished = (
        supabase.table("wc_matches")
        .select("bsd_event_id")
        .eq("status", "finished")
        .not_.is_("bsd_event_id", "null")
        .order("kickoff_utc", desc=True)
        .order("match_no", desc=True)  # stable tiebreaker for same-instant kickoffs
        .limit(window)
        .execute().data or []
    )
    candidate_ids = [r["bsd_event_id"] for r in finished]
    if not candidate_ids:
        logger.info("backfill: no finished/bridged matches in window")
        return 0

    have_stats = (
        supabase.table("wc_raw_bsd_player_stats")
        .select("bsd_event_id")
        .in_("bsd_event_id", candidate_ids)
        .execute().data or []
    )
    have_ids = {r["bsd_event_id"] for r in have_stats}
    gaps = [eid for eid in candidate_ids if eid not in have_ids]

    if not gaps:
        logger.info(f"backfill: all {len(candidate_ids)} recent finished matches have player-stats")
        return 0
    logger.warning(f"backfill: {len(gaps)}/{len(candidate_ids)} recent finished match(es) "
                   f"missing player-stats {gaps} — re-fetching")
    for eid in gaps:
        try:
            process_event_details(eid)
        except BSDError as e:
            logger.error(f"  backfill FAIL event {eid}: {e}")
    return len(gaps)


# ─── MATCH-STATE SYNC ────────────────────────────────────────────────

def sync_match_state(league_id: int, date_from: str) -> list[int]:
    """List BSD WC events and update wc_matches (status/scores) for events already
    linked via bsd_event_id. Returns event_ids to detail-scrape in Step 2 — ONLY
    those whose status/score actually changed this cycle, or that aren't finished
    yet (still live/upcoming, so their stats keep evolving even if the score
    hasn't moved). A finished match whose stored state already matches BSD's is
    left completely untouched — no write, not flagged for re-scrape. This is what
    stops Step 2 from re-detail-scraping every past match on every run; a finished
    match with a genuine data gap (e.g. BSD's /player-stats/ not ready at FT) is a
    separate concern handled by backfill_finished_gaps().

    NOTE: linking a brand-new BSD event to a wc_matches row (by team) is kickoff
    work — BSD team ids must first be bridged in wc_team_external_ids(provider='bsd').

    IMPORTANT for future edits: this function and backfill_finished_gaps() were
    silently reverted once already (PR #136) by a branch that was based on a
    commit before this fix existed — no merge conflict was raised, since Git only
    flags line-level conflicts, not semantic ones. If you're touching this file,
    make sure your branch is rebased onto the LATEST main first."""
    events = _paginate("events/", params={"league_id": league_id, "date_from": date_from})
    logger.info(f"Sync: {len(events)} BSD events for league {league_id}")

    current = (
        supabase.table("wc_matches")
        .select("bsd_event_id,status,home_score,away_score")
        .not_.is_("bsd_event_id", "null")
        .execute().data or []
    )
    current_by_eid = {r["bsd_event_id"]: r for r in current}

    linked: list[int] = []
    updated = unchanged = unmapped = 0
    for ev in events:
        eid = ev["id"]
        row = current_by_eid.get(eid)
        if row is None:
            unmapped += 1
            continue

        new_status = ev.get("status")
        # BSD keeps home_score/away_score as the REGULATION-time score and, for a
        # match settled by a goal in actual extra time (not a shootout), reports
        # the extra goal(s) separately in extra_time_score — it never folds them
        # into home_score/away_score itself. wc_matches.home_score/away_score is
        # the canonical FINAL score every reader trusts (recent-results panel,
        # knockout bracket resolver, etc.), so it must be the sum. (Shootout kicks
        # are deliberately excluded — extra_time_score stays {home:0,away:0} for a
        # 0-0-after-ET match decided on penalties, so this is a no-op for those;
        # the penalty winner is read separately from penalty_shootout.) Without
        # this, a match settled by an ET goal (e.g. Belgium 2-2 Senegal, won 1-0 in
        # ET) sat in wc_matches as a misleading level scoreline.
        new_home = ev.get("home_score")
        new_away = ev.get("away_score")
        ets = ev.get("extra_time_score") or {}
        if ets.get("home") or ets.get("away"):
            new_home = (new_home or 0) + (ets.get("home") or 0)
            new_away = (new_away or 0) + (ets.get("away") or 0)
        changed = (
            row["status"] != new_status
            or row["home_score"] != new_home
            or row["away_score"] != new_away
        )
        not_finished = row["status"] != "finished"

        if not changed and not not_finished:
            unchanged += 1
            continue

        if changed:
            supabase.table("wc_matches").update({
                "status":     new_status,
                "home_score": new_home,
                "away_score": new_away,
            }).eq("bsd_event_id", eid).execute()
            updated += 1

        linked.append(eid)

    logger.info(
        f"Sync done — {updated} updated, {len(linked)} flagged for detail scrape, "
        f"{unchanged} unchanged (skipped), {unmapped} unmapped (need team bridge)"
    )
    return linked


# ─── ENTRY POINT ─────────────────────────────────────────────────────

def main() -> int:
    ap = argparse.ArgumentParser(description="BSD scraper for World Cup 2026")
    ap.add_argument("--event-id", type=int, help="Scrape one BSD event_id (verification / backfill).")
    ap.add_argument("--league-id", type=int, help="BSD WC league_id (found at kickoff).")
    ap.add_argument("--date-from", default="2026-06-11", help="ISO date floor for event discovery.")
    ap.add_argument("--sync-only", action="store_true", help="Only sync wc_matches state, no detail scrape.")
    args = ap.parse_args()

    if args.event_id is not None:
        logger.info(f"BSD WC: single event {args.event_id}")
        process_event_details(args.event_id)
        return 0

    if args.league_id is None:
        logger.error("Provide --event-id, or --league-id (+ optional --date-from). "
                     "The WC league_id only exists in BSD once the tournament starts.")
        return 1

    linked = sync_match_state(args.league_id, args.date_from)
    if args.sync_only:
        return 0
    for eid in linked:
        try:
            process_event_details(eid)
        except BSDError as e:
            logger.error(f"  FAIL event {eid}: {e}")
    logger.info("BSD WC scraper done.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
