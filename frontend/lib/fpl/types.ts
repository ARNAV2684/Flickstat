/**
 * Fantasy Premier League — payload shapes.
 *
 * PARTIAL BY DESIGN. FPL ships 109 fields on an element alone and adds more
 * most seasons; typing all of them would be a maintenance tax for fields
 * nothing reads. Each interface therefore declares the fields we actually use
 * and carries an index signature, so an unlisted field is still *reachable*
 * (as `unknown`, forcing a deliberate cast) rather than a type error. Add a
 * field here the moment something depends on it — that is the signal it has
 * stopped being incidental.
 *
 * Every shape below was verified against the live API on 2026-09-05 (GW3 in
 * progress), not inferred from documentation.
 *
 * MONEY IS IN TENTHS. `bank`, `value`, `now_cost` are integers where 1007
 * means £100.7m. Divide by 10 exactly once, at the display edge.
 */

/** A gameweek. `bootstrap-static.events[]`. */
export interface FplEvent {
  id: number;
  name: string;
  deadline_time: string;
  finished: boolean;
  /** Bonus points and final scores confirmed. `finished` can be true while
   *  this is still false — the gap is when bonus is provisional. */
  data_checked: boolean;
  is_current: boolean;
  is_next: boolean;
  is_previous: boolean;
  average_entry_score: number | null;
  highest_score: number | null;
  [key: string]: unknown;
}

/**
 * A chip, from `bootstrap-static.chips[]`.
 *
 * EIGHT ROWS, NOT FOUR — each chip appears once per half of the season
 * (GW1/2–19 and GW20–38), so availability is a property of the (name, window)
 * pair. `number` reads like "which instance" and is not: FPL sends 1 on all
 * eight. Derive the half from `start_event`. See migration 0117.
 */
export interface FplChip {
  id: number;
  name: string;
  number: number;
  start_event: number;
  stop_event: number;
  chip_type: string;
  [key: string]: unknown;
}

/** `bootstrap-static.element_types[]` — 1 GKP, 2 DEF, 3 MID, 4 FWD. */
export interface FplElementType {
  id: number;
  singular_name_short: string;
  plural_name_short: string;
  [key: string]: unknown;
}

/** `bootstrap-static.teams[]`. `code` is stable, `id` is season-scoped. */
export interface FplTeam {
  id: number;
  code: number;
  name: string;
  short_name: string;
  [key: string]: unknown;
}

/**
 * FPL's own forecast for one upcoming price update. `offset` 0 is the next.
 *
 * `likelihood` runs -5 to 5, negative for a fall. Read off the live payload
 * on 2026-12-25 across all 686 players: 5 is a projected 100% or more, 4 is
 * 95-100, 3 is 40-95, 2 is 20-40, 1 is under 20.
 */
export interface FplPriceProjection {
  offset: number;
  projected_percent: string;
  likelihood: number;
  [key: string]: unknown;
}

/** `bootstrap-static.elements[]` — only what the price predictor reads. */
export interface FplElement {
  /** Season-scoped. Never persist it. */
  id: number;
  /** Stable Opta person id. */
  code: number;
  web_name: string;
  team_code: number;
  element_type: number;
  /** Tenths of a million. */
  now_cost: number;
  selected_by_percent: string;
  status: string;
  /** Net price move this gameweek, in tenths. */
  cost_change_event: number;
  /** Signed progress to the next change, as a decimal string. */
  price_change_percent?: string | null;
  price_change_projections?: FplPriceProjection[] | null;
  /** ISO timestamp while FPL will not move this price, otherwise null. */
  price_change_locked_until?: string | null;
  [key: string]: unknown;
}

/** One player's predictor values, reduced. See `services/prices.ts`. */
export interface FplPricePrediction {
  code: number;
  webName: string;
  club: string;
  clubShort: string;
  position: string;
  /** In £m. */
  price: number;
  ownership: number | null;
  status: string;
  costChangeEvent: number;
  percent: number | null;
  likelihood: number | null;
  lockedUntil: string | null;
}

export interface FplPriceSnapshot {
  /** When FPL last recalculated. */
  updatedAt: string | null;
  /** Upcoming update times, soonest first. */
  deadlines: string[];
  players: FplPricePrediction[];
}

export interface FplBootstrap {
  events: FplEvent[];
  chips: FplChip[];
  element_types: FplElementType[];
  teams: FplTeam[];
  elements: FplElement[];
  game_config?: {
    settings?: { price_change_deadlines?: string[]; [key: string]: unknown };
    status?: { price_change_last_updated?: string; [key: string]: unknown };
    [key: string]: unknown;
  };
  /** Total managers playing — the denominator for effective ownership. */
  total_players: number;
  [key: string]: unknown;
}

/**
 * One of the fifteen picks. `entry/{id}/event/{gw}/picks/`.
 *
 * `element` is the SEASON-SCOPED FPL id, not the stable `code`. It is what the
 * squad RPC (`get_fpl_players_by_element_ids`, migration 0117) takes, and it is
 * the one identifier that must never be persisted — see that migration's note.
 */
export interface FplPick {
  element: number;
  /** 1–11 are the XI in pitch order, 12–15 the bench in substitution order. */
  position: number;
  /**
   * 0 benched, 1 playing, 2 captain, 3 captain under Triple Captain.
   * Prefer this over `is_captain` for the armband — it also tells you whether
   * the captaincy is doubled or tripled, which `is_captain` alone cannot.
   */
  multiplier: number;
  is_captain: boolean;
  is_vice_captain: boolean;
  element_type: number;
  [key: string]: unknown;
}

/**
 * A manager's standing after one gameweek.
 *
 * The same shape appears twice: as `picks.entry_history` for one gameweek, and
 * as each row of `history.current[]` for every gameweek so far. That is why it
 * is one type — the value-delta calculation reads it from the second while the
 * summary bar reads it from the first.
 *
 * `value` INCLUDES `bank`. Squad cost is `value - bank`; showing `value` as
 * "team value" beside a separate bank figure double-counts the money.
 */
export interface FplEntryHistoryRow {
  event: number;
  points: number;
  total_points: number;
  /** Rank within this gameweek. */
  rank: number | null;
  overall_rank: number | null;
  percentile_rank: number | null;
  /** Tenths of a million. */
  bank: number;
  /** Tenths of a million, inclusive of `bank`. */
  value: number;
  event_transfers: number;
  event_transfers_cost: number;
  points_on_bench: number;
  [key: string]: unknown;
}

/**
 * One transfer, from `entry/{id}/transfers/`.
 *
 * SEASON-SCOPED ELEMENT IDS, like `picks` and unlike everything we store —
 * resolve them through `get_fpl_players_by_element_ids`, never against
 * `fpl_code`. See migration 0106 for why the two must not be crossed.
 *
 * The costs are the prices AT THE MOMENT OF THE TRANSFER, in tenths of a
 * million, which is why they are worth keeping rather than reading today's
 * price off the player row. A player bought at 4.5 who is now 4.8 was still
 * bought at 4.5, and a historical gameweek that claimed otherwise would be
 * quietly rewriting what happened.
 */
export interface FplTransfer {
  element_in: number;
  /** Tenths of a million, at transfer time. */
  element_in_cost: number;
  element_out: number;
  /** Tenths of a million, at transfer time. */
  element_out_cost: number;
  entry: number;
  /** The gameweek the transfer was made FOR. */
  event: number;
  /** ISO timestamp. */
  time: string;
  [key: string]: unknown;
}

/** An automatic substitution FPL applied after the gameweek. */
export interface FplAutomaticSub {
  element_in: number;
  element_out: number;
  event: number;
  [key: string]: unknown;
}

export interface FplPicksResponse {
  /** `"wildcard" | "freehit" | "bboost" | "3xc"`, or null. */
  active_chip: string | null;
  automatic_subs: FplAutomaticSub[];
  entry_history: FplEntryHistoryRow;
  picks: FplPick[];
  [key: string]: unknown;
}

/** A chip the manager has already played. `history.chips[]`. */
export interface FplChipPlay {
  name: string;
  time: string;
  /** The gameweek it was played in — what the chip rail labels a used chip. */
  event: number;
  [key: string]: unknown;
}

export interface FplEntryHistory {
  current: FplEntryHistoryRow[];
  past: Array<{ season_name: string; total_points: number; rank: number; [key: string]: unknown }>;
  chips: FplChipPlay[];
  [key: string]: unknown;
}

/**
 * One league a manager is in, from `entry.leagues`.
 *
 * Every rank can be null or 0 until the league's first gameweek is scored, and
 * `rank_count` is null for head-to-head leagues.
 */
export interface FplLeague {
  id: number;
  name: string;
  /** "x" private, "c" public but joined by choice, "s" FPL's automatic ones
   *  (overall, country, club, gameweek). */
  league_type: string;
  entry_rank: number | null;
  /** The rank after the previous gameweek. */
  entry_last_rank: number | null;
  /** How many teams are in it. */
  rank_count?: number | null;
  /** The first gameweek that counts. */
  start_event: number;
  [key: string]: unknown;
}

/** `entry/{id}/` — the manager's profile. */
export interface FplEntry {
  id: number;
  /** The TEAM's name, not the person's. */
  name: string;
  player_first_name: string;
  player_last_name: string;
  /**
   * THE LIVE SCOREBOARD. These four are the fresh copies; the equivalents in
   * `history.current[]` LAG BADLY during a gameweek in progress — verified in
   * GW3 with eight of ten fixtures played, where history said 3 points and
   * these said 39. Read the scoreboard from here whenever `current_event`
   * matches the gameweek being rendered.
   */
  summary_overall_points: number | null;
  summary_overall_rank: number | null;
  summary_event_points: number | null;
  summary_event_rank: number | null;
  /** The gameweek the four `summary_*` fields above describe. */
  current_event: number | null;
  /** The gameweek this manager joined in — null-ish for a brand new entry. */
  started_event: number | null;
  last_deadline_bank: number | null;
  last_deadline_value: number | null;
  leagues?: { classic?: FplLeague[]; h2h?: FplLeague[]; [key: string]: unknown };
  [key: string]: unknown;
}

/**
 * One element's stats for a gameweek. `event/{gw}/live/`.
 *
 * `total_points` EXCLUDES bonus until the fixture is settled, and `bonus` is 0
 * until then — which is the entire reason `services/live.ts` projects bonus
 * from `bps`. Verified in GW3: eight settled fixtures carried real bonus while
 * two in-progress ones carried none.
 */
export interface FplLiveStats {
  minutes: number;
  goals_scored: number;
  assists: number;
  clean_sheets: number;
  goals_conceded: number;
  own_goals: number;
  penalties_saved: number;
  penalties_missed: number;
  yellow_cards: number;
  red_cards: number;
  saves: number;
  /** Confirmed bonus. 0 while the fixture is still being played. */
  bonus: number;
  /** The ranking BPS that decides bonus. Live throughout. */
  bps: number;
  starts: number;
  total_points: number;
  in_dreamteam: boolean;
  /** True once the player has been on the pitch this gameweek. */
  played: boolean;
  [key: string]: unknown;
}

/** One scoring line in a live element's breakdown. */
export interface FplLiveExplainStat {
  /** FPL's own key: `minutes`, `goals_scored`, `clean_sheets`, `bonus`, … */
  identifier: string;
  points: number;
  value: number;
  [key: string]: unknown;
}

/**
 * A player's scoring, per fixture.
 *
 * ONE ENTRY PER FIXTURE, so a DOUBLE gameweek yields two — which is also the
 * only place the live payload names a fixture at all, and therefore the only
 * way to group elements for a bonus calculation.
 */
export interface FplLiveExplain {
  fixture: number;
  stats: FplLiveExplainStat[];
  [key: string]: unknown;
}

export interface FplLiveElement {
  id: number;
  stats: FplLiveStats;
  explain: FplLiveExplain[];
  [key: string]: unknown;
}

/** `event/{gw}/live/` — every element in the game, ~460 KB. */
export interface FplLiveResponse {
  elements: FplLiveElement[];
  [key: string]: unknown;
}
