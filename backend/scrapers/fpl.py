"""
Lens Data Platform — Fantasy Premier League Scraper
=====================================================
Daily ingest of the official FPL JSON API into the raw_fpl_* tables.

The lightest scraper in this repo: no Playwright, no seleniumbase, no
Cloudflare, no WARP. Two plain HTTPS GETs, ~2 seconds total.

    bootstrap-static/   1.7 MB   players + clubs + gameweeks
    fixtures/           160 KB   fixtures + FPL difficulty ratings


WHAT IS LATEST-STATE AND WHAT IS HISTORY
----------------------------------------
raw_fpl_elements is LATEST-STATE ONLY -- one row per player, overwritten every
run. Today's ownership, price and news live there; yesterday's do not. History
is kept in three places, split by the SHAPE of the thing changing:

  fpl_price_changes    discrete steps   a row only when the price moved
  fpl_status_changes   discrete steps   a row only when status/news changed
  fpl_player_daily     continuous       one row per player per day

Ownership belongs in the third. selected_by_percent drifts for almost every
player every day, so a change table for it would write ~650 rows daily and be
a snapshot in disguise. Price is the opposite: it moves in listable steps, so
an event log is exactly right and a daily row would be mostly noise.

Get this backwards in either direction and you either lose the data or drown
in it.


DIFF-THEN-WRITE
---------------
bootstrap-static is a snapshot of NOW. It says what a player costs today, not
what he cost last week, and the moment we overwrite the stored row that history
is gone for good — there is no endpoint to recover it from.

So every run reads the stored price/status/news FIRST, compares, and appends a
row to fpl_price_changes / fpl_status_changes only where a value actually
moved. Then it upserts latest state. Running twice in a day must append zero
change rows; that is the property the whole history layer rests on, and it is
checked in verification.


KEYED ON `code`, NOT `id`
-------------------------
FPL's element `id` is reassigned every season (it runs 1..~650 grouped by club).
`code` is the stable Opta person id. Everything here keys on the code — see the
long note at the top of migration 0106 for why getting this backwards is a bug
that stays invisible until the season rollover.

Usage:
    python -m scrapers.fpl                 # full ingest
    python -m scrapers.fpl --dry-run       # fetch + diff, write nothing
"""

import argparse
import json
import urllib.error
import urllib.request
from datetime import date, datetime, timezone

from config.settings import FPL_BASE_URL
from db.client import supabase
from utils.logger import get_logger

log = get_logger(__name__)

# FPL serves a default urllib User-Agent a 403. A browser-ish string is enough;
# there is no token, cookie or TLS check involved.
_UA = "Mozilla/5.0 (compatible; FlickStat/1.0; +https://www.flickstat.com)"

_CHUNK = 500  # PostgREST upsert batch, matching the other scrapers


# ─── HTTP ───────────────────────────────────────────────────────────────────

def fetch(path: str) -> dict | list:
    """GET one FPL endpoint as JSON.

    Raises on anything that is not a clean 200. That is deliberate: a partial
    or challenge-page response must abort the run rather than be written as if
    it were data. A GitHub runner is a cloud IP and FPL is entitled to refuse
    it, so this is a real failure mode, not a theoretical one.
    """
    url = f"{FPL_BASE_URL}{path.lstrip('/')}"
    req = urllib.request.Request(url, headers={"User-Agent": _UA})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            if resp.status != 200:
                raise RuntimeError(f"{url} returned HTTP {resp.status}")
            payload = json.loads(resp.read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(
            f"{url} returned HTTP {e.code}. If this is 403 from CI, FPL is "
            f"refusing the runner's IP — see the WARP setup in "
            f"_pipeline-club.yml."
        ) from e
    log.info(f"  fetched {path}")
    return payload


# ─── helpers ────────────────────────────────────────────────────────────────

def _num(v):
    """FPL sends numerics as strings ('37.8', '0.00'). Empty/None → None."""
    if v in (None, ""):
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _ts(v):
    """FPL timestamps are ISO-8601 Z. Pass through, None stays None."""
    return v or None


def _season_start_year(events: list[dict]) -> int:
    """The season this bootstrap describes, as its start year (2026 = 2026/27).

    GW1's deadline always falls in August of the start year. Event and fixture
    rows carry it because FPL reuses both ids every season: without it the
    2027/28 rows would overwrite 2026/27 in place (migration 0150).
    """
    gw1 = min(events, key=lambda e: e["id"])
    return int(gw1["deadline_time"][:4])


def _chunked_upsert(table: str, rows: list[dict], on_conflict: str) -> None:
    for i in range(0, len(rows), _CHUNK):
        supabase.table(table).upsert(
            rows[i:i + _CHUNK], on_conflict=on_conflict
        ).execute()


def _read_all(table: str, columns: str) -> list[dict]:
    """Read a whole table, paging past PostgREST's 1000-row cap."""
    out, start = [], 0
    while True:
        rows = (
            supabase.table(table).select(columns)
            .range(start, start + 999).execute().data
        )
        out += rows
        if len(rows) < 1000:
            return out
        start += 1000


# ─── row builders ───────────────────────────────────────────────────────────

def _element_row(e: dict, team_code_by_id: dict[int, int]) -> dict:
    return {
        "fpl_code":                             e["code"],
        "fpl_element_id":                       e["id"],
        "web_name":                             e.get("web_name"),
        "first_name":                           e.get("first_name"),
        "second_name":                          e.get("second_name"),
        "known_name":                           e.get("known_name"),
        "birth_date":                           e.get("birth_date"),
        # team_code is on the element already; fall back through the id map in
        # case FPL ever omits it for a new signing mid-window.
        "fpl_team_code":                        e.get("team_code") or team_code_by_id.get(e.get("team")),
        "fpl_team_id":                          e.get("team"),
        "element_type":                         e.get("element_type"),
        "now_cost":                             e.get("now_cost"),
        "cost_change_event":                    e.get("cost_change_event"),
        "cost_change_start":                    e.get("cost_change_start"),
        "status":                               e.get("status"),
        "news":                                 e.get("news") or None,
        "news_added":                           _ts(e.get("news_added")),
        "chance_of_playing_this_round":         e.get("chance_of_playing_this_round"),
        "chance_of_playing_next_round":         e.get("chance_of_playing_next_round"),
        "selected_by_percent":                  _num(e.get("selected_by_percent")),
        "transfers_in_event":                   e.get("transfers_in_event"),
        "transfers_out_event":                  e.get("transfers_out_event"),
        "form":                                 _num(e.get("form")),
        "total_points":                         e.get("total_points"),
        "event_points":                         e.get("event_points"),
        "points_per_game":                      _num(e.get("points_per_game")),
        "minutes":                              e.get("minutes"),
        "starts":                               e.get("starts"),
        "goals_scored":                         e.get("goals_scored"),
        "assists":                              e.get("assists"),
        "expected_goals":                       _num(e.get("expected_goals")),
        "expected_assists":                     _num(e.get("expected_assists")),
        "expected_goal_involvements":           _num(e.get("expected_goal_involvements")),
        "expected_goals_conceded":              _num(e.get("expected_goals_conceded")),
        "defensive_contribution":               e.get("defensive_contribution"),

        # ICT. FPL sends all four as decimal STRINGS, so they go through _num()
        # like the xG family above and unlike the bare counters below.
        "influence":                            _num(e.get("influence")),
        "creativity":                           _num(e.get("creativity")),
        "threat":                               _num(e.get("threat")),
        "ict_index":                            _num(e.get("ict_index")),

        # Scoring counters, season totals. Hoisted for the replacement table
        # (migration 0120) -- before it these lived only in raw_json.
        "clean_sheets":                         e.get("clean_sheets"),
        "goals_conceded":                       e.get("goals_conceded"),
        "own_goals":                            e.get("own_goals"),
        "penalties_saved":                      e.get("penalties_saved"),
        "penalties_missed":                     e.get("penalties_missed"),
        "yellow_cards":                         e.get("yellow_cards"),
        "red_cards":                            e.get("red_cards"),
        "saves":                                e.get("saves"),
        "bonus":                                e.get("bonus"),
        "bps":                                  e.get("bps"),
        "penalties_order":                      e.get("penalties_order"),
        "direct_freekicks_order":               e.get("direct_freekicks_order"),
        "corners_and_indirect_freekicks_order": e.get("corners_and_indirect_freekicks_order"),
        "raw_json":                             e,
        "scraped_at":                           datetime.now(timezone.utc).isoformat(),
    }


def _team_row(t: dict) -> dict:
    return {
        "fpl_team_code":         t["code"],
        "fpl_team_id":           t["id"],
        "name":                  t.get("name"),
        "short_name":            t.get("short_name"),
        "pulse_id":              t.get("pulse_id"),
        "strength":              t.get("strength"),
        "strength_overall_home": t.get("strength_overall_home"),
        "strength_overall_away": t.get("strength_overall_away"),
        "strength_attack_home":  t.get("strength_attack_home"),
        "strength_attack_away":  t.get("strength_attack_away"),
        "strength_defence_home": t.get("strength_defence_home"),
        "strength_defence_away": t.get("strength_defence_away"),
        "raw_json":              t,
        "scraped_at":            datetime.now(timezone.utc).isoformat(),
    }


def _event_row(ev: dict, season: int) -> dict:
    return {
        "season_start_year":   season,
        "event_id":            ev["id"],
        "name":                ev.get("name"),
        "deadline_time":       _ts(ev.get("deadline_time")),
        "finished":            ev.get("finished"),
        "data_checked":        ev.get("data_checked"),
        "is_current":          ev.get("is_current"),
        "is_next":             ev.get("is_next"),
        "is_previous":         ev.get("is_previous"),
        "average_entry_score": ev.get("average_entry_score"),
        "highest_score":       ev.get("highest_score"),
        "raw_json":            ev,
        "scraped_at":          datetime.now(timezone.utc).isoformat(),
    }


def _element_type_row(t: dict) -> dict:
    return {
        "element_type":        t["id"],
        "singular_name":       t.get("singular_name"),
        "singular_name_short": t.get("singular_name_short"),
        "plural_name":         t.get("plural_name"),
        "plural_name_short":   t.get("plural_name_short"),
        "squad_select":        t.get("squad_select"),
        "squad_min_play":      t.get("squad_min_play"),
        "squad_max_play":      t.get("squad_max_play"),
        "raw_json":            t,
        "scraped_at":          datetime.now(timezone.utc).isoformat(),
    }


def _chip_row(c: dict) -> dict:
    return {
        "chip_id":     c["id"],
        "name":        c.get("name"),
        "number":      c.get("number"),
        "start_event": c.get("start_event"),
        "stop_event":  c.get("stop_event"),
        "chip_type":   c.get("chip_type"),
        "raw_json":    c,
        "scraped_at":  datetime.now(timezone.utc).isoformat(),
    }


def _phase_row(p: dict) -> dict:
    return {
        "phase_id":    p["id"],
        "name":        p.get("name"),
        "start_event": p.get("start_event"),
        "stop_event":  p.get("stop_event"),
        "raw_json":    p,
        "scraped_at":  datetime.now(timezone.utc).isoformat(),
    }


def _player_daily_row(e: dict, day: str, event_id: int | None) -> dict:
    """One player's volatile numbers for one day.

    Keyed (fpl_code, snapshot_date), so a second run the same day overwrites
    rather than duplicating -- the same idempotency the change tables have.
    """
    return {
        "fpl_code":                     e["code"],
        "snapshot_date":                day,
        "now_cost":                     e.get("now_cost"),
        "selected_by_percent":          _num(e.get("selected_by_percent")),
        "transfers_in_event":           e.get("transfers_in_event"),
        "transfers_out_event":          e.get("transfers_out_event"),
        "transfers_in":                 e.get("transfers_in"),
        "transfers_out":                e.get("transfers_out"),
        "total_points":                 e.get("total_points"),
        "event_points":                 e.get("event_points"),
        "form":                         _num(e.get("form")),
        "points_per_game":              _num(e.get("points_per_game")),
        "minutes":                      e.get("minutes"),
        "status":                       e.get("status"),
        "chance_of_playing_next_round": e.get("chance_of_playing_next_round"),
        "event_id":                     event_id,
        "scraped_at":                   datetime.now(timezone.utc).isoformat(),
    }


def _game_daily_row(boot: dict, day: str, current: int | None,
                    nxt: int | None) -> dict:
    """Game-wide state for one day.

    total_players is the denominator for effective ownership and moves daily,
    so a stored percentage is uninterpretable across weeks without it.
    game_settings / game_config / element_stats are config and label lists --
    no column earns its keep, but they are kept whole so nothing from
    bootstrap-static is thrown away.
    """
    return {
        "snapshot_date": day,
        "total_players": boot.get("total_players"),
        "current_event": current,
        "next_event":    nxt,
        "raw_json": {
            "game_settings": boot.get("game_settings"),
            "game_config":   boot.get("game_config"),
            "element_stats": boot.get("element_stats"),
        },
        "scraped_at": datetime.now(timezone.utc).isoformat(),
    }


def _fixture_row(f: dict, team_code_by_id: dict[int, int], season: int) -> dict:
    return {
        "season_start_year": season,
        "fixture_id":        f["id"],
        "event_id":          f.get("event"),
        "team_h_id":         f.get("team_h"),
        "team_a_id":         f.get("team_a"),
        "team_h_code":       team_code_by_id.get(f.get("team_h")),
        "team_a_code":       team_code_by_id.get(f.get("team_a")),
        "team_h_difficulty": f.get("team_h_difficulty"),
        "team_a_difficulty": f.get("team_a_difficulty"),
        "team_h_score":      f.get("team_h_score"),
        "team_a_score":      f.get("team_a_score"),
        "kickoff_time":      _ts(f.get("kickoff_time")),
        "finished":          f.get("finished"),
        "raw_json":          f,
        "scraped_at":        datetime.now(timezone.utc).isoformat(),
    }


# ─── change detection ───────────────────────────────────────────────────────

def diff_changes(elements: list[dict], event_id: int | None
                 ) -> tuple[list[dict], list[dict]]:
    """Compare incoming elements against stored state.

    Returns (price_changes, status_changes) — rows to APPEND. A player we have
    never seen produces no change rows: his first observation is a baseline,
    not a move. Recording one would invent a transition that never happened.
    """
    stored = {
        r["fpl_code"]: r
        for r in _read_all(
            "raw_fpl_elements",
            "fpl_code,now_cost,status,news,chance_of_playing_next_round",
        )
    }
    log.info(f"  {len(stored)} players already stored")

    now = datetime.now(timezone.utc).isoformat()
    prices, statuses = [], []

    for e in elements:
        prev = stored.get(e["code"])
        if prev is None:
            continue

        if prev["now_cost"] is not None and e["now_cost"] != prev["now_cost"]:
            prices.append({
                "fpl_code":   e["code"],
                "changed_at": now,
                "old_cost":   prev["now_cost"],
                "new_cost":   e["now_cost"],
                "event_id":   event_id,
            })

        new_news = e.get("news") or None
        old_news = prev.get("news") or None
        if e.get("status") != prev.get("status") or new_news != old_news:
            statuses.append({
                "fpl_code":   e["code"],
                "changed_at": now,
                "old_status": prev.get("status"),
                "new_status": e.get("status"),
                "old_news":   old_news,
                "new_news":   new_news,
                "chance_of_playing_next_round": e.get("chance_of_playing_next_round"),
                "news_added": _ts(e.get("news_added")),
                "event_id":   event_id,
            })

    return prices, statuses


# ─── main ───────────────────────────────────────────────────────────────────

def run(dry_run: bool = False) -> dict:
    log.info("FPL ingest starting")

    boot = fetch("bootstrap-static/")
    fixtures = fetch("fixtures/")

    elements = boot["elements"]
    teams = boot["teams"]
    events = boot["events"]
    team_code_by_id = {t["id"]: t["code"] for t in teams}
    season = _season_start_year(events)

    current = next((e["id"] for e in events if e.get("is_current")), None)
    nxt = next((e["id"] for e in events if e.get("is_next")), None)
    if current is None:
        current = nxt

    # UTC, matching the ~02:00 UTC schedule. Local dates would make the series
    # skip or double a day whenever the runner's zone crossed midnight
    # differently from the schedule.
    day = datetime.now(timezone.utc).date().isoformat()

    log.info(
        f"  {len(elements)} players | {len(teams)} clubs | "
        f"{len(events)} gameweeks | {len(fixtures)} fixtures | current GW {current}"
        f" | season {season}/{(season + 1) % 100:02d}"
    )
    log.info(f"  {boot.get('total_players'):,} FPL managers | series date {day}")

    prices, statuses = diff_changes(elements, current)
    log.info(f"  changes: {len(prices)} price, {len(statuses)} availability")
    for c in prices[:10]:
        log.info(f"    price  {c['fpl_code']}: {c['old_cost']} -> {c['new_cost']}")
    for c in statuses[:10]:
        log.info(f"    status {c['fpl_code']}: {c['old_status']} -> {c['new_status']}")

    if dry_run:
        log.info("DRY RUN — nothing written")
        return {"elements": len(elements), "teams": len(teams),
                "events": len(events), "fixtures": len(fixtures),
                "price_changes": len(prices), "status_changes": len(statuses),
                "daily_rows": len(elements), "total_players": boot.get("total_players"),
                "written": False}

    # Changes first. If the upsert below fails halfway, we would rather have
    # recorded a transition we can reconcile than lost one we cannot recover.
    if prices:
        _chunked_upsert("fpl_price_changes", prices, "id")
    if statuses:
        _chunked_upsert("fpl_status_changes", statuses, "id")

    _chunked_upsert("raw_fpl_teams", [_team_row(t) for t in teams], "fpl_team_code")
    _chunked_upsert("raw_fpl_events", [_event_row(e, season) for e in events],
                    "season_start_year,event_id")
    _chunked_upsert(
        "raw_fpl_elements",
        [_element_row(e, team_code_by_id) for e in elements],
        "fpl_code",
    )
    _chunked_upsert(
        "raw_fpl_fixtures",
        [_fixture_row(f, team_code_by_id, season) for f in fixtures],
        "season_start_year,fixture_id",
    )

    # Reference data. Small, near-static, but stored rather than hardcoded:
    # element_type was a bare 1-4 whose meaning lived only in a comment.
    _chunked_upsert("raw_fpl_element_types",
                    [_element_type_row(t) for t in boot["element_types"]], "element_type")
    _chunked_upsert("raw_fpl_chips", [_chip_row(c) for c in boot["chips"]], "chip_id")
    _chunked_upsert("raw_fpl_phases", [_phase_row(p) for p in boot["phases"]], "phase_id")

    # The daily series. This is what makes ownership answerable later --
    # selected_by_percent is overwritten in raw_fpl_elements every run, so
    # without this row today's number is gone tomorrow.
    _chunked_upsert("fpl_game_daily",
                    [_game_daily_row(boot, day, current, nxt)], "snapshot_date")
    _chunked_upsert(
        "fpl_player_daily",
        [_player_daily_row(e, day, current) for e in elements],
        "fpl_code,snapshot_date",
    )

    log.info("FPL ingest complete")
    return {"elements": len(elements), "teams": len(teams),
            "events": len(events), "fixtures": len(fixtures),
            "price_changes": len(prices), "status_changes": len(statuses),
            "daily_rows": len(elements), "total_players": boot.get("total_players"),
            "written": True}


def main() -> None:
    ap = argparse.ArgumentParser(description="Fantasy Premier League ingest")
    ap.add_argument("--dry-run", action="store_true",
                    help="Fetch and diff, but write nothing")
    args = ap.parse_args()
    run(dry_run=args.dry_run)


if __name__ == "__main__":
    main()
