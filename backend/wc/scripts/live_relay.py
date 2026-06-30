"""
World Cup 2026 — BSD Live Relay (WebSocket)
============================================
Long-running process that connects to BSD's live WebSocket addon and relays
frames into the DB. This is NOT a webhook — BSD does not POST to us; we hold a
persistent outbound connection and BSD pushes frames. (Vercel serverless can't
host this, hence a standalone process — same model as the scrapers.)

  wss://sports.bzzoiro.com/ws/live/?token=<BSD_API_TOKEN>

Frame types (per BSD docs):
  - event     (~30s + on score/status change): full snapshot incl. 40+ stats, xg
  - livedata  (~5s): ball coordinates + situation (goal/card/sub/shot/...)
  - odds      (on line move): 1X2 / O-U / BTTS consensus

What it writes:
  - ALWAYS: raw frame → wc_webhook_events (capture/replay/debug)
  - event → wc_live_snapshots   (upsert, latest-only per match)   [WC matches only]
  - odds  → wc_odds_snapshots   (upsert, latest-only per match)   [WC matches only]
  - livedata → raw-captured for now (key-event timeline table is a fast-follow)

WC gate: live/odds writes happen only when the frame's event_id maps to a row in
wc_matches (via bsd_event_id). A non-WC match (e.g. a friendly used for testing)
is raw-captured but never reaches the live tables — zero pollution by design.

Usage:
  # Capture-only test against the friendly (not in wc_matches → no live writes):
  python -m wc.scripts.live_relay --event-id 206719 --minutes 5

  # Auto-discover live WC matches and relay until stopped:
  python -m wc.scripts.live_relay

  # Explicit WC event, no raw capture, run 130 min:
  python -m wc.scripts.live_relay --event-id 207001 --no-capture --minutes 130
"""

import argparse
import asyncio
import json
import time
from datetime import datetime, timedelta, timezone

import requests
import websockets

from config.settings import BSD_API_TOKEN, BSD_BASE_URL
from db.client import supabase
from utils.logger import get_logger

log = get_logger("wc.live_relay")

WS_URL = "wss://sports.bzzoiro.com/ws/live/"
PING_EVERY_S = 25       # keep-alive
RECONNECT_WAIT_S = 5
CLOCK_TTL_S = 10        # cache window for the REST clock fetch
CLOCK_REFRESH_S = 15    # how often to re-poll REST for the authoritative clock
PREKICKOFF_WINDOW_MIN = 90   # grab confirmed lineups for matches kicking off within this


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ─── wc_matches mapping (bsd_event_id → lens_wc_match_id) ────────────────────

def load_match_map() -> dict[int, str]:
    """Map BSD event ids to canonical WC match ids. Only matches with a
    populated bsd_event_id are eligible for live/odds writes."""
    rows = (
        supabase.table("wc_matches")
        .select("bsd_event_id,lens_wc_match_id")
        .not_.is_("bsd_event_id", "null")
        .execute()
        .data
        or []
    )
    m = {int(r["bsd_event_id"]): r["lens_wc_match_id"] for r in rows}
    log.info(f"Loaded {len(m)} WC matches with a bsd_event_id")
    return m


def discover_live_wc_events(match_map: dict[int, str]) -> list[int]:
    """REST /events/live/ ∩ our WC matches. Returns BSD event ids to subscribe."""
    try:
        r = requests.get(
            f"{BSD_BASE_URL}/events/live/",
            headers={"Authorization": f"Token {BSD_API_TOKEN}"},
            timeout=15,
        )
        r.raise_for_status()
        data = r.json()
        events = data.get("results") or data.get("events") or []
        live_ids = {int(e["id"]) for e in events if e.get("id") is not None}
    except Exception as e:
        log.warning(f"live discovery failed: {e}")
        return []
    wc_live = sorted(live_ids & set(match_map))
    log.info(f"Live now: {len(live_ids)}; of those WC: {len(wc_live)} {wc_live}")
    return wc_live


def discover_upcoming_wc_events(match_map: dict[int, str],
                                window_min: int = PREKICKOFF_WINDOW_MIN) -> list[int]:
    """WC matches kicking off within the next `window_min` minutes (not yet
    started/finished) that are bridged to BSD. The relay grabs their lineups in
    this window so the predict page has the CONFIRMED XI before kickoff (official
    XIs drop ~1h out). Matches already kicked off are excluded — those are live
    and handled by the WebSocket path."""
    now = datetime.now(timezone.utc)
    try:
        rows = (
            supabase.table("wc_matches")
            .select("bsd_event_id,status")
            .not_.is_("bsd_event_id", "null")
            .gte("kickoff_utc", now.isoformat())
            .lte("kickoff_utc", (now + timedelta(minutes=window_min)).isoformat())
            .execute()
            .data
            or []
        )
    except Exception as e:
        log.warning(f"upcoming discovery failed: {e}")
        return []
    out = [
        int(r["bsd_event_id"])
        for r in rows
        if str(r.get("status") or "").lower() != "finished"
        and int(r["bsd_event_id"]) in match_map
    ]
    if out:
        log.info(f"Upcoming (<={window_min}m to kickoff): {len(out)} {out}")
    return out


def capture_prekickoff_lineups(event_ids: list[int], match_map: dict[int, str]) -> None:
    """For each soon-to-kick-off WC match, scrape its BSD lineup — reusing the
    scraper's upsert_lineups (the SAME function the post-match pipeline uses, same
    conflict key), so this is idempotent and cannot duplicate or fight the pipeline.
    Captures the confirmed XI as soon as BSD publishes it; lineups-only (no live
    snapshot), so the live island doesn't appear before kickoff."""
    from wc.scrapers.bsd import BSDError, scrape_lineups
    for eid in event_ids:
        if not match_map.get(int(eid)):
            continue
        try:
            scrape_lineups(int(eid))
        except BSDError as e:
            log.warning(f"pre-kickoff lineup scrape failed (event {eid}): {e}")


# ─── writers ─────────────────────────────────────────────────────────────────

def capture_raw(frame: dict) -> None:
    """Dump a raw frame to the inbox (best-effort; never fatal)."""
    try:
        supabase.table("wc_webhook_events").insert({
            "source": "bsd",
            "event_kind": frame.get("type"),
            "bsd_event_id": frame.get("event_id"),
            "payload": frame,
        }).execute()
    except Exception as e:
        log.warning(f"raw capture failed: {e}")


# Period labels (time.status in the real feed) that mean the match is over.
_FINISHED_LABELS = {
    "finished", "ended", "ft", "after_extra_time", "aet",
    "penalties", "after_penalties", "aftermatch",
}


# ─── authoritative match clock (BSD REST) ────────────────────────────────────
# BSD's WebSocket `time.minute` is PERIOD-RELATIVE — it counts from the current
# period's start and resets each period, so it reads ~9' at halftime and never
# labels HT/FT. BSD's REST events/{id}/ exposes the real lifecycle
# (current_minute / period 1H·HT·2H·FT / status), so we source minute+period+
# status from REST and keep the WebSocket for score/stats/odds.

_CLOCK_CACHE: dict[int, dict] = {}        # event_id → last good normalized clock
_CLOCK_FETCHED_AT: dict[int, float] = {}  # event_id → monotonic time of that fetch
_PERIOD_MAP = {"1H": "1st_half", "2H": "2nd_half", "ET": "extra_time", "P": "penalties"}


def _normalize_clock(detail: dict) -> dict:
    """REST events/{id}/ → frontend-friendly {minute, period, status, penalty_home,
    penalty_away}. `minute` is None at HT/FT/penalties so the UI shows the label,
    not a stale number. A penalty shootout (`period == "PEN"`) is a LIVE phase —
    it must NOT read as finished until `status` actually flips, or the page shows
    "FT" mid-shootout. Penalty tallies come from `detail.penalty_shootout` and are
    carried on every result so the final score can show e.g. "1-1 (4-3 pens)"."""
    status = str(detail.get("status") or "").lower()
    period = str(detail.get("period") or "").upper()
    pen = detail.get("penalty_shootout") or {}
    base = {"penalty_home": pen.get("home"), "penalty_away": pen.get("away")}

    if status in _FINISHED_LABELS or period in ("FT", "AET"):
        return {**base, "minute": None, "period": "finished", "status": "finished"}
    if period == "PEN":   # shootout in progress — live, not FT
        return {**base, "minute": None, "period": "penalties", "status": "live"}
    if period == "HT":
        return {**base, "minute": None, "period": "halftime", "status": "live"}
    if status in ("notstarted", "ns", "not_started", ""):
        return {**base, "minute": None, "period": "notstarted", "status": "notstarted"}
    return {**base, "minute": detail.get("current_minute"),
            "period": _PERIOD_MAP.get(period, period.lower() or "live"),
            "status": "live"}


def fetch_rest_clock(event_id: int, ttl: float = CLOCK_TTL_S) -> dict | None:
    """TTL-cached authoritative clock for one event. On a transient REST error
    falls back to the last good value (never regresses to the bad WS clock).
    Pass ttl=0 to force a fresh fetch (used by the periodic refresh)."""
    now = time.monotonic()
    if event_id in _CLOCK_CACHE and now - _CLOCK_FETCHED_AT.get(event_id, 0.0) < ttl:
        return _CLOCK_CACHE[event_id]
    try:
        r = requests.get(
            f"{BSD_BASE_URL}/events/{event_id}/",
            headers={"Authorization": f"Token {BSD_API_TOKEN}"},
            timeout=8,
        )
        r.raise_for_status()
        clock = _normalize_clock(r.json())
    except Exception as e:
        log.warning(f"REST clock fetch failed (event {event_id}): {e}")
        return _CLOCK_CACHE.get(event_id)
    _CLOCK_CACHE[event_id] = clock
    _CLOCK_FETCHED_AT[event_id] = now
    return clock


def _momentum(s: dict) -> dict:
    return {k: s.get(k) for k in
            ("attack", "dangerous_attack", "attack_pct", "dangerous_attack_pct",
             "ball_safe", "ball_safe_pct")}


def build_live_row(frame: dict, lens_match_id: str) -> dict:
    """An `event` frame → a wc_live_snapshots row. Score/stats come from the
    frame; minute/period/status are overridden from the REST clock (the WS clock
    is period-relative — see fetch_rest_clock)."""
    stats = frame.get("stats") or {}
    home_stats = stats.get("home") or {}
    away_stats = stats.get("away") or {}
    score = frame.get("score") or {}
    t = frame.get("time") or {}

    # Clock comes from REST (authoritative) — the WS `time.minute` is
    # period-relative and unreliable. Use the cache (kept warm by the periodic
    # refresh); warm it on first use; fall back to the WS clock only if REST is
    # unavailable, so a row is never blocked on the clock.
    eid = frame.get("event_id")
    clock = _CLOCK_CACHE.get(int(eid)) if eid is not None else None
    if clock is None and eid is not None:
        clock = fetch_rest_clock(int(eid))
    if clock:
        minute, period_label, match_status = (
            clock["minute"], clock["period"], clock["status"])
    else:
        period_label = t.get("status")
        match_status = (
            "finished" if str(period_label or "").lower() in _FINISHED_LABELS else "live")
        minute = t.get("minute")
    return {
        "lens_wc_match_id": lens_match_id,
        "bsd_event_id": frame.get("event_id"),
        "home_score": score.get("home"),
        "away_score": score.get("away"),
        "minute": minute,
        "period": period_label,        # human label, e.g. "1st_half"/"halftime"
        "status": match_status,        # lifecycle: "live" | "finished" | "notstarted"
        "stats_home": home_stats,
        "stats_away": away_stats,
        "xg_home": home_stats.get("xg"),   # may be absent in some feeds → null
        "xg_away": away_stats.get("xg"),
        "momentum_json": {"home": _momentum(home_stats), "away": _momentum(away_stats)},
        "updated_at": _now_iso(),
    }


def write_event_frame(frame: dict, lens_match_id: str) -> None:
    supabase.table("wc_live_snapshots").upsert(
        build_live_row(frame, lens_match_id), on_conflict="lens_wc_match_id").execute()


def build_odds_row(frame: dict, lens_match_id: str) -> dict:
    """Pure transform: an `odds` frame → a wc_odds_snapshots row."""
    return {
        "lens_wc_match_id": lens_match_id,
        "bsd_event_id": frame.get("event_id"),
        "odds_json": frame.get("odds") or {},
        "updated_at": frame.get("updated_at") or _now_iso(),
    }


def write_odds_frame(frame: dict, lens_match_id: str) -> None:
    supabase.table("wc_odds_snapshots").upsert(
        build_odds_row(frame, lens_match_id), on_conflict="lens_wc_match_id").execute()


def build_ball_row(frame: dict, lens_match_id: str) -> dict:
    """Pure transform: a `livedata` frame → the latest wc_live_ball row.
    `coordinates` is the ball-path polyline ([{x,y}, ...]) for this ~5s tick."""
    t = frame.get("time") or {}
    return {
        "lens_wc_match_id": lens_match_id,
        "bsd_event_id": frame.get("event_id"),
        "coordinates": frame.get("coordinates") or [],
        "side": frame.get("side"),
        "situation": frame.get("situation"),
        "commentary": frame.get("commentary"),
        "minute": t.get("minute"),
        "updated_at": _now_iso(),
    }


def write_ball_frame(frame: dict, lens_match_id: str) -> None:
    supabase.table("wc_live_ball").upsert(
        build_ball_row(frame, lens_match_id), on_conflict="lens_wc_match_id").execute()


def persist_frame(frame: dict, ftype: str, lens_match_id: str, counts: dict) -> None:
    """Route a parsed frame to the right live table."""
    if ftype == "event":
        write_event_frame(frame, lens_match_id)
        counts["live_writes"] += 1
    elif ftype == "odds":
        write_odds_frame(frame, lens_match_id)
        counts["odds_writes"] += 1
    elif ftype == "livedata":
        # Ball trajectory + situation/commentary → latest-only wc_live_ball.
        write_ball_frame(frame, lens_match_id)
    elif ftype == "subscribed":
        # The initial snapshot bundles the freshest event + odds (+ livedata
        # array). Parse the nested frames so the UI populates immediately.
        ev = frame.get("event")
        if isinstance(ev, dict):
            ev.setdefault("event_id", frame.get("event_id"))  # for the clock lookup
            write_event_frame(ev, lens_match_id)
            counts["live_writes"] += 1
        od = frame.get("odds")
        if isinstance(od, dict):
            write_odds_frame(od, lens_match_id)
            counts["odds_writes"] += 1
    # (livedata is also raw-captured by capture_raw for replay/debug.)


def refresh_clocks(event_ids: list[int], match_map: dict[int, str]) -> None:
    """Re-poll REST for each live WC event and patch minute/period/status onto
    its snapshot row. Runs independently of WS frames (a targeted .update(), so
    it never clobbers the score/stats the WS writer owns), so the running minute
    and the HT/FT transitions stay correct even when the socket goes quiet."""
    for eid in event_ids:
        lens = match_map.get(int(eid))
        if not lens:
            continue
        clock = fetch_rest_clock(int(eid), ttl=0)   # force-fresh on the beat
        if not clock:
            continue
        try:
            supabase.table("wc_live_snapshots").update({
                "minute": clock["minute"],
                "period": clock["period"],
                "status": clock["status"],
                "penalty_home": clock.get("penalty_home"),
                "penalty_away": clock.get("penalty_away"),
                "updated_at": _now_iso(),
            }).eq("lens_wc_match_id", lens).execute()
        except Exception as e:
            log.warning(f"clock refresh failed (event {eid}): {e}")


# Incident types surfaced on the live timeline (period/injuryTime markers excluded).
_LIVE_EVENT_TYPES = {"goal", "card", "substitution", "varDecision"}


def _live_event_row(inc: dict, lens: str, event_id: int) -> dict:
    """A BSD incident → a wc_live_events row (display-ready)."""
    return {
        "lens_wc_match_id": lens,
        "bsd_event_id": event_id,
        "type": "var" if inc.get("type") == "varDecision" else inc.get("type"),
        "minute": inc.get("minute"),
        "added_time": inc.get("added_time"),
        "is_home": inc.get("is_home"),
        "player": inc.get("player"),
        "bsd_player_id": inc.get("player_id"),
        "assist": inc.get("assist"),
        "card_type": inc.get("card_type"),
        "goal_type": inc.get("goal_type"),
        "player_in": inc.get("player_in"),
        "player_out": inc.get("player_out"),
        "bsd_player_in_id": inc.get("player_in_id"),
        "bsd_player_out_id": inc.get("player_out_id"),
        "home_score": inc.get("home_score"),
        "away_score": inc.get("away_score"),
        "updated_at": _now_iso(),
    }


def refresh_incidents(event_ids: list[int], match_map: dict[int, str]) -> None:
    """Poll BSD REST incidents for each live WC match and rebuild its live timeline
    (goals/cards/subs/VAR) in wc_live_events. Delete-then-insert the current set
    per match, so a VAR-disallowed goal self-corrects on the next poll. The match
    page's live region reads this via Realtime to show goal scorers as they land."""
    for eid in event_ids:
        lens = match_map.get(int(eid))
        if not lens:
            continue
        try:
            r = requests.get(
                f"{BSD_BASE_URL}/events/{eid}/incidents/",
                headers={"Authorization": f"Token {BSD_API_TOKEN}"},
                timeout=8,
            )
            r.raise_for_status()
            incidents = r.json().get("incidents") or []
        except Exception as e:
            log.warning(f"incidents fetch failed (event {eid}): {e}")
            continue
        # Manager bookings (is_manager: pre-match, player_id null, minute -5)
        # would render as "Unknown -5'" — they're not player events, so drop them.
        rows = [_live_event_row(inc, lens, int(eid))
                for inc in incidents
                if inc.get("type") in _LIVE_EVENT_TYPES and not inc.get("is_manager")]
        try:
            supabase.table("wc_live_events").delete().eq("lens_wc_match_id", lens).execute()
            if rows:
                supabase.table("wc_live_events").insert(rows).execute()
        except Exception as e:
            log.warning(f"live events write failed (event {eid}): {e}")


# ─── relay loop ──────────────────────────────────────────────────────────────

async def relay(event_ids: list[int], match_map: dict[int, str],
                minutes: float | None, capture: bool, write: bool) -> None:
    if not BSD_API_TOKEN:
        log.error("BSD_API_TOKEN not set — cannot connect")
        return
    deadline = (time.monotonic() + minutes * 60) if minutes else None
    url = f"{WS_URL}?token={BSD_API_TOKEN}"

    counts = {"event": 0, "livedata": 0, "odds": 0, "other": 0,
              "live_writes": 0, "odds_writes": 0, "captured": 0}

    while True:
        if deadline and time.monotonic() >= deadline:
            break
        try:
            async with websockets.connect(url, ping_interval=None) as ws:
                for eid in event_ids:
                    await ws.send(json.dumps({"action": "subscribe", "event_id": eid}))
                    log.info(f"subscribed event_id={eid} "
                             f"({'WC' if eid in match_map else 'non-WC: capture-only'})")
                last_ping = time.monotonic()
                last_clock = 0.0   # force an immediate clock refresh on (re)subscribe

                while True:
                    if deadline and time.monotonic() >= deadline:
                        log.info("time budget reached — closing")
                        return
                    if time.monotonic() - last_ping >= PING_EVERY_S:
                        await ws.send(json.dumps({"action": "ping"}))
                        last_ping = time.monotonic()
                    # Authoritative clock + live timeline (scorers/cards/subs)
                    # from REST, independent of WS frames.
                    if write and time.monotonic() - last_clock >= CLOCK_REFRESH_S:
                        last_clock = time.monotonic()
                        refresh_clocks(event_ids, match_map)
                        refresh_incidents(event_ids, match_map)
                    try:
                        msg = await asyncio.wait_for(ws.recv(), timeout=PING_EVERY_S)
                    except asyncio.TimeoutError:
                        continue

                    try:
                        frame = json.loads(msg)
                    except json.JSONDecodeError:
                        continue

                    ftype = frame.get("type", "other")
                    if ftype == "error":
                        log.warning(f"server error frame: {frame.get('code')} "
                                    f"{frame.get('message')}")
                        continue
                    # ingest_debug = BSD's internal diagnostics; pong = ping ack.
                    if ftype in ("ingest_debug", "pong"):
                        continue
                    counts[ftype if ftype in counts else "other"] += 1

                    if capture:
                        capture_raw(frame)
                        counts["captured"] += 1

                    if not write:
                        continue
                    eid = frame.get("event_id")
                    lens = match_map.get(int(eid)) if eid is not None else None
                    if lens is None:
                        continue  # non-WC (e.g. friendly) — gate blocks live writes
                    try:
                        persist_frame(frame, ftype, lens, counts)
                    except Exception as e:
                        log.warning(f"write failed ({ftype}, event {eid}): {e}")

                    if sum(counts[k] for k in ("event", "livedata", "odds")) % 20 == 0:
                        log.info(f"frames {counts}")

        except (websockets.ConnectionClosed, OSError) as e:
            if deadline and time.monotonic() >= deadline:
                break
            log.warning(f"connection dropped ({e}) — reconnecting in {RECONNECT_WAIT_S}s")
            await asyncio.sleep(RECONNECT_WAIT_S)

    log.info(f"DONE — final counts {counts}")


def run_watch(rediscover_secs: int, capture: bool, write: bool) -> None:
    """Always-on mode for the deploy host: periodically re-discover live WC
    matches and relay them. Picks up matches that kick off later, drops finished
    ones, and idles cheaply when nothing is live. Re-reads the match map each
    cycle so newly-mapped matches (e.g. knockouts) are included automatically."""
    log.info(f"WATCH mode — re-discovering live WC matches every {rediscover_secs}s")
    while True:
        try:
            match_map = load_match_map()
            # Pre-kickoff: capture confirmed lineups for matches kicking off soon.
            # Runs every cycle (even while another match is live, since relay()
            # returns each window), so the predict page has a real XI before KO.
            if write:
                upcoming = discover_upcoming_wc_events(match_map)
                if upcoming:
                    capture_prekickoff_lineups(upcoming, match_map)
            event_ids = discover_live_wc_events(match_map)
            if event_ids:
                # relay for one re-discovery window, then loop to refresh the set
                asyncio.run(relay(event_ids, match_map, rediscover_secs / 60.0,
                                  capture=capture, write=write))
            else:
                log.info(f"  nothing live — sleeping {rediscover_secs}s")
                time.sleep(rediscover_secs)
        except KeyboardInterrupt:
            log.info("interrupted — bye")
            return
        except Exception as e:
            log.warning(f"watch cycle error: {e} — retrying in {RECONNECT_WAIT_S}s")
            time.sleep(RECONNECT_WAIT_S)


def main() -> int:
    ap = argparse.ArgumentParser(description="WC BSD live WebSocket relay")
    ap.add_argument("--event-id", type=str, default=None,
                    help="Comma-separated BSD event ids to subscribe (default: auto-discover live WC)")
    ap.add_argument("--minutes", type=float, default=None,
                    help="Run for N minutes then stop (default: until Ctrl-C)")
    ap.add_argument("--watch", action="store_true",
                    help="Always-on: loop, re-discovering live WC matches (for the deploy host)")
    ap.add_argument("--rediscover-secs", type=int, default=300,
                    help="WATCH re-discovery interval (default 300)")
    ap.add_argument("--no-capture", action="store_true",
                    help="Don't write raw frames to wc_webhook_events")
    ap.add_argument("--no-write", action="store_true",
                    help="Capture only; never write live/odds tables")
    args = ap.parse_args()

    capture, write = not args.no_capture, not args.no_write

    if args.watch:
        run_watch(args.rediscover_secs, capture, write)
        return 0

    match_map = load_match_map()
    if args.event_id:
        event_ids = [int(x.strip()) for x in args.event_id.split(",") if x.strip()]
    else:
        event_ids = discover_live_wc_events(match_map)
        if not event_ids:
            log.info("No live WC matches right now. Pass --event-id to test, or --watch to wait.")
            return 0

    log.info(f"Relay starting: events={event_ids} minutes={args.minutes} "
             f"capture={capture} write={write}")
    try:
        asyncio.run(relay(event_ids, match_map, args.minutes, capture=capture, write=write))
    except KeyboardInterrupt:
        log.info("interrupted — bye")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
