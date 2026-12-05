import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";

/**
 * Fantasy Premier League reads.
 *
 * EPL only — `competitions.has_fantasy` is true for the Premier League alone,
 * because FPL is a Premier League game. Nothing here takes a competition
 * parameter and nothing should.
 *
 *
 * WHY THESE ALL GO THROUGH RPCs
 *
 * The raw_fpl_* tables are RLS-enabled with NO policies: service-role only.
 * A `.from("raw_fpl_elements")` call here returns zero rows, not an error,
 * which is the most confusing possible failure. Every read is a
 * SECURITY DEFINER function (migrations 0109/0110). If you need a shape these
 * don't provide, add an RPC rather than opening the tables.
 *
 *
 * CACHING AND WHY THE TAG MATTERS
 *
 * Every read is `cacheLife("max")` + `cacheTag("fpl")`, the house pattern. The
 * nightly pipeline POSTs `{tags:["fpl"]}` to /api/revalidate after it ingests,
 * which is the ONLY thing that makes these pages update — without it a page
 * renders the same prices forever. If FPL data ever looks frozen, check that
 * revalidation is landing before suspecting the queries.
 *
 * Wrapped in safeFallback so a transient RPC failure renders an empty section
 * rather than poisoning the cache with a null (see ./safe-cache).
 */

/** A player row from get_fpl_player_pool — the workhorse browse shape. */
export interface FplPlayer {
  /** Null for the ~13 academy players Transfermarkt doesn't carry. Render
   *  those without a link rather than hiding them: they are real players in
   *  the game, and a squad page that silently omits one is worse than one
   *  that shows him unlinked. */
  lens_player_id: string | null;
  slug: string | null;
  player_name: string | null;
  web_name: string;
  photo_url: string | null;
  club: string;
  club_short: string;
  badge_url: string | null;
  /** GKP | DEF | MID | FWD */
  position_short: string;
  /** Already divided by 10 — 5.6 means £5.6m. */
  price: number;
  total_points: number;
  form: number | null;
  points_per_game: number | null;
  minutes: number;
  starts: number;
  goals: number;
  assists: number;
  expected_goals: number | null;
  expected_assists: number | null;
  expected_goal_involvements: number | null;
  /** FPL's newer scoring category: tackles + interceptions + blocks +
   *  clearances + recoveries. Often the difference between a cheap
   *  midfielder who returns and one who doesn't. */
  defensive_contribution: number | null;
  /** Percent of all FPL managers. */
  ownership: number | null;
  transfers_in_event: number | null;
  transfers_out_event: number | null;
  /** a available · d doubtful · i injured · s suspended · u unavailable */
  status: string;
  news: string | null;
  chance_next: number | null;
  /** 1 = first-choice taker. Null for most players. */
  penalties_order: number | null;
  freekicks_order: number | null;
  corners_order: number | null;
  next_opponent: string | null;
  next_is_home: boolean | null;
  /** FPL's own 1–5 fixture difficulty. Lower is easier. */
  next_difficulty: number | null;
}

export interface FplInjury {
  lens_player_id: string | null;
  slug: string | null;
  player_name: string | null;
  web_name: string;
  club: string;
  position_short: string;
  price: number;
  status: string;
  news: string | null;
  news_added: string | null;
  chance_next: number | null;
  ownership: number | null;
}

export interface FplPriceChange {
  lens_player_id: string | null;
  slug: string | null;
  player_name: string | null;
  web_name: string;
  club: string;
  position_short: string;
  old_price: number;
  new_price: number;
  /** Negative for a fall. */
  delta: number;
  changed_at: string;
  event_id: number | null;
  ownership: number | null;
}

export interface FplFixture {
  club: string;
  short_name: string;
  event_id: number;
  opponent: string;
  is_home: boolean;
  difficulty: number;
  kickoff_time: string | null;
  /** Stable FPL club code for the row's own club. Join on this, never on
   *  `club` — three club-naming conventions exist in this codebase and none
   *  agree (see the fixture-bridge note in backend/CLAUDE.md). */
  fpl_team_code: number;
  opponent_code: number;
  /** Three-letter opponent abbreviation ("COV"), for fixture pills. Uppercase
   *  it for home and lowercase for away, per FPL's own convention. */
  opponent_short: string;
  /** Whether this fixture has been played. A window starting at the current
   *  gameweek can contain one already in progress or finished. */
  finished: boolean;
}

export interface FplSetPieceTaker {
  lens_player_id: string | null;
  slug: string | null;
  player_name: string | null;
  web_name: string;
  club: string;
  position_short: string;
  price: number;
  penalties_order: number | null;
  freekicks_order: number | null;
  corners_order: number | null;
  ownership: number | null;
}

// ─── player pool ────────────────────────────────────────────────────────────

async function _getFplPlayerPoolCached(
  position: string | null,
  maxPrice: number | null,
  minMinutes: number,
  availableOnly: boolean,
): Promise<FplPlayer[]> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  // .range() lifts PostgREST's default 1000-row cap. There are ~650 players
  // today, but an unfiltered pool is close enough to the limit that a future
  // season with more registered players would silently truncate.
  const { data, error } = await supabase
    .rpc("get_fpl_player_pool", {
      p_position: position,
      p_max_price: maxPrice,
      p_min_minutes: minMinutes,
      p_available_only: availableOnly,
    })
    .range(0, 1999);

  if (error) throw new Error(`getFplPlayerPool RPC failed: ${error.message}`);
  return data ?? [];
}

/**
 * Every FPL player, filterable — the shape a browse/compare page is built on.
 *
 * Sorted by total points then ownership. Filters are applied in SQL rather
 * than client-side so a "cheap defenders who actually play" view doesn't ship
 * 650 rows to the browser to discard 600 of them.
 */
export async function getFplPlayerPool(opts?: {
  position?: "GKP" | "DEF" | "MID" | "FWD";
  maxPrice?: number;
  minMinutes?: number;
  availableOnly?: boolean;
}): Promise<FplPlayer[]> {
  return safeFallback(
    () =>
      _getFplPlayerPoolCached(
        opts?.position ?? null,
        opts?.maxPrice ?? null,
        opts?.minMinutes ?? 0,
        opts?.availableOnly ?? false,
      ),
    [],
    "getFplPlayerPool",
  );
}

// ─── injuries ───────────────────────────────────────────────────────────────

async function _getFplInjuryListCached(minOwnership: number): Promise<FplInjury[]> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  const { data, error } = await supabase.rpc("get_fpl_injury_list", {
    p_min_ownership: minOwnership,
  });
  if (error) throw new Error(`getFplInjuryList RPC failed: ${error.message}`);
  return data ?? [];
}

/**
 * Players who are not available: injured, doubtful, suspended or departed.
 *
 * `minOwnership` defaults to 0, and should stay there unless you have a
 * reason. Managers sell injured players quickly, so ownership among
 * unavailable players tops out around 4-5% — a threshold of 5 returns an
 * empty list, which reads as a broken query rather than a correct one.
 */
export async function getFplInjuryList(minOwnership = 0): Promise<FplInjury[]> {
  return safeFallback(
    () => _getFplInjuryListCached(minOwnership),
    [],
    "getFplInjuryList",
  );
}

// ─── price changes ──────────────────────────────────────────────────────────

async function _getFplPriceChangesCached(days: number): Promise<FplPriceChange[]> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  const { data, error } = await supabase.rpc("get_fpl_price_changes", {
    p_days: days,
  });
  if (error) throw new Error(`getFplPriceChanges RPC failed: ${error.message}`);
  return data ?? [];
}

/**
 * Price movements over the last N days, newest first, risers before fallers
 * within a day.
 *
 * This reads an append-only change log the nightly pipeline maintains — FPL's
 * own API has no history endpoint, so this data only exists because we record
 * transitions as they happen. It cannot be backfilled if the pipeline stops.
 */
export async function getFplPriceChanges(days = 7): Promise<FplPriceChange[]> {
  return safeFallback(
    () => _getFplPriceChangesCached(days),
    [],
    "getFplPriceChanges",
  );
}

// ─── fixture ticker ─────────────────────────────────────────────────────────

async function _getFplFixtureTickerCached(
  fromEvent: number | null,
  toEvent: number | null,
): Promise<FplFixture[]> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  const { data, error } = await supabase
    .rpc("get_fpl_fixture_ticker", {
      p_from_event: fromEvent,
      p_to_event: toEvent,
    })
    .range(0, 1999);

  if (error) throw new Error(`getFplFixtureTicker RPC failed: ${error.message}`);
  return data ?? [];
}

/**
 * FPL's own fixture difficulty, one row per club per fixture in the window.
 *
 * Returned flat rather than pre-pivoted so the caller can group by club for a
 * ticker grid, or average for a "best runs" table, without the RPC guessing
 * which. Passing nothing gives the next six gameweeks from the first
 * unfinished one.
 */
export async function getFplFixtureTicker(
  fromEvent?: number,
  toEvent?: number,
): Promise<FplFixture[]> {
  return safeFallback(
    () => _getFplFixtureTickerCached(fromEvent ?? null, toEvent ?? null),
    [],
    "getFplFixtureTicker",
  );
}

// ─── set-piece takers ───────────────────────────────────────────────────────

async function _getFplSetPieceTakersCached(): Promise<FplSetPieceTaker[]> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  const { data, error } = await supabase.rpc("get_fpl_set_piece_takers");
  if (error) throw new Error(`getFplSetPieceTakers RPC failed: ${error.message}`);
  return data ?? [];
}

/**
 * Who actually takes penalties, direct free-kicks and corners, by club.
 *
 * Order 1 is first choice. Only players with at least one duty are returned —
 * roughly 135 of 650 — because "who has the duty" is the question, and a list
 * padded with 500 nulls answers it worse.
 */
export async function getFplSetPieceTakers(): Promise<FplSetPieceTaker[]> {
  return safeFallback(() => _getFplSetPieceTakersCached(), [], "getFplSetPieceTakers");
}

// ─── squad reads ────────────────────────────────────────────────────────────
// Added for /fantasy/team. Both back migrations 0117/0118.

/**
 * A player row keyed by FPL element id — every field `FplPlayer` carries, plus
 * the two FPL identifiers and the club code.
 *
 * Extends rather than duplicates: `get_fpl_players_by_element_ids` returns
 * `get_fpl_player_pool`'s columns in the same order by design, so the two row
 * types are the same shape and stay in step when either gains a field.
 */
export interface FplSquadPlayerRow extends FplPlayer {
  /** Season-scoped id. What picks speak, and what must never be persisted. */
  fpl_element_id: number;
  /** Stable Opta person id. Persist this one. */
  fpl_code: number;
  /** Stable club code — join to `FplFixture.fpl_team_code`, never on `club`. */
  fpl_team_code: number;
  /**
   * The club's primary colour as a `#RRGGBB` hex, from `teams.colour_primary`.
   *
   * Null for a club we have not bridged onto a `teams` row — the join is a
   * LEFT one and a promoted side can sit unbridged for a day. It is also the
   * RAW brand hex, uncorrected: four clubs are `#FFFFFF`. Anything painting
   * with it must run it through `lightenIfVisible()` first. See migration 0119.
   */
  team_colour: string | null;
}

/** A chip as FPL defines it, from our nightly copy of `raw_fpl_chips`. */
export interface FplChipDefinition {
  chip_id: number;
  /** `wildcard` | `freehit` | `bboost` | `3xc` */
  name: string;
  /** `transfer` | `team` */
  chip_type: string;
  /** Reads like "which instance" and is not — FPL sends 1 on all eight rows.
   *  Derive the half from `start_event`. */
  number: number;
  start_event: number;
  stop_event: number;
}

async function _getFplPlayersByElementIdsCached(
  elementIds: number[],
): Promise<FplSquadPlayerRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  const { data, error } = await supabase.rpc("get_fpl_players_by_element_ids", {
    p_element_ids: elementIds,
  });
  if (error) {
    throw new Error(`getFplPlayersByElementIds RPC failed: ${error.message}`);
  }
  return data ?? [];
}

/**
 * Resolve FPL element ids to full player rows, in one round trip.
 *
 * `cacheLife("max")` + the `fpl` tag, like every other read here: the fields
 * involved (price, status, news, photo) move nightly and the ingest pipeline
 * busts that tag when they do. It is the ids that are per-user, not the rows,
 * so this cache is shared across managers who own the same player.
 *
 * The array is de-duplicated and sorted before it becomes the cache key. Two
 * managers owning the same fifteen players in a different bench order would
 * otherwise miss each other's entry for no reason — and the caller re-orders by
 * pick position anyway, so the order coming out of here is never load-bearing.
 */
export async function getFplPlayersByElementIds(
  elementIds: number[],
): Promise<FplSquadPlayerRow[]> {
  if (elementIds.length === 0) return [];
  const key = [...new Set(elementIds)].sort((a, b) => a - b);
  return safeFallback(
    () => _getFplPlayersByElementIdsCached(key),
    [],
    "getFplPlayersByElementIds",
  );
}

// ─── replacement candidates ─────────────────────────────────────────────────

/**
 * One point on a trend line: a gameweek and a value.
 *
 * Deliberately two single letters. There are ~38 of these per player per
 * series, two series per row and up to a hundred rows, so `{"e":3,"v":5.4}`
 * against `{"event":3,"value":5.4}` is a meaningful share of the payload for
 * data that is read by exactly one component.
 */
export interface FplTrendPoint {
  /** Gameweek. */
  e: number;
  /** Price in £m for the price series; the raw manager COUNT for ownership. */
  v: number;
}

/**
 * A transfer candidate — every number FPL publishes, plus two trend series.
 *
 * Extends `FplSquadPlayerRow`, and that is enforced by the RPC rather than by
 * discipline: `get_fpl_replacement_candidates` returns
 * `get_fpl_players_by_element_ids`' columns first, in its order, before adding
 * its own. Migration 0121 says so at the top and 0117/0118/0119 set the
 * property up. Add a field to that function and it belongs here too.
 */
export interface FplCandidateRow extends FplSquadPlayerRow {
  // ICT — FPL's own three components and their index.
  influence: number | null;
  creativity: number | null;
  threat: number | null;
  ict_index: number | null;
  /** Expected goals conceded while on the pitch. Meaningful for GKP/DEF. */
  expected_goals_conceded: number | null;
  clean_sheets: number | null;
  goals_conceded: number | null;
  own_goals: number | null;
  penalties_saved: number | null;
  penalties_missed: number | null;
  yellow_cards: number | null;
  red_cards: number | null;
  saves: number | null;
  bonus: number | null;
  bps: number | null;
  /** Signed, in £m. `-0.1` is a fall. Already divided by 10 by the RPC. */
  cost_change_event: number | null;
  /** Signed, in £m, since the season began. */
  cost_change_start: number | null;
  /** GW1 → the gameweek being viewed. `[]` when we have no history. */
  price_series: FplTrendPoint[];
  /** Same span. `v` is a manager COUNT, not a percentage — see 0121. */
  ownership_series: FplTrendPoint[];

  // ── "Suggested in" inputs (migration 0154) ──────────────────────────────
  // Combined into one score by `lib/utils/fpl-suggest.ts`. OPTIONAL because a
  // deploy can land before the migration is applied; every reader treats a
  // missing field exactly like null ("not ranked").
  /**
   * Total points over the three most recent rounds up to the viewed gameweek,
   * from the WEEKLY history sweep — can trail the live game by up to a week.
   */
  points_last3?: number | null;
  /**
   * Percentile, 0–1, within the WHOLE position (ignoring price) among players
   * with 90+ minutes this season. Null for everyone under that bar.
   */
  pct_net_transfers?: number | string | null;
  pct_form?: number | string | null;
  pct_points_last3?: number | string | null;
  /** Null as well when no gameweek in the next three exists (end of season). */
  pct_fixtures_next3?: number | string | null;
}

/**
 * A page of candidates, plus what it is a page OF.
 *
 * The three summary numbers repeat on every row the RPC returns (they are
 * window aggregates over the filtered set) and are lifted off the first row
 * here, so nothing downstream has to know that. They describe the WHOLE band,
 * not the twenty rows in hand — the heading says "84 midfielders · £4.5m –
 * £8.0m" while showing the first twenty of them, and the "load more" button
 * needs `total` to know whether it should exist at all.
 */
export interface FplCandidatePageRows {
  rows: FplCandidateRow[];
  /** Rows matching the filter, ignoring limit and offset. */
  total: number;
  /** Cheapest and dearest in the whole band. Null when the band is empty. */
  priceMin: number | null;
  priceMax: number | null;
}

/** The window aggregates, as they arrive glued to each row. */
type CandidateRowWithTotals = FplCandidateRow & {
  total_count: number | string | null;
  price_min: number | string | null;
  price_max: number | string | null;
};

/** `numeric` arrives as a string from PostgREST often enough to be worth this. */
function toNumber(value: number | string | null | undefined): number | null {
  if (value == null) return null;
  const parsed = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function _getFplReplacementCandidatesCached(
  position: string,
  maxPrice: number | null,
  minPrice: number | null,
  excludeElementIds: number[],
  elementIds: number[] | null,
  maxEvent: number | null,
  eventFrom: number | null,
  eventTo: number | null,
  sort: string,
  direction: string,
  limit: number,
  offset: number,
): Promise<FplCandidatePageRows> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  const { data, error } = await supabase.rpc(
    "get_fpl_replacement_candidates",
    {
      p_position: position,
      p_max_price: maxPrice,
      p_min_price: minPrice,
      p_exclude_element_ids: excludeElementIds,
      p_element_ids: elementIds,
      p_max_event: maxEvent,
      p_event_from: eventFrom,
      p_event_to: eventTo,
      p_sort: sort,
      p_direction: direction,
      p_limit: limit,
      p_offset: offset,
    },
  );

  if (error) {
    throw new Error(`getFplReplacementCandidates RPC failed: ${error.message}`);
  }

  const raw = (data ?? []) as CandidateRowWithTotals[];
  const first = raw[0];

  // AN EMPTY PAGE REPORTS total: 0, WHICH IS ONLY TRUE FOR AN EMPTY BAND.
  // Window aggregates ride on rows, so a page past the end of the list has
  // nowhere to carry them. That is not a case the UI can reach — the button
  // that asks for the next page only exists while `total` says there is one —
  // and every genuinely empty band really does have a total of zero.
  const rows = raw.map(({ total_count, price_min, price_max, ...row }) => {
    void total_count;
    void price_min;
    void price_max;
    return row as FplCandidateRow;
  });

  return {
    rows,
    total: toNumber(first?.total_count) ?? 0,
    priceMin: toNumber(first?.price_min),
    priceMax: toNumber(first?.price_max),
  };
}

/** What an unreachable RPC leaves the section rendering: an empty band. */
const EMPTY_CANDIDATE_PAGE: FplCandidatePageRows = {
  rows: [],
  total: 0,
  priceMin: null,
  priceMax: null,
};

/**
 * One page of the players in a position who fit a price band, minus a squad.
 *
 * PAGED AND SORTED SERVER-SIDE, and those two are one decision. See migration
 * 0124: a client that has twenty of eighty rows cannot order them, so the
 * moment the fetch became incremental the sort had to come here with it. Both
 * arrive as parameters and the RPC whitelists the sort key.
 *
 * ONE CALL PER BAND NOW, WHERE THERE USED TO BE ONE FOR BOTH. The old function
 * fetched everything up to `budget + stretchStep` and partitioned the result
 * on price in the caller, which is the right shape when you are holding the
 * whole list and the wrong one when you are not: "the first twenty of the
 * combined list" is not "the first twenty affordable". `minPrice` is exclusive
 * so the two bands tile without overlapping.
 *
 * The exclusion array is sorted and de-duplicated before it becomes part of
 * the cache key, exactly as `getFplPlayersByElementIds` does it: fifteen ids in
 * bench order and the same fifteen in pick order are the same question, and
 * letting the order through would fragment the cache for nothing. The RPC's
 * own `<> all(...)` does not care about order either.
 */
export async function getFplReplacementCandidates(opts: {
  position: string;
  maxPrice?: number | null;
  /** EXCLUSIVE lower bound — the stretch band starts above the budget. */
  minPrice?: number | null;
  excludeElementIds?: number[];
  /** Restrict to these ids. Used for the one pinned baseline row. */
  elementIds?: number[] | null;
  maxEvent?: number | null;
  /** The fixture window the `fixtures` sort key averages over. */
  eventFrom?: number | null;
  eventTo?: number | null;
  sort?: string;
  direction?: string;
  limit?: number;
  offset?: number;
}): Promise<FplCandidatePageRows> {
  const exclude = [...new Set(opts.excludeElementIds ?? [])].sort(
    (a, b) => a - b,
  );
  const only = opts.elementIds
    ? [...new Set(opts.elementIds)].sort((a, b) => a - b)
    : null;

  return safeFallback(
    () =>
      _getFplReplacementCandidatesCached(
        opts.position,
        opts.maxPrice ?? null,
        opts.minPrice ?? null,
        exclude,
        only,
        opts.maxEvent ?? null,
        opts.eventFrom ?? null,
        opts.eventTo ?? null,
        opts.sort ?? "total_points",
        opts.direction === "asc" ? "asc" : "desc",
        opts.limit ?? 20,
        opts.offset ?? 0,
      ),
    EMPTY_CANDIDATE_PAGE,
    "getFplReplacementCandidates",
  );
}

async function _getFplChipsCached(): Promise<FplChipDefinition[]> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  const { data, error } = await supabase.rpc("get_fpl_chips");
  if (error) throw new Error(`getFplChips RPC failed: ${error.message}`);
  return data ?? [];
}

/**
 * The chip catalogue — eight rows, each chip once per half of the season.
 *
 * Read from our own table rather than hardcoded, because the set of chips is
 * FPL's to change (there is no Assistant Manager chip this season, and there
 * has been talk of others) and because the per-half windows are what
 * availability actually depends on.
 */
export async function getFplChips(): Promise<FplChipDefinition[]> {
  return safeFallback(() => _getFplChipsCached(), [], "getFplChips");
}

// ─── defensive contribution points ──────────────────────────────────────────

/**
 * A player's defensive-contribution POINTS this season, up to a gameweek.
 *
 * `defensive_contribution` on a candidate row is the raw count of actions; a
 * manager wants the points those actions earned — 2 for every match he reached
 * the threshold (10 for a defender, 12 otherwise). `get_fpl_player_defcon`
 * (0133, season-scoped in 0150) works that out per match from history.
 */
export interface FplDefconPoints {
  /** 10 for DEF, 12 for MID/FWD. */
  threshold: number;
  /** Matches that paid. */
  hits: number;
  /** `2 * hits`. */
  points: number;
}

async function _getFplDefconPointsCached(
  fplCode: number,
  toRound: number | null,
): Promise<FplDefconPoints | null> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  // Keyed on fpl_code, NEVER the element id — the element id returns an empty
  // set rather than an error (0130, 0133).
  const { data, error } = await supabase.rpc("get_fpl_player_defcon", {
    p_fpl_codes: [fplCode],
    p_to_round: toRound,
  });
  if (error) throw new Error(`getFplDefconPoints RPC failed: ${error.message}`);

  const row = (data ?? [])[0] as
    | { threshold: number; hits: number; points: number }
    | undefined;
  return row
    ? { threshold: row.threshold, hits: row.hits, points: row.points }
    : null;
}

/**
 * Null for a goalkeeper (the category does not exist for them — 0133 returns
 * no row) and for a player with no history yet. Both render as a dash.
 */
export async function getFplDefconPoints(
  fplCode: number,
  toRound: number | null,
): Promise<FplDefconPoints | null> {
  return safeFallback(
    () => _getFplDefconPointsCached(fplCode, toRound),
    null,
    "getFplDefconPoints",
  );
}
