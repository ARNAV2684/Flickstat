"""
Lens Data Platform — Master Pipeline Runner
=============================================
Runs all scrapers, resolvers, and enrichment in the correct dependency order.

FULL PIPELINE ORDER:
  Step 1  → Transfermarkt scraper        (raw_transfermarkt_teams, raw_transfermarkt_players)
  Step 2  → WhoScored profiles scraper   (raw_whoscored_player_profiles)
  Step 3  → WhoScored events scraper     (raw_whoscored_matches, raw_whoscored_events_players)
  Step 4  → Understat scraper            (raw_understat_player_profiles, raw_understat_matches, raw_understat_shots_players)
  Step 5  → Team resolver                (teams, team_external_ids)
  Step 6  → Player resolver              (players, player_external_ids, player_aliases)
  Step 7  → WS duplicate cleanup         (players, player_external_ids, player_aliases)
  Step 8  → Manual nickname merges       (players, player_external_ids, player_aliases)
  Step 9  → Match resolver               (matches, match_external_ids)
  Step 10 → TheSportsDB enrichment       (teams+players: badges, photos)

DAILY UPDATE PIPELINE (--daily):
  Step 1  → WhoScored stats update   → UPSERT goals, assists, rating totals
  Step 2  → WhoScored events         → INSERT new match events (since last date)
  Step 3  → Understat stats update   → UPSERT xG, xA totals
  Step 4  → Understat shots          → INSERT new match shots (since last date)
  Step 5  → WhoScored lineups        → INSERT new match lineups
  Step 6  → Player resolver (WS+US)  → MAP new player IDs to canonical players
  Step 7  → Match resolver           → INSERT only new unresolved matches

  Scrapers (1-5) all run before the resolvers (6-7), so a player first seen
  in today's lineups is named today rather than tomorrow.

Usage:
  python -m scripts.run_pipeline                          Full pipeline (all steps)
  python -m scripts.run_pipeline --steps 1,2,3,4          Scrapers only
  python -m scripts.run_pipeline --steps 5,6,7,8,9        Resolvers only
  python -m scripts.run_pipeline --steps 10               Re-run TSDB enrichment
  python -m scripts.run_pipeline --steps 6 --phase 4b     Player resolver WS phase only
  python -m scripts.run_pipeline --dry-run                Preview (no DB writes)
  python -m scripts.run_pipeline --stats                  Table counts only

  python -m scripts.run_pipeline --daily                  Daily update (auto-detects cutoff date)
  python -m scripts.run_pipeline --competition LALIGA --season 2026
  python -m scripts.run_pipeline --daily --competition LALIGA
"""

import argparse
import asyncio
import os
import sys
import time
from datetime import datetime, timedelta

import httpx

from config.settings import COMPETITIONS, DEFAULT_SEASON_START_YEAR, competition
from db.client import supabase
from utils.logger import get_logger

log = get_logger("pipeline")

DEFAULT_SEASON = DEFAULT_SEASON_START_YEAR


def competition_name_for(code: str) -> str:
    """Display name for a competition code — what the legacy
    matches.competition text column stores."""
    return competition(code)["name"]

STEP_NAMES = {
    1:  "Transfermarkt Scraper",
    2:  "WhoScored Profiles Scraper",
    3:  "WhoScored Events Scraper",
    4:  "Understat Scraper",
    5:  "Team Resolver",
    6:  "Player Resolver",
    7:  "WS Duplicate Cleanup",
    8:  "Manual Nickname Merges",
    9:  "Match Resolver",
    10: "TheSportsDB Enrichment",
}

# ORDER IS LOAD-BEARING: every scraper runs before the resolvers, so that
# everything scraped today is resolvable today.
#
# Lineups used to run last, AFTER the player resolver. Most players survived
# that because they are also in the events table, which is scraped at step 2 --
# but a player whose FIRST appearance is today, with no squad profile yet (a
# new signing), exists only in today's lineup rows. Those had not been written
# when the resolver ran, so he stayed unmapped and rendered "Unknown" until the
# next day's run. That is what left 43 players temporarily unnamed.
#
# Measured before the move: 285 players appear in lineups but never in events,
# and all 285 were unmapped.
#
# The numbers here are display only. `--steps` applies to the FULL pipeline;
# run_daily hardcodes range(1, 9) and ignores it, and the failure message tells
# you to re-run `--daily`, not a step number. Nothing invocable depends on
# them, which is why the runners below are named for what they DO rather than
# for their position -- moving one is then a change of call order, not a rename
# of every function after it.
DAILY_STEP_NAMES = {
    1: "WhoScored Stats Update   (UPSERT season totals)",
    2: "WhoScored Events         (INSERT new matches only)",
    3: "Understat Stats Update   (UPSERT xG/xA totals)",
    4: "Understat Shots          (INSERT new matches only)",
    5: "WhoScored Lineups        (INSERT new match lineups)",
    6: "Player Resolver (WS+US)  (MAP new player IDs)",
    7: "Match Resolver           (INSERT unresolved matches)",
    8: "BSD Shots Fallback       (shots Understat did not deliver)",
}

DEPENDENCIES = {
    5:  [1, 2, 3, 4],
    6:  [1, 2, 4],
    7:  [6],
    8:  [7],
    9:  [3, 4, 5],
    10: [5, 6, 7, 8],
}


# ─── HELPERS ─────────────────────────────────────────────────────────────────

def _banner(step: int, names: dict = STEP_NAMES):
    log.info("")
    log.info("=" * 60)
    log.info(f"  STEP {step}: {names[step]}")
    log.info("=" * 60)


def _success(step: int, elapsed: float):
    log.info(f"  OK Step {step} completed in {elapsed:.1f}s")


def _check_dependencies(steps: list[int]):
    for step in steps:
        missing = [d for d in DEPENDENCIES.get(step, []) if d not in steps]
        if missing:
            missing_names = ", ".join(f"{d} ({STEP_NAMES[d]})" for d in missing)
            log.warning(
                f"Step {step} ({STEP_NAMES[step]}) depends on: {missing_names} "
                f"— proceeding anyway (ensure raw data already exists in DB)"
            )


def _latest_date(table: str, date_col: str, filter_col: str | None = None) -> str | None:
    """
    Generic helper: returns the MAX date from a table's date column.
    Optional filter_col: if given, only rows where that column IS NOT NULL are considered.
    Returns ISO date string "YYYY-MM-DD" or None.
    """
    try:
        q = supabase.table(table).select(date_col).order(date_col, desc=True).limit(1)
        if filter_col:
            q = q.not_.is_(filter_col, "null")
        res = q.execute()
        if res.data:
            return str(res.data[0][date_col])[:10]
    except Exception as e:
        log.warning(f"Could not read latest date from {table}.{date_col}: {e}")
    return None


# ─── RESUME CUTOFFS ──────────────────────────────────────────────────────────
#
# Both cutoffs below are derived from the NEWEST match already scraped, and the
# scrapers keep only matches after that date. That is a cliff: one success on a
# later date buries every gap behind it, permanently, because the cutoff can
# only move forward.
#
# It has cost data three times.
#
#   WhoScored events   Sunderland v Fulham succeeded on 30 Aug and pushed the
#                      cutoff to 30 Aug, stranding the six other matches played
#                      that day. Real Madrid v Malaga was still missing four
#                      days later -- never re-requested, so not even a stale
#                      cache, just never asked for.
#
#   Understat shots    A 31 Aug match set the cutoff to 31 Aug and stranded
#                      every La Liga fixture from 24-30 Aug: 14 matches, nearly
#                      half the season, with no xG, xA or shots.
#
#   Lineups            The same shape, fixed separately in #201 by widening the
#                      window rather than by moving the cutoff.
#
# Each recovery needed a hand-run --since. Rather than make the cutoff smarter
# about which matches are missing -- which for Understat means reconciling two
# providers' fixture lists by club name, the exact thing that keeps breaking
# elsewhere -- the cutoff simply looks back a fortnight.
#
# That is safe because the cutoff is only an optimisation. Both scrapers
# already skip matches they have finished with (WhoScored: events AND a score;
# Understat: shots present), so re-considering a done match costs one set
# membership test, not a fetch. Widening the window buys self-healing for the
# price of iterating a few more rows.
#
# A gap older than the window still needs an explicit --since. Fourteen days
# covers a long weekend outage, an international break, or a scraper left
# broken for a week -- and if it is longer than that, someone has noticed.
RESUME_LOOKBACK_DAYS = 14


def _with_lookback(iso_date: str | None) -> str | None:
    """Wind a cutoff back so recent gaps stay in range. See above."""
    if not iso_date:
        return None
    try:
        d = datetime.strptime(iso_date[:10], "%Y-%m-%d").date()
    except ValueError:
        return iso_date
    return (d - timedelta(days=RESUME_LOOKBACK_DAYS)).isoformat()


def get_ws_events_cutoff(competition_code: str, season: int) -> str | None:
    """
    Latest match date with REAL events in raw_whoscored_matches, for THIS
    league and season.
    Ignores future fixtures that may have been inserted with only
    placeholder (null) events.  Joins through raw_whoscored_events_players
    to find the most recent match that has at least one event with a
    non-null player_id_ws.

    FILTERED BY LEAGUE AND SEASON, and served by rwep_resume_cutoff_idx
    (migration 0145). Unfiltered, this sorted the whole event table to find
    one row: on 2026-10-18 it took 9.1 s against PostgREST's 8 s limit, was
    killed, and the run fell back to a full-season scrape. It also returned
    whichever league had been scraped last, so a LaLiga run could set the
    Premier League's resume point. With the index it is a 1 ms read.
    """
    try:
        # Find the latest match_id that has real events (player_id_ws IS NOT NULL)
        ev = (supabase.table("raw_whoscored_events_players")
              .select("match_id_ws")
              .eq("competition_code", competition_code)
              .eq("season_start_year", season)
              .not_.is_("player_id_ws", "null")
              .order("scraped_at", desc=True)
              .limit(1)
              .execute())
        if not ev.data:
            return None
        match_id = ev.data[0]["match_id_ws"]
        # Resolve to a date
        m = (supabase.table("raw_whoscored_matches")
             .select("match_date")
             .eq("whoscored_match_id", int(match_id))
             .limit(1)
             .execute())
        if m.data:
            return _with_lookback(str(m.data[0]["match_date"])[:10])
    except Exception as e:
        log.warning(f"Could not detect WS events cutoff: {e}")
    return None


def get_us_shots_cutoff(competition_code: str, season: int) -> str | None:
    """
    Latest match date with Understat shots, for THIS league and season.

    Scoped like get_ws_events_cutoff, for the same reason: unscoped, it read
    whichever league's shots were scraped last, so a La Liga run could set the
    Premier League's resume point. The shot table has no league column, so
    this walks the league's matches newest first and stops at the first one
    that has shots.
    """
    try:
        matches = (
            supabase.table("raw_understat_matches")
            .select("match_id_us, match_date_us")
            .eq("competition_code", competition_code)
            .eq("season_us", str(season))
            .order("match_date_us", desc=True)
            .limit(100)
            .execute()
        ).data or []
        # Ten matches at a time keeps each answer (~30 shots a match) under
        # PostgREST's 1,000-row page, so no match with shots is cut off.
        for i in range(0, len(matches), 10):
            chunk = matches[i:i + 10]
            with_shots = {
                r["match_id_us"] for r in (
                    supabase.table("raw_understat_shots_players")
                    .select("match_id_us")
                    .in_("match_id_us", [m["match_id_us"] for m in chunk])
                    .execute()
                ).data or []
            }
            for m in chunk:
                if m["match_id_us"] in with_shots:
                    return _with_lookback(str(m["match_date_us"])[:10])
    except Exception as e:
        log.warning(f"Could not detect Understat shots cutoff: {e}")
    return None


def get_latest_match_date() -> str | None:
    """
    Latest PLAYED match date in the canonical matches table (home_score IS NOT NULL).
    Used only for the --stats display; individual daily steps use their own cutoffs.
    """
    return _latest_date("matches", "match_date", filter_col="home_score")


# ─── FULL PIPELINE STEP RUNNERS ──────────────────────────────────────────────

async def run_step_1(competition: str = "EPL", season: int = DEFAULT_SEASON):
    from scrapers.transfermarkt import main as tm_main
    await tm_main(competition_code=competition, season_start_year=season)


def run_step_2(competition: str = "EPL", season: int = DEFAULT_SEASON):
    from scrapers.whoscored_profiles import main as ws_profiles_main
    ws_profiles_main(competition_code=competition, season_start_year=season)


def run_step_3(since_date: str | None = None,
               competition: str = "EPL", season: int = DEFAULT_SEASON):
    # whoscored_events resolves its soccerdata reader AND the competition
    # tags it writes from one frozen config, so a run cannot fetch one
    # league and label the rows as another.
    from scrapers.whoscored_events import main as ws_events_main
    ws_events_main(since_date=since_date, competition_code=competition,
                   season_start_year=season)


async def run_step_4(matches_only: bool = False, since_date: str | None = None,
                     competition: str = "EPL", season: int = DEFAULT_SEASON):
    from scrapers.understat import main as us_main
    await us_main(matches_only=matches_only, since_date=since_date,
                  competition_code=competition, season_start_year=season)


def run_step_5(dry_run: bool = False, season: int = DEFAULT_SEASON,
               competition: str = "EPL"):
    from resolver.team_resolver import resolve_teams
    resolve_teams(dry_run=dry_run, season_start_year=season,
                  competition_code=competition)


def run_step_6(phase: str | None = None, competition: str = "EPL",
               season: int = DEFAULT_SEASON):
    from resolver.resolver_players import run as resolve_players
    resolve_players(phase=phase, competition_code=competition,
                    season_start_year=season)


def run_step_7():
    from resolver.cleanup_ws_dupes import run as cleanup_dupes
    cleanup_dupes()


def run_step_8():
    from resolver.manual_merges import run as manual_merges
    manual_merges()


def run_step_9(dry_run: bool = False, competition: str = "EPL"):
    from resolver.match_resolver import resolve_matches
    resolve_matches(dry_run=dry_run,
                    competition_name=competition_name_for(competition),
                    competition_code=competition)


def run_step_10(dry_run: bool = False):
    from enrichment.thesportsdb import enrich_teams, enrich_players
    enrich_teams(dry_run=dry_run)
    enrich_players(dry_run=dry_run)


# ─── DAILY UPDATE STEP RUNNERS ───────────────────────────────────────────────

def daily_ws_stats(competition: str = "EPL", season: int = DEFAULT_SEASON):
    """WhoScored stats update — UPSERT all player season totals."""
    from scrapers.whoscored_stats_update import main as ws_stats_main
    ws_stats_main(competition_code=competition, season_start_year=season)


def daily_ws_events(since_date: str | None = None,
                    competition: str = "EPL", season: int = DEFAULT_SEASON):
    """WhoScored events — INSERT new matches since cutoff date."""
    from scrapers.whoscored_events import main as ws_events_main
    # The competition and season were accepted here and then dropped, so a
    # daily run for any league scraped whatever the scraper defaults to.
    ws_events_main(since_date=since_date,
                   competition_code=competition,
                   season_start_year=season)


async def daily_us_stats(competition: str = "EPL", season: int = DEFAULT_SEASON):
    """Understat stats update — UPSERT all player xG/xA totals."""
    from scrapers.understat_stats_update import run_async as us_stats_run
    await us_stats_run(competition, season)


async def daily_us_shots(since_date: str | None = None,
                         competition: str = "EPL", season: int = DEFAULT_SEASON):
    """Understat shots — INSERT new match shots since cutoff date."""
    from scrapers.understat import main as us_main
    await us_main(matches_only=True, since_date=since_date,
                  competition_code=competition, season_start_year=season)


def daily_player_resolver(competition: str = "EPL", season: int = DEFAULT_SEASON):
    """Player resolver — MAP any new WS/US player IDs to canonical players."""
    from resolver.resolver_players import run as resolve_players
    # Run phases 4b (WhoScored) and 4c (Understat) only.
    # Phase 4a (Transfermarkt) is skipped — it creates canonical players,
    # which only happens during a full pipeline run.
    resolve_players(phase="4b", competition_code=competition,
                    season_start_year=season)
    resolve_players(phase="4c", competition_code=competition,
                    season_start_year=season)


def daily_match_resolver(dry_run: bool = False, competition: str = "EPL"):
    """Match resolver — INSERT only unresolved raw matches."""
    from resolver.match_resolver import resolve_matches
    # Unscoped, this stamps every Understat orphan with the default
    # competition. That is not hypothetical: it wrote eleven La Liga
    # fixtures into the Premier League table on 2026-08-23, which
    # migrations 0072 and 0073 then had to undo.
    resolve_matches(dry_run=dry_run,
                    competition_name=competition_name_for(competition),
                    competition_code=competition)


def daily_ws_lineups(competition: str = "EPL", season: int = DEFAULT_SEASON):
    """WhoScored lineups — INSERT lineups for newly scraped matches."""
    from scrapers.whoscored_lineups import main as ws_lineups_main
    ws_lineups_main(competition_code=competition, season_start_year=season)


# ─── BSD SHOTS FALLBACK (daily step 8) ──────────────────────────────────────
# Shots come from Understat. When it does not deliver them, BSD does, and the
# club_shots view (migration 0156) shows a BSD match's shots only while that
# match has none from Understat. So Understat still wins whenever it turns up,
# and falling back early costs nothing worse than xG values changing later.
#
# WHEN A MATCH FALLS BACK. Any finished match with no shots from either
# provider, if either:
#   - Understat was down this run (unreachable, or its holding page), so
#     during an outage shots arrive with no extra day of delay; or
#   - it was played BSD_FALLBACK_AFTER_DAYS or more ago. This covers a match
#     Understat never publishes while otherwise working, and a match whose page
#     failed. Plan decision D5 had no such rule, which would have left such a
#     match without shots for good (Sevilla v Osasuna, 25 Oct 2026, is one).
# Understat publishes overnight, so on a normal day the next morning's run
# finds its shots and BSD is never asked.
BSD_FALLBACK_AFTER_DAYS = 2


def matches_needing_bsd(gap: list[dict], understat_down: bool,
                        today: str) -> list[dict]:
    """Which shot-less finished matches BSD should cover now. See above."""
    if understat_down:
        return list(gap)
    t = datetime.strptime(today, "%Y-%m-%d").date()
    return [m for m in gap if m.get("match_date") and
            (t - datetime.strptime(str(m["match_date"])[:10], "%Y-%m-%d").date()).days
            >= BSD_FALLBACK_AFTER_DAYS]


def _missing_shots(competition: str, season: int) -> list[dict]:
    return supabase.rpc("get_matches_missing_shots", {
        "p_competition_code": competition,
        "p_season_start_year": season,
    }).execute().data or []


def daily_bsd_fallback(competition: str = "EPL", season: int = DEFAULT_SEASON,
                       understat_down: bool = False, dry_run: bool = False) -> dict:
    """BSD shots for the finished matches Understat has not covered.

    On a day with Understat healthy and nothing old missing, this makes one
    database call and no BSD requests.
    """
    from config.settings import BSD_FALLBACK_ENABLED

    if not BSD_FALLBACK_ENABLED:
        log.info("  BSD fallback is off (BSD_FALLBACK_ENABLED=false)")
        return {"needed": 0}
    if COMPETITIONS[competition].get("bsd") is None:
        log.info(f"  {competition} has no BSD league id; no fallback")
        return {"needed": 0}

    gap = _missing_shots(competition, season)
    today = datetime.now().strftime("%Y-%m-%d")
    eligible = matches_needing_bsd(gap, understat_down, today)
    log.info(f"  {len(gap)} finished matches without shots; "
             f"{len(eligible)} to fetch from BSD"
             f"{' (Understat is down)' if understat_down else ''}")
    for m in gap:
        if m not in eligible:
            log.info(f"    waiting for Understat: {m['home_team']} v {m['away_team']} "
                     f"({m['match_date']})")
    if not eligible:
        return {"needed": 0}
    if dry_run:
        for m in eligible:
            log.info(f"    [dry-run] would fetch {m['home_team']} v {m['away_team']} "
                     f"({m['match_date']})")
        return {"needed": len(eligible)}

    from scrapers import bsd_league
    from resolver import resolver_bsd

    dates = sorted(str(m["match_date"])[:10] for m in eligible)
    lo = (datetime.strptime(dates[0], "%Y-%m-%d") - timedelta(days=1)).strftime("%Y-%m-%d")
    hi = (datetime.strptime(dates[-1], "%Y-%m-%d") + timedelta(days=1)).strftime("%Y-%m-%d")
    bsd_league.fetch_league_events(competition, season, lo, hi)
    resolver_bsd.resolve_teams(competition, season)
    resolver_bsd.resolve_matches(competition, season)

    wanted = {m["lens_match_id"] for m in eligible}
    bridged = (supabase.table("match_external_ids")
               .select("external_id, lens_match_id")
               .eq("provider", "bsd")
               .in_("lens_match_id", list(wanted))
               .execute()).data or []
    result = bsd_league.run(sorted(int(b["external_id"]) for b in bridged))
    resolver_bsd.resolve_players(competition, season)

    still = [m for m in _missing_shots(competition, season)
             if m["lens_match_id"] in wanted]
    log.info(f"  BSD covered {len(eligible) - len(still)} of {len(eligible)} matches")
    for m in still:
        log.warning(f"    still without shots: {m['home_team']} v {m['away_team']} "
                    f"({m['match_date']}); retried next run")
    if result["failed"]:
        raise RuntimeError(f"BSD requests failed for events {result['failed']}")
    return {"needed": len(eligible), "covered": len(eligible) - len(still),
            "still_missing": len(still)}


# ─── STATS ───────────────────────────────────────────────────────────────────

def show_stats():
    tables = [
        ("raw_transfermarkt_teams",       "RAW"),
        ("raw_transfermarkt_players",     "RAW"),
        ("raw_whoscored_player_profiles", "RAW"),
        ("raw_whoscored_matches",         "RAW"),
        ("raw_whoscored_events_players",  "RAW"),
        ("raw_understat_player_profiles", "RAW"),
        ("raw_understat_matches",         "RAW"),
        ("raw_understat_shots_players",   "RAW"),
        ("raw_bsd_league_matches",        "RAW"),
        ("raw_bsd_league_shots",          "RAW"),
        ("raw_bsd_league_players",        "RAW"),
        ("teams",                         "CANONICAL"),
        ("team_external_ids",             "CANONICAL"),
        ("players",                       "CANONICAL"),
        ("player_external_ids",           "CANONICAL"),
        ("player_aliases",                "CANONICAL"),
        ("matches",                       "CANONICAL"),
        ("match_external_ids",            "CANONICAL"),
        ("raw_thesportsdb_teams",         "ENRICHMENT"),
        ("raw_thesportsdb_players",       "ENRICHMENT"),
    ]

    log.info("")
    log.info("=" * 60)
    log.info("  PIPELINE TABLE STATS")
    log.info("=" * 60)

    current_group = None
    for table, group in tables:
        if group != current_group:
            log.info(f"\n  [{group}]")
            current_group = group
        try:
            res = supabase.table(table).select("*", count="exact", head=True).execute()
            count = res.count if res.count is not None else "?"
        except Exception:
            count = "ERROR"
        log.info(f"    {table:<40} {count:>8} rows")

    try:
        res = (supabase.table("players")
               .select("*", count="exact", head=True)
               .not_.is_("photo_url", "null")
               .execute())
        log.info(f"\n  Players with photo_url: {res.count}")
    except Exception:
        pass

    try:
        res = (supabase.table("teams")
               .select("*", count="exact", head=True)
               .not_.is_("badge_url", "null")
               .execute())
        log.info(f"  Teams with badge_url:   {res.count}")
    except Exception:
        pass

    latest = get_latest_match_date()
    log.info(f"  Latest match date:      {latest or 'none'}")
    log.info("")


# ─── FULL PIPELINE ───────────────────────────────────────────────────────────

async def run_pipeline(
    steps: list[int],
    dry_run: bool = False,
    phase: str | None = None,
    competition_code: str = "EPL",
    season: int = DEFAULT_SEASON,
):
    started_at = datetime.now()
    log.info("")
    log.info("╔══════════════════════════════════════════════════════════╗")
    log.info("║          LENS DATA PLATFORM — MASTER PIPELINE           ║")
    log.info(f"║  Started:  {started_at.strftime('%Y-%m-%d %H:%M:%S')}                           ║")
    log.info(f"║  Steps:    {', '.join(str(s) for s in steps):<48} ║")
    log.info(f"║  Dry-run:  {'YES' if dry_run else 'NO':<48} ║")
    log.info(f"║  Comp:     {competition_code + ' ' + str(season):<48} ║")
    log.info("╚══════════════════════════════════════════════════════════╝")

    _check_dependencies(steps)

    total_start = time.time()

    for step in sorted(steps):
        _banner(step)
        t0 = time.time()

        try:
            if step == 1:
                await run_step_1(competition=competition_code, season=season)
            elif step == 2:
                run_step_2(competition=competition_code, season=season)
            elif step == 3:
                run_step_3(competition=competition_code, season=season)
            elif step == 4:
                await run_step_4(competition=competition_code, season=season)
            elif step == 5:
                run_step_5(dry_run=dry_run, season=season,
                           competition=competition_code)
            elif step == 6:
                run_step_6(phase=phase, competition=competition_code,
                           season=season)
            elif step == 7:
                if dry_run:
                    log.info("  [dry-run] Skipping WS duplicate cleanup")
                else:
                    run_step_7()
            elif step == 8:
                if dry_run:
                    log.info("  [dry-run] Skipping manual merges")
                else:
                    run_step_8()
            elif step == 9:
                run_step_9(dry_run=dry_run, competition=competition_code)
            elif step == 10:
                run_step_10(dry_run=dry_run)
            else:
                log.warning(f"  Unknown step {step} — skipping")
                continue

            _success(step, time.time() - t0)

        except KeyboardInterrupt:
            log.warning(f"\n  Pipeline interrupted at Step {step}.")
            sys.exit(1)

        except Exception as exc:
            log.error(f"  FAILED Step {step} ({STEP_NAMES[step]}) FAILED: {exc}")
            log.error(f"  Resume with:  python -m scripts.run_pipeline --steps {step}")
            sys.exit(1)

    total = time.time() - total_start
    log.info("")
    log.info("╔══════════════════════════════════════════════════════════╗")
    log.info("║                  PIPELINE COMPLETE OK                   ║")
    log.info(f"║  Total time: {total:.1f}s{' ' * (44 - len(f'{total:.1f}'))}║")
    log.info("╚══════════════════════════════════════════════════════════╝")

    if sorted(steps) == list(range(1, 11)):
        show_stats()


# ─── DAILY PIPELINE ──────────────────────────────────────────────────────────

# THE UNDERSTAT STEPS DO NOT STOP THE RUN. Understat's server refused
# connections from every network on 2026-11-03, and because any failed step
# used to exit on the spot, the resolver never ran: 20 finished matches sat on
# the site with no score, although WhoScored already had all 20 (the resolver
# prefers WhoScored's score and only falls back to Understat's). One provider
# being down should cost that provider's data, not the whole matchday.
#
# Nothing is lost by carrying on. The resolver links the Understat match
# whenever it appears, and get_us_shots_cutoff() looks back RESUME_LOOKBACK_DAYS,
# so the next run that reaches Understat catches up. WhoScored steps stay
# fatal, because it is the master source and everything after it depends on
# what it wrote.
#
# Two cases, two colours. A KNOWN OUTAGE (understat_reachable() says down or
# holding page before the run starts) skips steps 3-4 with a warning and the
# run stays green: BSD covers the shots, and a run that went red every night
# for weeks over the same outage taught everyone to ignore red (Dec 2026). An
# UNEXPECTED FAILURE (Understat reachable, a step still breaks) is a real fault
# and the run ends red, the same rule as the cache refresh below.
UNDERSTAT_STEPS = frozenset({3, 4})
# The BSD fallback is a soft step for the same reason: a BSD failure costs the
# fallback shots, not the matchday.
BSD_STEPS = frozenset({8})


async def run_daily(competition_code: str = "EPL", dry_run: bool = False,
                    season: int = DEFAULT_SEASON):
    """
    Daily incremental update pipeline.

    Automatically detects the latest match date in the DB and only
    scrapes match events/shots for matches played after that date.
    Player season totals (goals, assists, xG etc.) are always fully
    upserted since they accumulate with every gameweek.

    Tables updated:
      raw_whoscored_player_profiles  ← UPSERT (season totals)
      raw_whoscored_matches          ← INSERT new matches
      raw_whoscored_events_players   ← INSERT new match events
      raw_understat_player_profiles  ← UPSERT (xG/xA totals)
      raw_understat_matches          ← INSERT new matches
      raw_understat_shots_players    ← INSERT new match shots
      matches                        ← INSERT new canonical matches
      match_external_ids             ← INSERT new mappings
    """
    started_at = datetime.now()

    # Each step detects its own cutoff independently from its own source table.
    # This prevents one stale/future date from blocking all steps.
    ws_events_since  = get_ws_events_cutoff(competition_code, season)   # latest date with events, this league
    us_shots_since   = get_us_shots_cutoff(competition_code, season)   # latest date with shots, this league
    display_since    = get_latest_match_date()  # for display only (latest played match)

    log.info("")
    log.info("╔══════════════════════════════════════════════════════════╗")
    log.info("║         LENS DATA PLATFORM — DAILY UPDATE               ║")
    log.info(f"║  Started:      {started_at.strftime('%Y-%m-%d %H:%M:%S')}                       ║")
    log.info(f"║  Competition:  {competition_code + ' ' + str(season):<45} ║")
    log.info(f"║  Latest played:{display_since or 'none':<45} ║")
    log.info(f"║  WS events since: {ws_events_since or 'none (full scrape)':<42} ║")
    log.info(f"║  US shots since:  {us_shots_since or 'none (full scrape)':<42} ║")
    log.info(f"║  Dry-run:      {'YES' if dry_run else 'NO':<45} ║")
    log.info("╚══════════════════════════════════════════════════════════╝")

    total_start = time.time()

    # Steps that failed but did not stop the run. See UNDERSTAT_STEPS.
    soft_failures: list[str] = []
    # Steps skipped because their provider is known to be down. Logged as a
    # warning, not a failure: the run stays green. See UNDERSTAT_STEPS.
    skipped_steps: list[str] = []

    # One cheap request before any browser starts. When Understat is down, or
    # up but serving its holding page, steps 3 and 4 are skipped instead of
    # each burning several browser timeouts, and step 8 covers the shots from
    # BSD straight away.
    understat_down = False
    if not dry_run:
        from scrapers.understat import understat_reachable
        understat_down = not understat_reachable(competition_code, season)
        if understat_down:
            log.warning("  Understat has no match data this run; "
                        "skipping steps 3-4, BSD covers shots in step 8")

    for step in range(1, 9):
        _banner(step, DAILY_STEP_NAMES)
        t0 = time.time()

        try:
            if step == 1:
                if dry_run:
                    log.info("  [dry-run] Skipping WhoScored stats update")
                else:
                    daily_ws_stats(competition=competition_code, season=season)

            elif step == 2:
                if dry_run:
                    log.info(f"  [dry-run] Would scrape WS events since {ws_events_since}")
                else:
                    daily_ws_events(since_date=ws_events_since,
                                    competition=competition_code, season=season)

            elif step in UNDERSTAT_STEPS and understat_down:
                # A known outage, not a fault: skipped with a warning and the
                # run stays green. See UNDERSTAT_STEPS.
                log.warning("  SKIPPED: Understat has no match data (down or holding page)")
                skipped_steps.append(DAILY_STEP_NAMES[step])
                continue

            elif step == 3:
                if dry_run:
                    log.info("  [dry-run] Skipping Understat stats update")
                else:
                    await daily_us_stats(competition=competition_code, season=season)

            elif step == 4:
                if dry_run:
                    log.info(f"  [dry-run] Would scrape US shots since {us_shots_since}")
                else:
                    await daily_us_shots(since_date=us_shots_since,
                                         competition=competition_code, season=season)

            elif step == 5:
                if dry_run:
                    log.info("  [dry-run] Skipping WhoScored lineups")
                else:
                    daily_ws_lineups(competition=competition_code, season=season)

            elif step == 6:
                if dry_run:
                    log.info("  [dry-run] Skipping player resolver")
                else:
                    daily_player_resolver(competition=competition_code, season=season)

            elif step == 7:
                daily_match_resolver(dry_run=dry_run, competition=competition_code)

            elif step == 8:
                daily_bsd_fallback(competition=competition_code, season=season,
                                   understat_down=understat_down, dry_run=dry_run)

            _success(step, time.time() - t0)

        except KeyboardInterrupt:
            log.warning(f"\n  Daily update interrupted at Step {step}.")
            sys.exit(1)

        except Exception as exc:
            log.error(f"  FAILED Daily Step {step} ({DAILY_STEP_NAMES[step]}) FAILED: {exc}")
            if step in UNDERSTAT_STEPS:
                log.error("  Continuing without Understat. Results still reach the site;")
                log.error("  shots come from BSD in step 8, and xG totals catch up on")
                log.error("  the next run that reaches Understat.")
                if step == 4:
                    understat_down = True
                soft_failures.append(DAILY_STEP_NAMES[step])
                continue
            if step in BSD_STEPS:
                log.error("  Continuing without the BSD fallback; it retries next run.")
                soft_failures.append(DAILY_STEP_NAMES[step])
                continue
            log.error("  Fix the error above and re-run --daily")
            sys.exit(1)

    total = time.time() - total_start
    log.info("")
    log.info("╔══════════════════════════════════════════════════════════╗")
    if soft_failures:
        log.info("║          DAILY UPDATE FINISHED WITH FAILED STEPS        ║")
    elif skipped_steps:
        log.info("║        DAILY UPDATE COMPLETE OK (STEPS SKIPPED)         ║")
    else:
        log.info("║               DAILY UPDATE COMPLETE OK                  ║")
    log.info(f"║  Total time: {total:.1f}s{' ' * (44 - len(f'{total:.1f}'))}║")
    log.info("╚══════════════════════════════════════════════════════════╝")

    show_stats()

    # Refresh materialized views + team analytics cache in Supabase
    caches_ok = _refresh_db_caches()

    # Bust the frontend cache so visitors see fresh data.
    #
    # Still revalidated even when the refresh above failed: the scrapers DID
    # land new matches and stats, and withholding those to punish a failed
    # view refresh would leave the whole site a day behind over one broken
    # part of it.
    await _revalidate_frontend()

    # ...but the run is red. Exiting non-zero here rather than at the point of
    # failure is what lets the revalidation above still happen, and it is the
    # same rule the rest of this pipeline follows: a step that did not do its
    # job does not get to report success. cron-job.org surfaces the non-zero
    # exit, which a log line nobody reads does not.
    if not caches_ok:
        log.error("")
        log.error("  Daily update finished with a FAILED cache refresh.")
    for name in skipped_steps:
        log.warning(f"  Skipped (provider down, not a failure): {name}")
    for name in soft_failures:
        log.error(f"  Daily update finished with a FAILED step: {name}")
    if soft_failures or not caches_ok:
        sys.exit(1)


# ─── DATABASE CACHE REFRESH ─────────────────────────────────────────────────

def _refresh_db_caches() -> bool:
    """
    Refresh all materialized views and pre-computed caches in Supabase.

    Returns True on success, False on failure. The caller fails the run on
    False — this used to log a warning and return, so a refresh that never
    happened looked identical to one that did.

    Split into three RPC calls rather than one — see the comment in the body;
    a single call shares one 8s statement timeout and was failing nightly.

    This updates:
      - percentile_floor_cache (the per-season minutes floor mv_player_radar
                                filters on; must be rebuilt FIRST)
      - mv_player_radar        (player radar chart percentiles)
      - mv_player_role_radar   (same rates re-ranked within a fine-grained
                                role — feeds Flickstat Grades; refreshed
                                after mv_player_radar, which it derives from)
      - mv_team_press_height   (league-wide press height ranking)
      - mv_team_foul_data      (league-wide foul stats)
      - team_analytics_cache   (full team analytics JSONB per team)

    Must run AFTER scrapers finish and BEFORE frontend cache revalidation,
    so that when Next.js re-renders pages it reads fresh pre-computed data.
    """
    log.info("")
    log.info("  Refreshing database caches (materialized views + team analytics)...")

    # THREE CALLS, NOT ONE, AND THAT IS THE WHOLE POINT.
    #
    # supabase.rpc() runs as the `authenticator` role, which carries
    # statement_timeout=8s. refresh_all_caches() does every refresh in a
    # single statement, so all of them shared that 8s and the La Liga
    # pipeline failed two nights running with 57014 "canceling statement due
    # to statement timeout" — 5.88s of work on an idle database, run here on
    # one that has just absorbed a full scrape.
    #
    # The timeout cannot be widened from inside the function: PostgreSQL arms
    # the timer when the calling statement starts, so a SET LOCAL within it is
    # a no-op (verified — it still died at 1s while setting 120s internally).
    # Each rpc() is its own statement, so splitting gives each step a fresh
    # 8s. The largest was ~1.3s at the time.
    #
    # That stopped being enough: mv_player_radar counts every event row, so it
    # grows through the season and alone reached 8.68s by 2026-11-04. Since
    # migration 0150 service_role has its own 60s statement_timeout, so these
    # calls no longer inherit authenticator's 8s. The split stays, because each
    # step still gets its own budget and a failure names the step.
    #
    # Order is load-bearing: floors feed mv_player_radar's WHERE clause, and
    # mv_player_role_radar derives from mv_player_radar.
    #
    # "current clubs" (migration 0169) runs first: a player WhoScored knows
    # but Transfermarkt has not scraped (academy call-ups) gets his club from
    # his latest match, so his page and the scatter (which joins on it) see
    # him. Transfermarkt stays the authority wherever it knows the player.
    #
    # "attack routes" (migration 0165) recomputes the match page's How They
    # Attacked numbers for the last 14 days of matches plus any match still
    # missing them. It reads club_shots, so it must come after the shot
    # scrapers (Understat and the BSD fallback); about 0.15s a match.
    # "zone control" (migration 0166) does the same for the Zone Dominance
    # card: nine zones per side, by half and game state, keepers excluded.
    # "player actions" (migration 0167) recounts each player's progressive
    # passes and carries, tackles and interceptions for the home page's
    # Season Player Comparison; about 4s a league for the full season.
    steps = (
        ("current clubs",     "refresh_current_team_from_whoscored"),
        ("percentile floors", "refresh_percentile_floors"),
        ("player radars",     "refresh_radar_caches"),
        ("team caches",       "refresh_team_caches"),
        ("attack routes",     "refresh_club_match_flanks"),
        ("zone control",      "refresh_club_match_zones"),
        ("player actions",    "refresh_club_player_season_actions"),
    )

    try:
        for label, fn in steps:
            supabase.rpc(fn).execute()
            log.info(f"    OK {label}")
        log.info("  OK Database caches refreshed successfully")
        return True
    except Exception as e:
        log.error(f"  FAILED Database cache refresh failed: {e}")
        log.error("  Percentiles, radars and Flickstat Grades are now computed")
        log.error("  from the PREVIOUS run's rates while every other panel on the")
        log.error("  page shows today's. The run is marked failed rather than")
        log.error("  warned about, because a stale MV is invisible on the page:")
        log.error("  a La Liga floor of 360 minutes sat behind a view still")
        log.error("  holding 270 for weeks without anyone noticing.")
        return False


# ─── FRONTEND CACHE REVALIDATION ────────────────────────────────────────────

async def _revalidate_frontend():
    """
    Call the Next.js on-demand revalidation endpoint to bust stale caches
    after the daily pipeline finishes. Uses stale-while-revalidate ("max")
    so visitors get instant pages while fresh data loads in the background.

    Requires REVALIDATE_SECRET env var (same value as in Vercel env vars).
    """
    secret = os.environ.get("REVALIDATE_SECRET")
    base_url = os.environ.get("FRONTEND_URL", "https://www.flickstat.com")

    if not secret:
        log.warning("  REVALIDATE_SECRET not set — skipping frontend cache revalidation")
        return

    url = f"{base_url}/api/revalidate"
    tags = ["player", "match", "standings", "landing", "team", "media"]

    log.info("")
    log.info("  Revalidating frontend cache...")
    log.info(f"  URL:  {url}")
    log.info(f"  Tags: {', '.join(tags)}")

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            resp = await client.post(
                url,
                json={"tags": tags},
                headers={"Authorization": f"Bearer {secret}"},
            )
        if resp.status_code == 200:
            data = resp.json()
            log.info(f"  OK Revalidated: {data.get('revalidated', [])}")
        else:
            log.warning(f"  Revalidation failed ({resp.status_code}): {resp.text}")
    except Exception as e:
        log.warning(f"  Revalidation request failed: {e}")


# ─── CLI ─────────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(
        description="Lens Data Platform — Master Pipeline Runner",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python -m scripts.run_pipeline                      Full pipeline
  python -m scripts.run_pipeline --steps 1,2,3,4      Scrapers only
  python -m scripts.run_pipeline --steps 5,6,7,8,9    Resolvers only
  python -m scripts.run_pipeline --steps 10           Re-run TSDB enrichment
  python -m scripts.run_pipeline --steps 6 --phase 4b WS player resolution only
  python -m scripts.run_pipeline --dry-run            Preview (no DB writes)
  python -m scripts.run_pipeline --stats              Table counts only

  python -m scripts.run_pipeline --daily              Daily update (EPL, auto-detect date)
  python -m scripts.run_pipeline --daily --competition LALIGA
        """,
    )
    parser.add_argument(
        "--steps",
        type=str,
        default=",".join(str(i) for i in range(1, 11)),
        help="Comma-separated step numbers for full pipeline (default: 1-10)",
    )
    parser.add_argument(
        "--daily",
        action="store_true",
        help="Run daily incremental update (auto-detects cutoff date)",
    )
    parser.add_argument(
        "--competition",
        type=str,
        default="EPL",
        choices=sorted(COMPETITIONS.keys()),
        help="Competition code from the settings registry (default: EPL)",
    )
    parser.add_argument(
        "--season",
        type=int,
        default=DEFAULT_SEASON,
        help=f"Season starting year, e.g. 2026 for 2026/27 (default: {DEFAULT_SEASON})",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview without writing to DB",
    )
    parser.add_argument(
        "--phase",
        type=str,
        choices=["4a", "4b", "4c"],
        default=None,
        help="Player resolver phase (only when step 6 is selected)",
    )
    parser.add_argument(
        "--stats",
        action="store_true",
        help="Print current table row counts and exit",
    )
    args = parser.parse_args()

    if args.stats:
        show_stats()
        return

    if args.daily:
        asyncio.run(run_daily(competition_code=args.competition,
                              dry_run=args.dry_run, season=args.season))
        return

    steps = [int(s.strip()) for s in args.steps.split(",")]
    invalid = [s for s in steps if s not in STEP_NAMES]
    if invalid:
        log.error(f"Invalid step numbers: {invalid}. Valid steps: 1–10")
        sys.exit(1)

    asyncio.run(run_pipeline(steps, dry_run=args.dry_run, phase=args.phase,
                             competition_code=args.competition, season=args.season))


if __name__ == "__main__":
    main()
