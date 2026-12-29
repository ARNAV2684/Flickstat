export interface Player {
  lens_player_id: string;
  name: string;
  normalized_name?: string;
  position: string | null;
  photo_url: string | null;
  cutout_url: string | null;
}

export interface PlayerWithStats extends Player {
  // Understat
  player_id_us: string | null;
  goals_us: number | null;
  assists_us: number | null;
  games_us: number | null;
  minutes_us: number | null;
  npxg_us: number | null;
  xa_us: number | null;
  npg_us: number | null;
  xg_chain_us: number | null;
  xg_buildup_us: number | null;
  key_passes_us: number | null;
  // WhoScored
  player_id_ws: string | null;
  overall_rating_ws: number | null;
  team_name_ws: string | null;
  season_stats_ws: SeasonStatWs[] | null;
  nationality_ws: string | null;
  age_ws: number | null;
  height_ws: string | null;
  positions_ws: string | null;
  dob_ws: string | null;
  // Transfermarkt
  market_value_tm: string | null;
  // Team
  badge_url: string | null;
  logo_url?: string | null;
  colour_primary: string | null;
  colour_secondary: string | null;
  team_name: string | null;
}

/** Row from get_top_dribblers RPC — PlayerWithStats plus dribble counts */
export interface TopDribbler extends PlayerWithStats {
  dribbles_successful: number | null;
  dribbles_attempted: number | null;
  dribbles_success_pct: number | null;
}

/** Base shape shared by every get_gameweek_top_* RPC.
 *  `match_home`/`match_away`/`match_date` describe the most recent match the
 *  player featured in during the window. `match_count` tells us whether they
 *  appeared in one match or multiple. `window_start`/`window_end` bound the
 *  gameweek (default last 7 days of completed fixtures). */
export interface GameweekLeaderBase {
  lens_player_id: string;
  name: string;
  normalized_name: string;
  position: string | null;
  photo_url: string | null;
  player_id_us: string | null;
  player_id_ws: string | null;
  team_name: string | null;
  badge_url: string | null;
  colour_primary: string | null;
  colour_secondary: string | null;
  market_value_tm: string | null;
  match_home: string | null;
  match_away: string | null;
  match_date: string | null;
  match_count: number;
  window_start: string;
  window_end: string;
}

export interface GameweekTopShooter extends GameweekLeaderBase {
  shots: number;
  goals: number;
}
export interface GameweekTopCreator extends GameweekLeaderBase {
  key_passes: number;
}
export interface GameweekTopDribbler extends GameweekLeaderBase {
  dribbles_successful: number;
  dribbles_attempted: number;
  dribbles_success_pct: number;
}
export interface GameweekTopGoalkeeper extends GameweekLeaderBase {
  saves: number;
}
export interface GameweekTopDefender extends GameweekLeaderBase {
  def_actions_total: number;
  tackles: number;
  interceptions: number;
}

/** Row from get_top_defensive_workhorses RPC — PlayerWithStats plus defensive breakdown */
export interface TopDefensiveWorkhorse extends PlayerWithStats {
  def_actions_total: number | null;
  tackles: number | null;
  interceptions: number | null;
  ball_recoveries: number | null;
  clearances: number | null;
  blocks: number | null;
  aerials_won: number | null;
}

/** Full player profile returned by get_player_by_slug */
export interface PlayerProfile extends PlayerWithStats {
  date_of_birth: string | null;
  nationality: string | null;
  height: string | null;
  current_international: string | null;
  team_slug: string | null;
  logo_url: string | null;
  yellow_cards_us: number | null;
  red_cards_us: number | null;
  strengths_ws: string[] | null;
  weaknesses_ws: string[] | null;
  style_of_play_ws: string[] | null;
  citizenship_tm: string | null;
  /** Transfermarkt contract expiry (ISO date). Null for ~14% of players. */
  contract_expires_tm: string | null;
}

export interface SeasonStatWs {
  tournament: string;
  season_id: number;
  apps: string;
  goals: number | null;
  assists: number | null;
  yc: number | null;
  rc: number | null;
  spg: number | null;
  rating: number | null;
}

export interface DerivedPlayerStats {
  goalsPerNinety: number | null;
  assistsPerNinety: number | null;
  xgPerShot: number | null;
  shotAccuracy: number | null;
  conversionRate: number | null;
  xgDifference: number | null;
  minutesPerGoal: number | null;
  // Shot-type breakdown (Understat-derived). null when no shots.
  // shotAccuracy above is already (Goal+SavedShot)/totalShots — same as Shots on Target %.
  headedShots: number | null;
  headedShotsOnTargetPct: number | null;
  // Set-piece counts. null when zero attempts (so the row hides).
  penaltiesTaken: number | null;
  penaltiesScored: number | null;
  freeKickGoals: number | null;
}

export type PositionCategory = "Forward" | "Midfielder" | "Defender" | "Goalkeeper";

export interface HeatmapCell {
  grid_x: number;
  grid_y: number;
  count: number;
}

export interface TouchEvent {
  x: number;
  y: number;
  event_type: string;
  outcome: string | null;
  minute: number;
  is_key_pass: boolean | null;
  is_progressive: boolean | null;
  home_team?: string | null;
  away_team?: string | null;
  match_date?: string | null;
  /** WhoScored event id (`<ws match id>_<index>`), stable across re-scrapes.
   *  What the viz API addresses one event by (migration 0176). */
  event_id?: string;
  second?: number | null;
}

export type HeatmapFilter = "all" | "pass" | "carry" | "shot" | "dribble" | "defensive";

export interface PassEvent {
  x: number;
  y: number;
  end_x: number;
  end_y: number;
  minute: number;
  outcome: string;
  is_key_pass: boolean;
  is_progressive: boolean;
  home_team: string;
  away_team: string;
  match_date: string;
  /**
   * Who received this pass. Inferred at ingest from the next on-ball event
   * (migration 0133); WhoScored does not record it.
   *
   * OPTIONAL, AND NULL IS A REAL ANSWER, for four different reasons:
   *   - the pass was unsuccessful, so nobody on this team received it
   *   - the competition/season has not been backfilled (only EPL and LALIGA
   *     2026/27 have receivers today)
   *   - the receiver is not mapped to a Lens player, so `receiver_id` is set
   *     but `receiver_name` is null (0.02% EPL, 0.31% LALIGA)
   *   - the event stream was ambiguous, usually an aerial duel
   * Treat null as "unknown receiver", never as a missing teammate.
   *
   * Optional rather than required because `PassEvent` is shared with the World
   * Cup queries and the thumbnail components, which have no receivers at all.
   *
   * ACCURACY, measured against key passes (where the answer is known, since a
   * key pass must be followed by a shot from whoever received it): 99.8% of
   * stored receivers are correct, over 99.5% of successful passes have one.
   * The residual error clusters around aerials and duels, so aggregate counts
   * are sound but no single pass should be presented as certain.
   *
   * For a "top receivers" panel: group these client-side, show raw counts
   * always, and only show percentages above ~50 successful passes. A third of
   * players this season are under that, and a percentage off 30 passes is
   * noise.
   */
  receiver_id?: string | null;
  receiver_name?: string | null;
  /** WhoScored event id (`<ws match id>_<index>`), stable across re-scrapes.
   *  What the viz API addresses one pass by (migration 0176). */
  event_id?: string;
  second?: number | null;
}

export type PassFilter = "all" | "progressive" | "key" | "corner";

export interface DefensiveAction {
  x: number;
  y: number;
  event_type: string; // Tackle | Interception | BallRecovery | Aerial | Clearance
  outcome: string;
  minute: number;
  home_team: string;
  away_team: string;
  match_date: string;
  /** WhoScored event id (`<ws match id>_<index>`), stable across re-scrapes.
   *  What the viz API addresses one event by (migration 0176). */
  event_id?: string;
  second?: number | null;
}

export type DefensiveFilter = "all" | "Tackle" | "Interception" | "BallRecovery" | "Aerial" | "Clearance";

export interface GoalkeeperEvent {
  x: number;
  y: number;
  event_type: string; // Save | Claim | KeeperSweeper | Punch | KeeperPickup | Smother
  outcome: string;
  minute: number;
  /**
   * Match context. Null when the event's match or a club alias doesn't
   * resolve (get_goalkeeper_events LEFT JOINs, migration 0155), so the maps
   * keep every event while the Last-5 sparkline skips the unkeyable ones.
   */
  home_team: string | null;
  away_team: string | null;
  match_date: string | null;
  /**
   * Ids added in 0155, for club competitions only. Optional because the
   * World Cup reader (lib/queries/wc/player-analysis.ts) builds this shape
   * from wc_ tables, whose match and team ids are a different id space.
   */
  match_id_ws?: string | null;
  lens_match_id?: string | null;
  home_team_id?: string | null;
  away_team_id?: string | null;
  /** The keeper's own side: WhoScored name and lens_team_id. */
  team_name?: string | null;
  team_id?: string | null;
}

/**
 * One on-target shot a goalkeeper faced (saved or conceded), seen from the
 * SHOOTER's side: x/y are Understat coords with the attacked goal at x = 1,
 * exactly like `Shot`, so the save map reuses the shot map's pitch maths.
 * Club rows come from `get_goalkeeper_shots_faced` (migration 0162), World
 * Cup rows from `getWcGoalkeeperShotsFaced`.
 */
export interface ShotFaced {
  shot_id: string;
  x: number;
  y: number;
  xg: number;
  /** BSD only — every WC shot, plus club shots from BSD-fallback matches.
   *  Null for Understat shots, which have no xGOT. */
  xgot: number | null;
  result: "SavedShot" | "Goal";
  /** Understat vocabulary (OpenPlay, Penalty, …) — see SITUATION_LABELS. */
  situation: string;
  /** Body part, Understat vocabulary (RightFoot, Head, …) — see BODY_LABELS. */
  shot_type: string;
  minute: number;
  shooter_name: string | null;
  /** Profile link for the shooter; null when he isn't matched to a player. */
  shooter_href: string | null;
  home_team: string;
  away_team: string;
  match_date: string;
}

export interface RadarData {
  position_category: PositionCategory;
  /**
   * The competition these percentiles were ranked within.
   *
   * Percentile ranks are computed per (competition, season, position) — see
   * get_player_radar — so two radars carrying different codes were ranked
   * against different populations and cannot share a denominator. Optional
   * because the WC radar RPC does not return it.
   */
  competition_code?: string;
  /**
   * Minutes played in THIS competition-season — the same scope the
   * percentiles were computed for.
   *
   * Prefer this over PlayerProfile.minutes_us anywhere the radar is being
   * gated or described. The profile figure comes from the v_display_* views,
   * which only ever expose the current season, so on a page showing an older
   * season the two disagree. Optional for the same reason as
   * competition_code: the WC radar RPC does not return it.
   */
  minutes?: number;
  outfield_count: number;
  peer_count: number;
  full: Record<string, number>;        // vs all outfield players
  percentiles: Record<string, number>; // vs position peers
  /**
   * The median player of this position, expressed on the SAME all-outfield
   * scale as `full` — the Full radar's dotted reference line. Keyed like
   * `full`. Null for goalkeepers (no outfield scale exists for them) and
   * absent from the WC radar RPC, which doesn't compute it; the overlay
   * simply doesn't render in either case.
   *
   * A median of `percentiles` would be pointless — it's 50 on every axis by
   * construction, which the chart's 50-ring already draws.
   */
  position_median?: Record<string, number> | null;
}

export type RadarProfile = "full" | "offense" | "defense";

/**
 * Minimal player row used by the compare-search modal. Returned by
 * the `get_compare_candidates` RPC. Carries everything the modal
 * needs to render a row + link to /compare/[slugA]/[slugB] without
 * any client-side data joins.
 */
export interface CompareCandidate {
  lens_player_id: string;
  name: string;
  /** URL slug source — `normalized_name.replace(/ /g, "-")` */
  normalized_name: string;
  photo_url: string | null;
  /** Raw position string (e.g. "Centre-Forward", "Attacking Midfield") */
  position_raw: string | null;
  team_name: string | null;
  badge_url: string | null;
  colour_primary: string | null;
  minutes_us: number;
  goals_us: number;
}

/**
 * A compare candidate tagged with the competition its minutes were played
 * in, so the search modal can group results by league.
 *
 * The `get_compare_candidates` RPC is single-competition by design — it
 * ranks by minutes within one league — so the tag is applied in the query
 * layer after the per-league calls resolve, not returned by the RPC.
 */
export interface PooledCompareCandidate extends CompareCandidate {
  competition_code: string;
  competition_name: string;
}

/**
 * Long-ball pass stats for a player. Returned by the
 * `get_player_long_ball_stats` RPC. Used in the compare-flow MID/DEF/GK
 * stat groups to surface long-passing accuracy.
 */
export interface PlayerLongBallStats {
  total_long_balls: number;
  successful_long_balls: number;
}

/**
 * Match-level GK aggregates: matches played, goals conceded, clean
 * sheets, penalties faced, penalties saved. Returned by
 * `get_goalkeeper_match_stats`. Used by the compare-flow GK stat group
 * for richness beyond the raw counter stats in PlayerEventStats.
 */
export interface GoalkeeperMatchStats {
  matches_played: number;
  goals_conceded: number;
  clean_sheets: number;
  penalties_faced: number;
  penalties_saved: number;
}

/**
 * Per-player appearance + clean-sheet aggregates. Differs from
 * GoalkeeperMatchStats above by being valid for outfield players too —
 * uses on-pitch minutes (≥60 min for clean sheet) so a CB who only
 * played 20 min of a 0-0 doesn't get credited a clean sheet.
 */
export interface PlayerAppearanceStats {
  matches_played: number;
  goals_conceded: number;
  clean_sheets: number;
}

/**
 * The half of a player profile that changes with the season.
 *
 * PlayerProfile is fetched by slug before the season list is known, so it
 * cannot be scoped — it carries identity (name, photo, club, position).
 * These fields are fetched once ?season= has been resolved and merged over
 * it. Every one is nullable on purpose: a player with no Understat or
 * WhoScored row for the selected season should render "—", not the other
 * season's number, which is the bug this split fixes.
 */
export interface PlayerSeasonStats {
  goals_us: number | null;
  assists_us: number | null;
  games_us: number | null;
  minutes_us: number | null;
  npxg_us: number | null;
  xa_us: number | null;
  npg_us: number | null;
  xg_chain_us: number | null;
  xg_buildup_us: number | null;
  key_passes_us: number | null;
  yellow_cards_us: number | null;
  red_cards_us: number | null;
  overall_rating_ws: number | null;
  age_ws: number | null;
  height_ws: string | null;
  positions_ws: string | null;
  season_stats_ws: SeasonStatWs[] | null;
  strengths_ws: string[] | null;
  weaknesses_ws: string[] | null;
  style_of_play_ws: string[] | null;
}

export interface PlayerEventStats {
  total_passes: number;
  successful_passes: number;
  key_passes_event: number;
  progressive_passes: number;
  total_tackles: number;
  successful_tackles: number;
  total_aerials: number;
  successful_aerials: number;
  clearances: number;
  interceptions: number;
  ball_recoveries: number;
  saves: number;
  claims: number;
  keeper_sweeper: number;
  punches: number;
  smothers: number;
  keeper_pickups: number;
  total_take_ons: number;
  successful_take_ons: number;
  total_shots_event: number;
  // Discipline
  yellow_cards: number;
  straight_red_cards: number;
  second_yellow_cards: number;
  fouls_committed: number;
  fouls_won: number;
  // On-ball / defensive detail
  dispossessions: number;
  challenges_lost: number;
  blocked_passes: number;
  // Geometric pass metrics (successful only for completion-rate semantics).
  // Penalty area = end_x ≥ 83 AND |end_y - 50| ≤ 21 on a 0..100 pitch.
  passes_into_box: number;
  passes_into_final_third: number;
  // Crosses approximated geometrically (no qualifier flag in scrape):
  // pass from wide channel (y < 21 OR y > 79) ending in the box.
  crosses_attempted: number;
  crosses_completed: number;
  // Activity in opposition penalty area (touch-flavoured events only).
  poss_in_pen_area: number;
  // Substitution detail from event log (Started ≈ apps − subs_on).
  subs_on: number;
  subs_off: number;
}

/**
 * Row returned by the `get_season_player_scatter` RPC.
 * One row per qualifying player (minutes >= min_minutes AND
 * normalize_position(position) IS NOT NULL).
 * Frontend picks X/Y axes client-side from these columns.
 */
export interface SeasonScatterPlayer {
  lens_player_id: string;
  name: string;
  photo_url: string | null;
  cutout_url: string | null;
  position_raw: string | null;
  position_cat: "GK" | "DEF" | "MID" | "FWD" | null;
  team_name: string | null;
  badge_url: string | null;
  logo_url: string | null;
  colour_primary: string | null;
  colour_secondary: string | null;
  market_value_eur: number | null;
  games_us: number | null;
  minutes_us: number | null;
  goals_us: number | null;
  npg_us: number | null;
  assists_us: number | null;
  npxg_us: number | null;
  xa_us: number | null;
  key_passes_us: number | null;
  xg_chain_us: number | null;
  xg_buildup_us: number | null;
  yellow_cards_us: number | null;
  red_cards_us: number | null;
  overall_rating_ws: number | null;
  successful_take_ons?: number | null;
  /** Shots, own goals excluded (club_shots, 0167). */
  shots?: number | null;
  /** Completed passes WhoScored flags as progressive (0167). */
  prog_passes?: number | null;
  /** Derived from event positions: 10+ units towards goal outside the own 40% (0167). */
  prog_carries?: number | null;
  tackles_won?: number | null;
  interceptions?: number | null;
  /** Player page slug (0167). */
  slug?: string | null;
}
