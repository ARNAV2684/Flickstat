/**
 * World Cup 2026 — TypeScript types.
 * ---------------------------------
 * Mirrors the `wc_`-prefixed tables (see backend/wc/FRONTEND_HANDOFF.md).
 * During the prototype phase the frontend reads these tables directly via
 * the anon key; once pages are finalised the reads collapse into RPCs and
 * these shapes stay the contract.
 *
 * NULLs are genuine throughout (minor-nation players/teams missing photos,
 * colours, exact DOBs) — every consumer must degrade gracefully.
 */

/** One nation's row inside a group's standings table. */
export interface WcStandingRow {
  lens_wc_team_id: string;
  country_name: string;
  /** Spaces; hyphenate for the /worldcup/team/[slug] URL. */
  normalized_name: string;
  fifa_code: string | null;
  badge_url: string | null;
  colour_primary: string | null;
  colour_secondary: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  /** Seeded 1–4 pre-tournament (arbitrary order while all rows are zero). */
  rank_in_group: number;
}

/** A group block on the hub: label + its four (sorted) team rows. */
export interface WcGroupWithTeams {
  wc_group_id: string;
  group_label: string;
  teams: WcStandingRow[];
}

/** Minimal team shape embedded in a fixture (home/away side). */
export interface WcMatchTeam {
  lens_wc_team_id: string;
  country_name: string;
  /** Spaces; hyphenate for the /worldcup/team/[slug] URL. */
  normalized_name: string;
  fifa_code: string | null;
  badge_url: string | null;
  colour_primary: string | null;
}

/** A single video highlight/clip for a match, from BSD's `highlights` blob. */
export interface WcMatchHighlight {
  /** YouTube watch URL. */
  url: string;
  /** YouTube video id, parsed from the url (null if unparseable). */
  youtube_id: string | null;
  title: string;
  thumbnail: string | null;
  /** BSD clip kind, e.g. "clip" / "highlight"; display-only. */
  kind: string | null;
  published_at: string | null;
}

/** One group-stage fixture for the group detail page. */
export interface WcGroupFixture {
  lens_wc_match_id: string;
  match_no: number;
  /** Exact timestamp for group matches (UTC). */
  kickoff_utc: string | null;
  status: string | null;
  stadium: string | null;
  home_score: number | null;
  away_score: number | null;
  home: WcMatchTeam | null;
  away: WcMatchTeam | null;
}

/** Everything the group detail page renders. */
export interface WcGroupDetail {
  wc_group_id: string;
  group_label: string;
  standings: WcStandingRow[];
  fixtures: WcGroupFixture[];
}

/**
 * A knockout match for the bracket teaser / bracket page. Pre-tournament
 * the team ids are null and the slot labels ("Winner Match 101") are what
 * we render.
 */
export interface WcBracketMatch {
  lens_wc_match_id: string;
  match_no: number;
  stage: string;
  home_team_id: string | null;
  away_team_id: string | null;
  home_slot_label: string | null;
  away_slot_label: string | null;
  /** Date-level for knockouts (time TBD) → "2026-07-19 00:00:00+00". */
  kickoff_utc: string | null;
  status: string | null;
  home_score: number | null;
  away_score: number | null;
  stadium: string | null;
  feeds_into_match_id: string | null;
}

/** Full detail for a single match page — teams resolved where known. */
export interface WcMatchDetail {
  lens_wc_match_id: string;
  match_no: number;
  stage: string;
  group_label: string | null;
  kickoff_utc: string | null;
  status: string | null;
  stadium: string | null;
  home_score: number | null;
  away_score: number | null;
  home: WcMatchTeam | null;
  away: WcMatchTeam | null;
  home_slot_label: string | null;
  away_slot_label: string | null;
  recap: string | null;
}

/**
 * A knockout match for the full bracket page — like WcBracketMatch but with
 * teams resolved (null until the groups/prior rounds decide them, in which
 * case the slot label is shown).
 */
export interface WcBracketNode {
  lens_wc_match_id: string;
  match_no: number;
  stage: string;
  home: WcMatchTeam | null;
  away: WcMatchTeam | null;
  home_slot_label: string | null;
  away_slot_label: string | null;
  kickoff_utc: string | null;
  status: string | null;
  home_score: number | null;
  away_score: number | null;
  stadium: string | null;
  feeds_into_match_id: string | null;
  /** From wc_raw_bsd_matches, joined by bsd_event_id. Null unless the match
   *  went to extra time / penalties — see lib/utils/match-result.ts. */
  extra_time_score?: { home: number; away: number } | null;
  penalty_shootout?: { home: number; away: number } | null;
}

/**
 * A single legend trophy-cabinet row from `wc_player_honours`. Legend-only:
 * just the 48 `is_legend` players have rows here. `category` buckets the
 * honour for grouped display; `times_won` is the TM-verified count.
 */
export interface WcPlayerHonour {
  honour: string;
  category: "international" | "club" | "individual";
  times_won: number;
  teams: string | null;
  seasons: string | null;
  trophy_url: string | null;
}

/**
 * One competition's club-season form, parsed from the raw WhoScored
 * `season_stats_ws` object (PascalCase keys). Apps = started + sub. Carries
 * the full meaningful stat set so the per-competition row can expand into a
 * detailed breakdown.
 */
export interface WcSeasonForm {
  competition: string;
  appsStarted: number;
  appsSub: number;
  goals: number;
  assists: number;
  rating: number | null;
  manOfTheMatch: number;
  // shooting
  shots: number;
  shotsOnTarget: number;
  // passing
  keyPasses: number;
  totalPasses: number;
  accuratePasses: number;
  passAccuracyPct: number | null;
  totalLongBalls: number;
  accurateLongBalls: number;
  totalCrosses: number;
  accurateCrosses: number;
  throughBalls: number;
  // defending
  totalTackles: number;
  interceptions: number;
  clearances: number;
  aerialWon: number;
  aerialLost: number;
  // possession / dribbling
  dribbles: number;
  dispossessed: number;
  fouls: number;
  wasFouled: number;
  offsides: number;
  // discipline
  yellow: number;
  red: number;
}

/** Aggregate season totals across all competitions (counting stats summed;
 *  rating is apps-weighted; pass% recomputed from total/accurate). */
export interface WcSeasonTotals {
  apps: number;
  goals: number;
  assists: number;
  rating: number | null;
  manOfTheMatch: number;
  shots: number;
  shotsOnTarget: number;
  keyPasses: number;
  passAccuracyPct: number | null;
  totalLongBalls: number;
  accurateLongBalls: number;
  totalCrosses: number;
  accurateCrosses: number;
  throughBalls: number;
  totalTackles: number;
  interceptions: number;
  clearances: number;
  aerialWon: number;
  aerialLost: number;
  dribbles: number;
  dribblesAttempted: number | null;
  dispossessed: number;
  fouls: number;
  wasFouled: number;
  offsides: number;
  yellow: number;
  red: number;
  xG: number | null;
  xA: number | null;
}

/** A Transfermarkt headline trophy (non-legend cabinet). */
export interface WcTmTrophy {
  title: string;
  count: number;
  badge_url: string | null;
}

/** Position bucket for grouping a squad. */
export type WcPositionGroup = "GK" | "DEF" | "MID" | "FWD";

/** One squad member on the nation page. */
export interface WcSquadPlayer {
  lens_wc_player_id: string;
  slug: string;
  full_name: string;
  position: string | null;
  positionGroup: WcPositionGroup;
  photo_url: string | null;
  cutout_url: string | null;
  shirt_number: number | null;
  club_team: string | null;
  is_legend: boolean;
  international_caps: number | null;
}

/** One edition in a nation's all-time WC record. */
export interface WcTeamHistoryRow {
  tournament_year: number;
  finish: string | null;
  played: number | null;
  won: number | null;
  drawn: number | null;
  lost: number | null;
  goals_for: number | null;
  goals_against: number | null;
  notable_note: string | null;
}

/** At-a-glance highlights derived from the all-time record. */
export interface WcTeamHistorySummary {
  appearances: number;
  titles: number;
  bestFinish: string | null;
  bestFinishYears: number[];
}

/** A row in the nation page's compact group-standings table. */
export interface WcTeamStandingMini {
  lens_wc_team_id: string;
  country_name: string;
  normalized_name: string;
  fifa_code: string | null;
  badge_url: string | null;
  colour_primary: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gd: number;
  points: number;
  rank_in_group: number;
  isThis: boolean;
}

/** Everything the nation page renders. */
export interface WcTeamProfile {
  lens_wc_team_id: string;
  country_name: string;
  normalized_name: string;
  fifa_code: string | null;
  badge_url: string | null;
  logo_url: string | null;
  colour_primary: string | null;
  colour_secondary: string | null;
  group_label: string | null;
  squad: WcSquadPlayer[];
  history: WcTeamHistoryRow[];
  historySummary: WcTeamHistorySummary | null;
  groupStandings: WcTeamStandingMini[];
}

/**
 * One past-tournament row for a legend's WC journey (`wc_player_history`).
 * appearances/goals/assists are often null (not sourced); finish + note are
 * the curated bits.
 */
export interface WcPlayerJourney {
  tournament_year: number;
  appearances: number | null;
  goals: number | null;
  assists: number | null;
  finish_with_team: string | null;
  notable_note: string | null;
}

/* ───────────────────────── Homepage / hub dashboard ─────────────────────────
   Shapes returned by the get_wc_* homepage RPCs (migration 0016). Each section
   degrades to nothing when its array is empty (results / scorers / heroes are
   empty until the live pipeline lands match data, then fill automatically). */

/**
 * One fixture row for the hub's Upcoming / Recent strip (get_wc_upcoming_fixtures
 * / get_wc_recent_results). Teams are flattened (home_/away_ prefixes); for
 * knockouts the team fields are null and the slot label is shown. Scores are
 * only present on the results RPC (optional here).
 */
export interface WcFixtureRow {
  match_no: number;
  kickoff_utc: string | null;
  status: string | null;
  stage: string | null;
  stadium: string | null;
  home_score?: number | null;
  away_score?: number | null;
  home_team_id: string | null;
  home_country: string | null;
  home_normalized: string | null;
  home_badge: string | null;
  home_colour: string | null;
  home_fifa: string | null;
  away_team_id: string | null;
  away_country: string | null;
  away_normalized: string | null;
  away_badge: string | null;
  away_colour: string | null;
  away_fifa: string | null;
  home_slot_label: string | null;
  away_slot_label: string | null;
  /** Present on get_wc_recent_results + the hub's featured result, and only
   *  when the match went to extra time (e.g. {home: 1, away: 0}). Null
   *  otherwise, including genuine draws and upcoming fixtures. Decisive ET
   *  play (a non-level extra_time_score) settles the match without penalties;
   *  if ET was ALSO level, penalty_shootout is the tiebreaker instead. */
  extra_time_score?: { home: number; away: number } | null;
  /** Present on get_wc_recent_results + the hub's featured result, and only
   *  when the match was decided on penalties after a level score (e.g.
   *  {home: 2, away: 3}). Null for every other match, including genuine
   *  draws and upcoming fixtures (get_wc_upcoming_fixtures never sets it). */
  penalty_shootout?: { home: number; away: number } | null;
}

/** A row in the hub's golden-boot leaderboard (get_wc_top_scorers). */
export interface WcScorerRow {
  lens_wc_player_id: string;
  slug: string | null;
  full_name: string;
  normalized_name: string;
  photo_url: string | null;
  pos: string | null;
  country_name: string | null;
  nation_badge: string | null;
  nation_colour: string | null;
  nation_normalized: string | null;
  goals: number;
  assists: number;
  xg: number | null;
}

/**
 * A compact player card for the Young Guns / Star Power rails
 * (get_wc_young_players / get_wc_star_players — identical shape).
 */
export interface WcPlayerCard {
  lens_wc_player_id: string;
  slug: string | null;
  full_name: string;
  normalized_name: string;
  photo_url: string | null;
  pos: string | null;
  date_of_birth: string | null;
  /** Whole years, computed in SQL (the hub is statically prerendered, so the
   *  UI must not read the current clock at render). */
  age: number | null;
  market_value_eur: number | null;
  country_name: string | null;
  nation_badge: string | null;
  nation_colour: string | null;
  nation_normalized: string | null;
}

/**
 * One row per qualifying player (minutes >= min_minutes) for the tournament-wide
 * player scatter/comparison tool (get_wc_player_scatter — lib/queries/wc/scatter.ts).
 * Raw totals only; per-90 + duel/take-on rates are computed client-side so the
 * same row set supports every preset without re-fetching.
 */
export interface WcScatterPlayer {
  lens_wc_player_id: string;
  slug: string | null;
  full_name: string;
  photo_url: string | null;
  cutout_url: string | null;
  pos_cat: "Goalkeeper" | "Defender" | "Midfielder" | "Forward";
  country_name: string | null;
  nation_badge: string | null;
  nation_colour: string | null;
  nation_colour_secondary: string | null;
  minutes: number;
  apps: number;
  goals: number;
  assists: number;
  npxg: number;
  xa: number;
  key_passes: number;
  total_passes: number;
  accurate_passes: number;
  pass_accuracy: number;
  prog_passes: number;
  tackles_won: number;
  tackles_attempted: number;
  aerials_won: number;
  aerials_attempted: number;
  duels_won: number;
  duels_attempted: number;
  take_ons_completed: number;
  take_ons_attempted: number;
  /** Successful Tackle/Interception/BallRecovery events won in the attacking
   *  third (x >= 66) — an honest proxy for pressing volume. Not the same as
   *  a true "pressure" count (every close-down attempt, win or not) — that
   *  event doesn't exist in our WhoScored/Opta data. */
  high_press_actions: number;
}

/**
 * One "The Last Dance" hub card — a current squad member with prior World Cup
 * history (wc_player_history), i.e. the 48 curated legends. Built by
 * getWcLegends (lib/queries/wc/landing.ts).
 */
export interface WcLegendCard {
  lens_wc_player_id: string;
  slug: string | null;
  full_name: string;
  photo_url: string | null;
  country_name: string | null;
  nation_badge: string | null;
  nation_colour: string | null;
  /** Whole years at the 2026 kickoff (fixed date — the hub is statically
   *  prerendered, so the UI must not read the current clock at render). */
  age: number | null;
  caps: number | null;
  goals: number | null;
  /** Which World Cup 2026 is for them (past tournaments + 1, e.g. Messi = 6). */
  tournament_no: number;
  /** One-line hook: best finish + marquee honour ("Champion 2022 · Golden Ball ×2"). */
  hook: string;
}

export type WcHeroCategory = "scorer" | "creator" | "defender" | "keeper" | "rated";

/** One Top Performers card — the category winner is decided by matches played
 *  on the tournament's most recent matchday (calendar day, IST), but
 *  stat_value is always the player's full tournament total, not the
 *  matchday's contribution (get_wc_matchday_heroes). */
export interface WcHeroCard {
  category: WcHeroCategory;
  lens_wc_player_id: string;
  slug: string | null;
  full_name: string;
  normalized_name: string;
  photo_url: string | null;
  pos: string | null;
  country_name: string | null;
  nation_badge: string | null;
  nation_colour: string | null;
  nation_normalized: string | null;
  stat_label: string;
  stat_value: number;
}

/** The nation block on a WC player profile. */
export interface WcPlayerNation {
  lens_wc_team_id: string;
  country_name: string;
  normalized_name: string;
  fifa_code: string | null;
  badge_url: string | null;
  colour_primary: string | null;
  colour_secondary: string | null;
}

/**
 * Everything the WC player page renders. Works for ALL 1,246 squad members
 * (not just EPL-bridged ones). Event-map viz (shot/pass/heat/defensive) is
 * post-kickoff; pre-tournament those render empty states.
 */
export interface WcPlayerProfile {
  lens_wc_player_id: string;
  slug: string;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  position: string | null;
  date_of_birth: string | null;
  /** WC squad nation name (single, clean). */
  nationality: string | null;
  photo_url: string | null;
  cutout_url: string | null;
  market_value_eur: number | null;
  club_team: string | null;
  shirt_number: number | null;
  is_legend: boolean;
  international_caps: number | null;
  international_goals: number | null;
  nation: WcPlayerNation | null;
  /** From the WhoScored profile (where mapped). */
  overall_rating_ws: number | null;
  positions_ws: string | null;
  height_ws: string | null;
  /** Transfermarkt height (e.g. "1,88 m") — better-covered than height_ws. */
  height_tm: string | null;
  seasonForm: WcSeasonForm[];
  /** Aggregate of seasonForm; null when there's no form data. */
  seasonTotals: WcSeasonTotals | null;
  /** Legend-only; empty otherwise. */
  journey: WcPlayerJourney[];
  /** Legend-only rich cabinet; empty otherwise. */
  honours: WcPlayerHonour[];
  /** Transfermarkt headline trophies (shown for non-legends). */
  tmTrophies: WcTmTrophy[];
  /** EPL profile slug when this player is a dual (cross-link); else null. */
  eplSlug: string | null;
}
