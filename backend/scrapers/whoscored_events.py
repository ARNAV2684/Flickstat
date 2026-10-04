"""
Lens Data Platform — Script 2b: WhoScored Match Events Scraper
==============================================================
Target:  Premier League match events (2025/26 season)
Output:  raw_whoscored_events_players table ONLY

Method:
  soccerdata library → WhoScored internal API (UC browser, bypasses Cloudflare)
  Same approach confirmed working in Lens v1 for EPL, La Liga, Bundesliga.

Architecture (v2 changes from v1):
  - NO player mapping — store raw player_id_ws only (resolver handles this later)
  - Inserts into whoscored_matches (not matches)
  - Inserts into raw_whoscored_events_players (not match_events)
  - match_id_ws is the raw WhoScored integer — no UUID FK

Resume protection:
  Checks whoscored_matches for already-processed match IDs before scraping.
  Safe to re-run at any time — skips completed matches.

Usage:
    python -m scrapers.whoscored_events

Notes:
  - Future fixtures return 0 events → skipped automatically
  - soccerdata fetches schedule once and caches it (no_cache=False)
  - Sleep 4-7s between matches, 90s retry on rate limit block
"""

import json
import time
import random
from datetime import date

import pandas as pd
import soccerdata as sd
from dataclasses import dataclass

from db.client import supabase
from utils.logger import get_logger
from config.settings import competition, DEFAULT_SEASON_START_YEAR

logger = get_logger("scrapers.whoscored_events")

# ─── CONFIG ─────────────────────────────────────────────────────────────────

# Competition and season are chosen at RUN time, not import time. They used
# to be module constants, which meant this scraper could only ever produce
# Premier League data — the single largest blocker to covering a second
# league, because this one module is the source of fixtures, results and
# every event-derived visualisation.
#
# The safety property the constants gave us is preserved deliberately. The
# soccerdata reader and the competition/season tags written onto every row
# are read from the SAME frozen config object, so a run cannot fetch one
# league and label the rows as another. That was the whole point of the old
# comment on the events insert, and it survives the change intact.

BATCH_SIZE    = 500            # events per Supabase upsert call
SLEEP_RANGE   = (4, 7)         # seconds between matches
RETRY_SLEEP   = 90             # seconds to wait after rate limit block

# ─── RUNTIME CONFIG ─────────────────────────────────────────────────────────

@dataclass(frozen=True)
class ScrapeConfig:
    """Everything a run needs, resolved together so it cannot disagree."""
    competition_code: str      # our code, e.g. "EPL"
    competition_name: str      # legacy matches.competition text, e.g. "Premier League"
    league: str                # soccerdata key, e.g. "ENG-Premier League"
    season: str                # soccerdata season key, e.g. "2026"
    season_start_year: int
    reader: "sd.WhoScored"


_CFG: ScrapeConfig | None = None


def configure(competition_code: str, season_start_year: int) -> ScrapeConfig:
    """Build the run config and the soccerdata reader from one source.

    A competition with no soccerdata key raises rather than falling back —
    the same rule as teams_for() in whoscored_profiles.py. Silently scraping
    the Premier League and tagging it as La Liga is the failure mode this
    guards, and it is not hypothetical: it is exactly what the hardcoded
    constants would have done the first time someone passed --competition.
    """
    global _CFG
    comp = competition(competition_code)
    league = comp.get("soccerdata")
    if not league:
        raise ValueError(
            f"{competition_code} has no soccerdata league key, so WhoScored "
            f"events cannot be scraped for it. Add one to COMPETITIONS in "
            f"config/settings.py first."
        )

    season = str(season_start_year)
    _CFG = ScrapeConfig(
        competition_code=competition_code,
        competition_name=comp["name"],
        league=league,
        season=season,
        season_start_year=season_start_year,
        reader=sd.WhoScored(leagues=league, seasons=season, no_cache=False),
    )
    return _CFG


def cfg() -> ScrapeConfig:
    if _CFG is None:
        raise RuntimeError(
            "whoscored_events is not configured — call configure() or main() "
            "before using the scraper."
        )
    return _CFG

# ─── HELPERS ────────────────────────────────────────────────────────────────

def _clean(val):
    """Return None for NaN/NA, otherwise return value as-is."""
    if pd.isna(val):
        return None
    return val


def _safe_float(val):
    if pd.isna(val):
        return None
    try:
        return float(val)
    except Exception:
        return None


def _safe_int(val):
    if pd.isna(val):
        return None
    try:
        return int(val)
    except Exception:
        return None


# ─── LOAD SCHEDULE ──────────────────────────────────────────────────────────

def load_schedule() -> tuple[list[int], dict]:
    """
    Fetch full season schedule via soccerdata.
    Returns (match_id_list, schedule_map).
    schedule_map: { game_id: schedule_row }
    """
    logger.info("Fetching schedule...")

    try:
        schedule = cfg().reader.read_schedule(force_cache=False).reset_index()
    except Exception as e:
        logger.warning(f"Schedule fetch failed: {e} — retrying in 60s...")
        time.sleep(60)
        schedule = cfg().reader.read_schedule(force_cache=False).reset_index()

    schedule_map = {
        int(row["game_id"]): row
        for _, row in schedule.iterrows()
    }

    logger.info(f"Found {len(schedule_map)} matches in schedule")
    return list(schedule_map.keys()), schedule_map


# ─── INSERT MATCH ────────────────────────────────────────────────────────────

def ws_payload_path(game_id: int):
    """Where soccerdata cached this match's full WhoScored payload.

    Mirrors soccerdata's own filemask, "events/{league}_{season}/{id}.json",
    and takes the league and season keys off the reader rather than
    rebuilding them: our season is "2026" where soccerdata's is "2627", and
    guessing that mapping is how the path silently points at nothing.
    """
    r = cfg().reader
    return r.data_dir / "events" / f"{r.leagues[0]}_{r.seasons[0]}" / f"{game_id}.json"


def drop_stale_payload(game_id: int, why: str) -> None:
    """Delete the cached payload so the next run actually re-fetches.

    soccerdata caches whatever it got, and every later run reads that same
    file back. Any path that REJECTS a payload therefore has to delete it,
    or "will retry on the next run" is not true and the match is stuck for
    good.

    This used to live inline in the completeness guard alone, which is why
    only one of the three rejection paths healed. A match caught MID-play
    hit that guard, dropped its file and recovered; a match fetched BEFORE
    kickoff returned an empty array, took one of the other two exits, and
    kept its empty file forever. Barcelona v Rayo still had a 4-byte "[]"
    on disk from exactly that.
    """
    stale = ws_payload_path(game_id)
    try:
        if stale.exists():
            stale.unlink()
            logger.info(f"  Dropped the {why} payload for {game_id} "
                        f"so the next run re-fetches it")
    except OSError as e:
        logger.warning(f"  Could not drop stale payload {stale}: {e}")


def fetch_ws_score(game_id: int) -> tuple[int | None, int | None]:
    """
    WhoScored's own full-time score for a match, or (None, None).

    Read from the match payload rather than counted from is_goal events,
    because counting is wrong twice: WhoScored files an own goal under the
    scoring player's team (Brighton 4-0 Aston Villa derives as 3-1), and its
    events feed names clubs differently from its schedule feed ("Man City"
    vs "Manchester City"), so goals fail to join to a side at all.
    Reconstructing reproduced 17 of 22 known results; this states it.

    NOT via read_events(output_fmt="raw"). That looks like the right API and
    is not: it returns json_data["events"] only — the events array, without
    the home/away objects the score lives in. Asking it for ["home"] raises
    TypeError, which an over-broad except turned into "no score" for all 380
    matches without a single complaint in the log.

    The file is read straight from soccerdata's cache, which read_events()
    has just populated for this exact match, so this costs a disk read.
    """
    path = ws_payload_path(game_id)
    if not path.exists():
        logger.warning(f"  No cached payload at {path} — cannot read score")
        return None, None

    try:
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
    except (OSError, json.JSONDecodeError) as e:
        logger.warning(f"  Could not read payload for {game_id}: {e}")
        return None, None

    # Unplayed fixtures are cached as a literal null.
    if not isinstance(data, dict):
        return None, None

    try:
        return (int(data["home"]["scores"]["fulltime"]),
                int(data["away"]["scores"]["fulltime"]))
    except (KeyError, TypeError, ValueError) as e:
        # Abandoned or in-progress matches genuinely have no full-time score,
        # but say so — silence here is what hid the bug above.
        logger.warning(f"  No fulltime score in payload for {game_id}: {e}")
        return None, None


def insert_match(match_row, home_score=None, away_score=None) -> None:
    """
    Upsert a match row into raw_whoscored_matches.
    Returns nothing — we use whoscored_match_id directly as FK in events,
    not a UUID.
    """
    # soccerdata hands us a tz-aware UTC timestamp — read_schedule()["date"] is
    # datetime64[ns, UTC], already converted from WhoScored's Europe/London
    # startTime — so we do no timezone arithmetic of our own here.
    #
    # match_date takes the UTC calendar date EXPLICITLY rather than letting
    # Postgres cast the full timestamp. That cast resolves against whatever the
    # session timezone happens to be, which is a silent dependency: a late
    # kickoff could land on either side of midnight depending on who ran the
    # scraper. This was already true before kickoff_utc existed; naming the
    # .date() makes it deterministic.
    kickoff = match_row["date"] if pd.notna(match_row["date"]) else None

    payload = {
        "whoscored_match_id": int(match_row["game_id"]),
        "competition":        cfg().competition_name,
        "season":             cfg().season,
        "match_date":         kickoff.date().isoformat() if kickoff is not None else None,
        "kickoff_utc":        kickoff.isoformat() if kickoff is not None else None,
        "home_team":          str(match_row["home_team"])
                              if pd.notna(match_row["home_team"]) else None,
        "away_team":          str(match_row["away_team"])
                              if pd.notna(match_row["away_team"]) else None,
    }

    # Only write scores we actually have. Sending None on a future-fixture
    # pass would null out a result already stored by an earlier run.
    if home_score is not None and away_score is not None:
        payload["home_score_ws"] = home_score
        payload["away_score_ws"] = away_score

    supabase.table("raw_whoscored_matches") \
        .upsert(payload, on_conflict="whoscored_match_id") \
        .execute()


# ─── RESUME PROTECTION ──────────────────────────────────────────────────────

def matches_with_score() -> set[int]:
    """whoscored_match_ids that already have WhoScored's own full-time score."""
    ids = set()
    offset = 0
    while True:
        res = (supabase.table("raw_whoscored_matches")
               .select("whoscored_match_id")
               .not_.is_("home_score_ws", "null")
               .range(offset, offset + 999)
               .execute())
        if not res.data:
            break
        ids.update(int(m["whoscored_match_id"]) for m in res.data)
        if len(res.data) < 1000:
            break
        offset += 1000
    return ids


def get_existing_matches() -> set[int]:
    """
    Return set of whoscored_match_ids that are genuinely finished with.

    "Done" means events AND a recorded score, not events alone.

    Events alone was the old rule, and it made the score backfill
    impossible: every played match already has events, so every played
    match was skipped, and fetch_ws_score() never ran for any of them. A
    re-run processed the 357 future fixtures — which have no score by
    definition — and skipped the 23 that needed one.

    Scoring the match is now part of processing it, so it belongs in the
    definition of done. This self-heals: the matches missing a score are
    picked up on the next run, and skipped cheaply on every run after.

    Uses an RPC to get distinct match IDs efficiently (avoids pulling 400K+ rows).
    Falls back to checking raw_whoscored_matches if the RPC doesn't exist yet.
    """
    # Fast path: get distinct match IDs from the events table
    try:
        res = supabase.rpc("get_scraped_match_ids").execute()
        with_events = {int(m["match_id_ws"]) for m in res.data}
        existing = with_events & matches_with_score()
        logger.info(f"Already processed: {len(existing)} matches "
                    f"(events + score); {len(with_events) - len(existing)} "
                    f"have events but no score and will be revisited")
        return existing
    except Exception:
        logger.warning("RPC get_scraped_match_ids not found — falling back to metadata check")

    # Fallback: check raw_whoscored_matches (old behavior)
    existing = set()
    offset = 0

    while True:
        res = supabase.table("raw_whoscored_matches") \
            .select("whoscored_match_id") \
            .range(offset, offset + 999) \
            .execute()

        if not res.data:
            break

        for m in res.data:
            existing.add(int(m["whoscored_match_id"]))

        if len(res.data) < 1000:
            break

        offset += 1000

    logger.info(f"Already processed: {len(existing)} matches (metadata only — fallback)")
    return existing


# ─── PROCESS MATCH ──────────────────────────────────────────────────────────

def process_match(game_id: int, match_row) -> None:
    """
    Fetch all events for a match and insert into raw_whoscored_events_players.
    Stores raw player_id_ws only — no player mapping (resolver handles that).
    """
    logger.info(f"Processing match {game_id} "
                f"({match_row.get('home_team', '?')} vs {match_row.get('away_team', '?')})")

    # ── Always record match metadata (so upcoming fixtures section works) ──
    insert_match(match_row)

    # ── Skip future fixtures: don't waste 2-3 min loading an empty page ──
    match_date = match_row.get("date")
    if pd.notna(match_date) and match_date.date() > date.today():
        logger.info(f"Future fixture {game_id} — metadata saved, skipping event fetch")
        return

    # ── Fetch events with retry ──
    try:
        events = cfg().reader.read_events(match_id=[game_id]).reset_index(drop=True)
    except Exception:
        logger.warning("Rate limited — sleeping 90s...")
        time.sleep(RETRY_SLEEP)
        try:
            events = cfg().reader.read_events(match_id=[game_id]).reset_index(drop=True)
        except Exception:
            logger.error(f"Failed to fetch events for {game_id} — skipping")
            return

    # ── Skip if events came back empty (safety net for edge cases) ──
    if len(events) == 0:
        logger.info(f"No events for {game_id} — skipping")
        # An empty array is what WhoScored serves BEFORE kickoff. Cached, it
        # would be read back as "no events" on every future run.
        drop_stale_payload(game_id, "empty")
        return

    # ── Record the score now that the payload is cached ──
    # Second upsert rather than one deferred write: the metadata insert above
    # has to happen before the future-fixture return, and a played match is
    # the only case where a score exists at all.
    home_score, away_score = fetch_ws_score(game_id)
    if home_score is not None:
        insert_match(match_row, home_score, away_score)
        logger.info(f"  Score {home_score}-{away_score} recorded from WhoScored")

    has_real_events = events["player_id"].notna().any() if "player_id" in events.columns else False
    if not has_real_events:
        logger.info(f"No real events for {game_id} — all player_id null, skipping")
        drop_stale_payload(game_id, "player-less")
        return

    # ── Completeness guard: reject matches scraped mid-game ───────────────
    # If the scraper is run while a match is live (e.g. halftime, 80'), WhoScored
    # serves only the events played so far. Persisting this leaves the DB with
    # partial data that the normal resume check can't detect — the match
    # looks "scraped" and is never retried.
    #
    # A truly completed match has:
    #   - max minute >= 90 (full time + stoppage)
    #   - a "PostGame" period present in the events feed
    #
    # If either signal is missing, skip persist and log a warning. The next
    # pipeline run (or a manual retry) will re-fetch once WhoScored has
    # updated to full-time data.
    max_min = (
        int(events["minute"].max())
        if "minute" in events.columns and events["minute"].notna().any()
        else 0
    )
    periods = (
        set(events["period"].dropna().astype(str).unique())
        if "period" in events.columns
        else set()
    )
    if max_min < 90 or "PostGame" not in periods:
        logger.warning(
            f"Match {game_id} looks incomplete "
            f"(max_min={max_min}, periods={sorted(periods)}) — skipping persist. "
            f"Will retry on next pipeline run."
        )
        # "Will retry" was not true. soccerdata caches whatever it fetched,
        # including a mid-match snapshot, and every later run reads that same
        # file back and skips again — so a match caught in progress stays
        # empty forever instead of being retried.
        #
        # Elche v Barcelona was cached at 55 minutes on 2026-08-23: half-time
        # 0-2, 949 events, no full-time score. Dropping the snapshot is what
        # makes the retry real, and costs only a re-fetch of a payload we
        # were never going to store anyway.
        drop_stale_payload(game_id, "in-progress")
        return

    # ── Build events payload ──
    payload = []

    for idx, e in events.iterrows():

        # Raw WhoScored player ID — no mapping, resolver does this later
        player_id_ws = (
            str(int(e["player_id"]))
            if pd.notna(e.get("player_id"))
            else None
        )

        # Qualifiers — detect key pass and own goal
        quals = e.get("qualifiers", []) or []
        is_key_pass = any(
            q.get("type", {}).get("displayName") == "KeyPass"
            for q in quals
            if isinstance(q, dict)
        )

        # An own goal is a goal event filed under the team of the player who
        # put it in, which is the team that CONCEDED. Without this flag the
        # rows say Lindelof scored for Aston Villa in Brighton 4-0 Aston
        # Villa. The qualifier is the only thing separating the two, and it
        # was being read for KeyPass and then thrown away.
        is_own_goal = any(
            q.get("type", {}).get("displayName") == "OwnGoal"
            for q in quals
            if isinstance(q, dict)
        )

        # Progressive pass — moves ball 75%+ closer to goal
        is_progressive = False
        if e.get("type") == "Pass" and pd.notna(e.get("end_x")):
            try:
                start_dist = ((100 - e["x"])**2 + (50 - e["y"])**2) ** 0.5
                end_dist   = ((100 - e["end_x"])**2 + (50 - e["end_y"])**2) ** 0.5
                if end_dist < (0.75 * start_dist):
                    is_progressive = True
            except Exception:
                pass

        payload.append({
            "whoscored_event_id": f"{game_id}_{idx}",
            "match_id_ws":        str(game_id),
            "player_id_ws":       player_id_ws,
            "team_name_ws":       _clean(e.get("team")),
            "minute":             _safe_int(e.get("minute")),
            "second":             _safe_int(e.get("second")),
            "period":             _clean(str(e["period"])) if pd.notna(e.get("period")) else None,
            "event_type":         _clean(e.get("type")),
            "outcome":            _clean(e.get("outcome_type")),
            "x":                  _safe_float(e.get("x")),
            "y":                  _safe_float(e.get("y")),
            "end_x":              _safe_float(e.get("end_x")),
            "end_y":              _safe_float(e.get("end_y")),
            "is_goal":            bool(e["is_goal"]) if pd.notna(e.get("is_goal")) else False,
            "card_type":          _clean(e.get("card_type")),
            "is_own_goal":        is_own_goal,
            "is_key_pass":        is_key_pass,
            "is_progressive":     is_progressive,
            "is_shot_assist":     is_key_pass,
            # Read from the SAME frozen config that built the soccerdata
            # reader, so the tag always matches the data actually fetched.
            # This is why configure() resolves reader and tags together
            # rather than taking them as separate arguments. Denormalized in
            # migration 0047 to avoid a 3-table join on a multi-million-row
            # table for every league-filtered visualization query.
            "competition_code":   cfg().competition_code,
            "season_start_year":  cfg().season_start_year,
        })

    # ── Infer pass receivers before writing ──
    # In memory, over the list we just built: no extra reads, no extra writes,
    # and nothing for the query layer to compute later.
    annotated = annotate_pass_receivers(payload)
    correct, checked = key_pass_receiver_accuracy(payload)
    if checked:
        pct = 100.0 * correct / checked
        msg = f"  receivers: {annotated} passes | key-pass check {correct}/{checked} ({pct:.0f}%)"
        # A single match is a small sample, so this is a smoke alarm, not a
        # gate. A sustained drop means WhoScored changed its event stream.
        logger.warning(msg) if pct < 90 else logger.info(msg)
    else:
        logger.info(f"  receivers: {annotated} passes | no key passes to check")

    # ── Batch upsert into raw_whoscored_events_players ──
    for i in range(0, len(payload), BATCH_SIZE):
        supabase.table("raw_whoscored_events_players") \
            .upsert(
                payload[i:i + BATCH_SIZE],
                on_conflict="whoscored_event_id"
            ) \
            .execute()

    logger.info(f"Inserted {len(payload)} events for match {game_id}")

    # ── Rate limiting ──
    sleep_time = random.uniform(*SLEEP_RANGE)
    logger.info(f"Sleeping {sleep_time:.1f}s...")
    time.sleep(sleep_time)


# ─── PASS RECEIVERS ─────────────────────────────────────────────────────────

# Events logged once PER PLAYER rather than once per occurrence. A duel sits
# BETWEEN a pass and the receiver's own action, so walking to "the next event"
# without skipping these attributes the pass to whoever contested a header
# nearby. Measured on EPL 2026/27 key passes: 94.8% correct with these left in,
# 98.2% with them skipped.
_DUEL_EVENT_TYPES = frozenset({
    "Aerial", "Challenge", "Tackle", "Foul", "Card",
    "SubstitutionOn", "SubstitutionOff",
})

_SHOT_EVENT_TYPES = frozenset({"Goal", "SavedShot", "MissedShots", "ShotOnPost"})


def annotate_pass_receivers(payload: list[dict]) -> int:
    """Stamp `receiver_player_id_ws` onto every successful pass, in place.

    WHY THIS LIVES HERE AND NOT IN A QUERY. WhoScored does not record who
    received a pass; only the passer, and where the ball ended up. The receiver
    has to be inferred from the next on-ball event, which needs a window over
    the whole match in event order. Doing that at request time would put a
    window function on the hot path of every pass map; doing it here costs one
    extra walk over a list we have already built in memory, and no database
    work at all.

    THE RULE. For each successful pass, the receiver is the next event's player
    when that player is on the same team and is not the passer. Duel events are
    skipped first (see _DUEL_EVENT_TYPES). Unsuccessful passes get nothing: by
    definition nobody on this team received them.

    ACCURACY, measured against key passes, where the answer is known because a
    key pass must be followed by a shot from the player who received it:
    98.2% on EPL 2026/27 (1,017 key passes), 98.8% on LALIGA 2026/27 (1,315).
    The residual error concentrates around aerials, so target men and set
    pieces are noisier than a deep midfielder's short game.

    Returns the number of passes annotated, for the caller to log.
    """
    # Payload is appended in iteration order, but sort explicitly on the event
    # index rather than trusting that: `whoscored_event_id` is `{match}_{idx}`
    # and that index IS WhoScored's own event sequence, which is the only thing
    # that makes "the next event" meaningful.
    def _idx(row: dict) -> int:
        return int(row["whoscored_event_id"].rsplit("_", 1)[1])

    ordered = sorted(payload, key=_idx)

    # Only events with an actor can give or receive the ball. Dropping the
    # duels here is what makes `actors[i + 1]` the receiver rather than
    # whoever happened to be contesting a header.
    actors = [
        row for row in ordered
        if row.get("player_id_ws") and row.get("event_type") not in _DUEL_EVENT_TYPES
    ]

    annotated = 0
    for i, row in enumerate(actors[:-1]):
        if row.get("event_type") != "Pass" or row.get("outcome") != "Successful":
            continue

        nxt = actors[i + 1]
        if nxt.get("team_name_ws") != row.get("team_name_ws"):
            continue
        # A player cannot receive his own pass. Rare (~0.2%) and always an
        # artefact of the event stream, never a real reception.
        if nxt.get("player_id_ws") == row.get("player_id_ws"):
            continue

        row["receiver_player_id_ws"] = nxt["player_id_ws"]
        annotated += 1

    return annotated


def key_pass_receiver_accuracy(payload: list[dict]) -> tuple[int, int]:
    """Re-earn the accuracy claim on every ingest instead of trusting one audit.

    A key pass leads directly to a shot, so the inferred receiver must be the
    player who takes it. Returns (correct, checked) over this match's key
    passes; the caller logs the ratio and complains if it slips.
    """
    def _idx(row: dict) -> int:
        return int(row["whoscored_event_id"].rsplit("_", 1)[1])

    actors = [
        row for row in sorted(payload, key=_idx)
        if row.get("player_id_ws") and row.get("event_type") not in _DUEL_EVENT_TYPES
    ]

    correct = checked = 0
    for i, row in enumerate(actors):
        if not row.get("is_key_pass") or not row.get("receiver_player_id_ws"):
            continue
        # The shot usually lands next, but a touch or take-on can sit in
        # between, so look a short way ahead before giving up on this one.
        for nxt in actors[i + 1:i + 4]:
            if nxt.get("event_type") in _SHOT_EVENT_TYPES:
                checked += 1
                if nxt.get("player_id_ws") == row["receiver_player_id_ws"]:
                    correct += 1
                break

    return correct, checked


# ─── MAIN ───────────────────────────────────────────────────────────────────

def main(since_date: str | None = None,
         competition_code: str = "EPL",
         season_start_year: int = DEFAULT_SEASON_START_YEAR):
    """
    Scrape WhoScored match events for one competition-season.

    This module is the source of fixtures AND results: future matches have
    their metadata saved and the event fetch skipped (see process_match), so
    running it before a season starts populates the fixture list.

    Args:
        since_date: Optional ISO date string "YYYY-MM-DD".
                    When provided, only matches played AFTER this date
                    are scraped. Matches on or before this date are
                    skipped (assumed already in DB).
                    If None, all unscraped matches are processed.
        competition_code: Registry code, e.g. "EPL", "LALIGA".
        season_start_year: Season start year, e.g. 2026 for 2026/27.
    """
    configure(competition_code, season_start_year)
    mode = f"since {since_date}" if since_date else "full season"
    logger.info("=" * 60)
    logger.info(f"  LENS SCRAPER — WhoScored Events "
                f"({cfg().competition_name} {cfg().season})")
    logger.info(f"  Mode: {mode}")
    logger.info("=" * 60)

    match_ids, schedule_map = load_schedule()
    existing = get_existing_matches()

    # Filter 1: skip already-scraped matches
    remaining = [m for m in match_ids if m not in existing]

    # Filter 2: skip matches on or before since_date
    if since_date:
        before = len(remaining)
        remaining = [
            m for m in remaining
            if (
                pd.notna(schedule_map[m].get("date"))
                and schedule_map[m]["date"].isoformat() > since_date
            )
        ]
        skipped = before - len(remaining)
        logger.info(f"Skipped {skipped} matches on/before {since_date}")

    logger.info(f"Matches to scrape: {len(remaining)}")

    if not remaining:
        logger.info("No new matches to scrape.")
        return

    for game_id in remaining:
        process_match(game_id, schedule_map[game_id])

    logger.info("=" * 60)
    logger.info(f"  DONE — {len(remaining)} matches ingested")
    logger.info("=" * 60)


if __name__ == "__main__":
    import argparse as _ap
    _parser = _ap.ArgumentParser(description="WhoScored events scraper")
    _parser.add_argument("--since", type=str, default=None,
                         help="Only scrape matches after this date (YYYY-MM-DD)")
    _parser.add_argument("--competition", type=str, default="EPL",
                         help="Competition code (default: EPL)")
    _parser.add_argument("--season", type=int, default=DEFAULT_SEASON_START_YEAR,
                         help="Season start year, e.g. 2026 for 2026/27")
    _args = _parser.parse_args()
    main(since_date=_args.since,
         competition_code=_args.competition,
         season_start_year=_args.season)