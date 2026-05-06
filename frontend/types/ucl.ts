/**
 * UCL 2025/26 — TypeScript types
 * ------------------------------
 * Mirrors the JSONB shapes returned by `get_ucl_fixtures()` and
 * `get_ucl_match(p_bsd_event_id)` in Postgres. All BSD-prefixed IDs
 * are integers; player photo/cutout URLs come pre-resolved by the
 * RPC (canonical PL players' URLs override BSD-side enrichment for
 * Arsenal entries).
 */

export interface UclFixture {
  bsd_event_id: number;
  event_date: string | null;
  status: string | null;
  round_name: string | null;
  round_number: number | null;
  home_team_id: number | null;
  away_team_id: number | null;
  home_team: string | null;
  away_team: string | null;
  home_score: number | null;
  away_score: number | null;
  home_score_ht: number | null;
  away_score_ht: number | null;
  period: string | null;
  home_badge_url: string | null;
  away_badge_url: string | null;
  home_colour: string | null;
  away_colour: string | null;
}

/** One side's stats panel inside team_stats_home / team_stats_away. */
export interface UclTeamStats {
  total_shots?: number;
  shots_on_target?: number;
  ball_possession?: number;
  expected_goals?: number;
  pass_accuracy_pct?: number;
  big_chances?: number;
  big_chances_scored?: number;
  big_chances_missed?: number;
  attack?: number;
  ball_safe?: number;
  dangerous_attack?: number;
  attack_pct?: number;
  ball_safe_pct?: number;
  dangerous_attack_pct?: number;
  corner_kicks?: number;
  fouls?: number;
  yellow_cards?: number;
  offsides?: number;
  /** Ratio stats come back as { value, total, pct }. */
  crosses?: { value: number; total: number; pct: number };
  dribbles?: { value: number; total: number; pct: number };
  long_balls?: { value: number; total: number; pct: number };
  aerial_duels?: { value: number; total: number; pct: number };
  ground_duels?: { value: number; total: number; pct: number };
  final_third_phase?: { value: number; total: number; pct: number };
  xg?: { actual: number };
  // Anything else BSD ships, kept loose.
  [key: string]: unknown;
}

export interface UclMatchShell {
  bsd_event_id: number;
  bsd_league_id: number | null;
  home_team_id: number | null;
  away_team_id: number | null;
  home_team: string | null;
  away_team: string | null;
  event_date: string | null;
  status: string | null;
  round_name: string | null;
  period: string | null;
  current_minute: number | null;
  home_score: number | null;
  away_score: number | null;
  home_score_ht: number | null;
  away_score_ht: number | null;
  attendance: number | null;
  weather: { code: number; description: string } | null;
  team_stats_home: UclTeamStats | null;
  team_stats_away: UclTeamStats | null;
  team_stats_first_half: { home: UclTeamStats; away: UclTeamStats } | null;
  team_stats_second_half: { home: UclTeamStats; away: UclTeamStats } | null;
  /** [{ m: 1, v: -4 }, ...] — minute + pressure index */
  momentum: { m: number; v: number }[] | null;
  /** Per-side average pitch positions. */
  average_positions: {
    home: { pid: number; n: number; x: number; y: number; pos: string; name: string }[];
    away: { pid: number; n: number; x: number; y: number; pos: string; name: string }[];
  } | null;
  /** Cumulative xG curve, both sides. */
  xg_per_minute: {
    m: number;
    xg_home: number;
    xg_away: number;
    cum_home: number;
    cum_away: number;
  }[] | null;
}

export interface UclTeam {
  bsd_team_id: number;
  name: string;
  short_name: string | null;
  country: string | null;
  badge_url: string | null;
  logo_url: string | null;
  colour_primary: string | null;
  colour_secondary: string | null;
}

export interface UclLineupEntry {
  bsd_lineup_id: number;
  bsd_team_id: number;
  is_home: boolean;
  bsd_player_id: number;
  bsd_api_id: number | null;
  name: string | null;
  position: string | null;
  jersey_number: string | null;
  is_starter: boolean;
  formation: string | null;
  rating: number | null;
  goals: number | null;
  yellow_card: boolean | null;
  red_card: boolean | null;
  sub_in: number | null;
  sub_out: number | null;
  replaces_player_id: number | null;
  replaced_by_player_id: number | null;
  /** Pre-resolved by the RPC: canonical PL photo if available, else BSD/TSDB-side. */
  photo_url: string | null;
  cutout_url: string | null;
  /** Non-null only when this BSD player was bridged to a canonical PL player (Arsenal squad). */
  lens_player_id: string | null;
}

export interface UclShot {
  bsd_shot_id: number;
  minute: number;
  added_time: number | null;
  bsd_api_id: number | null;
  is_home: boolean;
  xg: number | null;
  xgot: number | null;
  /** save | miss | block | post | goal */
  shot_type: string;
  /** regular | penalty (null when not a goal) */
  goal_type: string | null;
  /** corner | assisted | set-piece | regular | fast-break | penalty */
  situation: string | null;
  /** head | right-foot | left-foot */
  body_part: string | null;
  pos_x: number | null;
  pos_y: number | null;
  gm_x: number | null;
  gm_y: number | null;
  gm_z: number | null;
  gm_label: string | null;
  block_x: number | null;
  block_y: number | null;
  player_name: string | null;
}

export interface UclIncident {
  bsd_incident_id: number;
  /** period | substitution | injuryTime | card | varDecision | goal */
  type: string;
  minute: number | null;
  added_time: number | null;
  is_home: boolean | null;
  text: string | null;
  player_id: number | null;
  player_in_id: number | null;
  player_out_id: number | null;
  card_type: string | null;
  goal_type: string | null;
  assist_player_id: number | null;
  decision: string | null;
  confirmed: boolean | null;
  length: number | null;
  home_score: number | null;
  away_score: number | null;
  /** Resolved names for the various player_*_id columns. */
  player_name: string | null;
  player_in_name: string | null;
  player_out_name: string | null;
  assist_player_name: string | null;
}

export interface UclPlayerStat {
  bsd_player_stat_id: number;
  bsd_player_id: number;
  bsd_team_id: number;
  minutes_played: number | null;
  rating: number | null;
  goals: number | null;
  goal_assist: number | null;
  expected_goals: number | null;
  expected_assists: number | null;
  total_shots: number | null;
  shots_on_target: number | null;
  total_pass: number | null;
  accurate_pass: number | null;
  key_pass: number | null;
  total_tackle: number | null;
  interception: number | null;
  yellow_card: number | null;
  red_card: number | null;
  saves: number | null;
  name: string | null;
  short_name: string | null;
  position: string | null;
  jersey_number: string | null;
  photo_url: string | null;
  cutout_url: string | null;
  lens_player_id: string | null;
}

export interface UclMatchFull {
  match: UclMatchShell;
  home_team: UclTeam;
  away_team: UclTeam;
  lineups: UclLineupEntry[];
  shots: UclShot[];
  incidents: UclIncident[];
  player_stats: UclPlayerStat[];
}
