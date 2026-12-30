export interface Match {
  lens_match_id: string;
  match_date: string;
  home_team: string;
  away_team: string;
  home_score: number | null;
  away_score: number | null;
}

/** Full match profile returned by get_match_by_slug */
export interface MatchProfile {
  lens_match_id: string;
  match_date: string;
  home_team: string;
  away_team: string;
  home_score: number | null;
  away_score: number | null;
  competition: string | null;
  season: string | null;
  home_badge_url: string | null;
  away_badge_url: string | null;
  home_colour: string | null;
  away_colour: string | null;
  /** Secondary colour — used as a fallback on combined shot map / xG bar
   *  when the home and away primaries would clash (e.g. two red teams). */
  home_colour_secondary: string | null;
  away_colour_secondary: string | null;
  home_team_slug: string;
  away_team_slug: string;
  ws_match_id: string | null;
  us_match_id: string | null;
  lineups: MatchLineupPlayer[] | null;
}

export interface MatchLineupPlayer {
  player_name: string;
  player_id_ws: string;
  position_ws: string;
  shirt_number: number | null;
  is_starter: boolean;
  team: string;
  formation: string;
  /** Collision-safe profile slug (WC). Optional — EPL derives it from the name. */
  player_slug?: string | null;
}

/** One side's actions in one of nine zones, in its own direction of play
 *  (third 0 = its own, lane 0 = its left), for one half and game state
 *  (get_match_zone_control, 0166). Keepers are left out. */
export interface ZoneCell {
  third: 0 | 1 | 2;
  lane: 0 | 1 | 2;
  half: 1 | 2;
  /** The side's own state at the time. */
  state: "level" | "ahead" | "behind";
  /** Passes, ball touches, take-ons and shots. */
  on_ball: number;
  /** Successful tackles, interceptions and ball recoveries. */
  defensive: number;
}

export interface ZoneControlSide {
  zones: ZoneCell[];
  /** Share of final-third touches over the side's earlier matches; null before its first. */
  season_tilt: number | null;
  season_matches: number;
}

export interface MatchZoneControl {
  home: ZoneControlSide;
  away: ZoneControlSide;
  goals: { minute: string; period: "FirstHalf" | "SecondHalf" | null; side: "home" | "away" }[];
}

/** One route into the final third: entries, and the open-play shots and xG
 *  of the attacks that came in that way (get_match_attack_routes, 0165). */
export interface AttackRoute {
  attacks: number;
  by_pass: number;
  by_carry: number;
  shots: number;
  xg: number;
}

export type AttackRouteKey = "left" | "centre" | "right" | "won_high" | "none";

export interface AttackRoutesSide {
  routes: Partial<Record<AttackRouteKey, AttackRoute>>;
  /** The side's earlier matches this season, summed. */
  season: Partial<Record<AttackRouteKey, AttackRoute>>;
  season_matches: number;
  /** Open-play shots by Understat's last action; null when BSD supplied the shots. */
  last_actions: { action: string; n: number }[] | null;
  set_pieces: { shots: number; xg: number };
}

export interface MatchAttackRoutes {
  home?: AttackRoutesSide;
  away?: AttackRoutesSide;
}

/** When something happened to a player, by half (get_match_lineups, 0164). */
export interface LineupMoment {
  minute: number;
  period: "FirstHalf" | "SecondHalf" | null;
}

/** One squad member and what he did in the match. */
export interface LineupPlayer {
  player_id_ws: string;
  name: string;
  slug: string | null;
  photo_url: string | null;
  shirt: number | null;
  /** WhoScored position code (GK, DC, AML, FW...) or "Sub" for the bench. */
  position: string;
  is_starter: boolean;
  goals: LineupMoment[];
  own_goals: LineupMoment[];
  yellow: LineupMoment | null;
  red: (LineupMoment & { second_yellow: boolean }) | null;
  sub_off: (LineupMoment & { by: string | null }) | null;
  sub_on: (LineupMoment & { for: string | null }) | null;
}

export interface LineupSide {
  formation: string | null;
  players: LineupPlayer[];
}

/** Both squads of a club match (get_match_lineups, 0164). */
export interface MatchLineups {
  home?: LineupSide;
  away?: LineupSide;
}

/** One result in a team's form strip, oldest first. */
export interface MatchHeaderFormItem {
  r: "W" | "D" | "L";
  opponent: string;
  is_home: boolean;
  score: string;
  date: string;
}

export interface MatchHeaderSide {
  lens_team_id: string | null;
  /** League position before this match kicked off; null before a side's first match. */
  position_before: number | null;
  /** League position straight after it (equal to before for an unplayed match). */
  position_after: number | null;
  form: MatchHeaderFormItem[];
}

export interface MatchHeaderGoal {
  side: "home" | "away";
  minute: number;
  second: number;
  period: "FirstHalf" | "SecondHalf" | null;
  player_name: string;
  player_slug: string | null;
  photo_url: string | null;
  is_own_goal: boolean;
  is_penalty: boolean;
}

/** Everything the match header shows beyond the score (get_match_header, 0162). */
export interface MatchHeaderData {
  competition: { code: string; name: string; short_label: string | null; badge_url: string | null };
  matchweek: number | null;
  kickoff_utc: string | null;
  venue: string | null;
  ht: { home: number; away: number } | null;
  goals: MatchHeaderGoal[];
  home: MatchHeaderSide;
  away: MatchHeaderSide;
  /** League table straight after this match. */
  table: { position: number; lens_team_id: string; points: number; name: string }[];
}

/** Key match event (goal, card, substitution) */
export interface MatchKeyEvent {
  event_type: "Goal" | "Card" | "Substitution";
  team: string;
  side: "home" | "away";
  minute: number;
  second: number;
  /** WhoScored's value, passed through: a second booking is "SecondYellow". */
  card_type: "Yellow" | "SecondYellow" | "Red" | null;
  player_name: string;
  player_slug: string | null;
  /** True when cross-provider detection identifies an own goal */
  is_own_goal: boolean;
  /** For subs: player coming off. For goals/cards: null */
  secondary_name: string | null;
  secondary_slug: string | null;
  /** Match phase (WC knockouts): "regular" | "extra_time". Absent for EPL. */
  phase?: "regular" | "extra_time";
  /** Club matches (0163): the half, which places stoppage time. */
  period?: "FirstHalf" | "SecondHalf" | null;
  /** Club matches (0163): the scorer's, booked player's or incoming sub's photo. */
  photo_url?: string | null;
  /** Club matches (0163): goals only, from club_shots. */
  is_penalty?: boolean;
}

/** Flank attack zone data */
export interface FlankZone {
  flank: "left" | "center" | "right";
  attacks: number;
  shots: number;
  xg: number;
}

export interface MatchFlankStats {
  home: FlankZone[];
  away: FlankZone[];
}

/** Aggregated team stats for broadcast-style stat bars */
export interface MatchTeamStats {
  possession_home: number;
  possession_away: number;
  shots_home: number;
  shots_away: number;
  shots_on_target_home: number;
  shots_on_target_away: number;
  passes_home: number;
  passes_away: number;
  pass_accuracy_home: number;
  pass_accuracy_away: number;
  key_passes_home: number;
  key_passes_away: number;
  corners_home: number;
  corners_away: number;
  tackles_home: number;
  tackles_away: number;
  interceptions_home: number;
  interceptions_away: number;
  fouls_home: number;
  fouls_away: number;
  aerials_won_home: number;
  aerials_won_away: number;
  clearances_home: number;
  clearances_away: number;
}

/** Lightweight momentum event (key passes + successful take-ons) */
export interface MatchMomentumEvent {
  minute: number;
  side: "home" | "away";
  event_type: "KeyPass" | "TakeOn";
}

/** Territorial zone (6 zones per team: Def/Mid/Att × Left/Right) */
export interface TerritorialZone {
  zone: "def_left" | "def_right" | "mid_left" | "mid_right" | "att_left" | "att_right";
  zone_order: number;
  touches: number;
  pct: number;
}

export interface MatchHeatmapData {
  home: TerritorialZone[];
  away: TerritorialZone[];
}

/** Pass network player node */
export interface PassNetworkPlayer {
  player_id: string;
  name: string;
  short_name: string;
  avg_x: number;
  avg_y: number;
  passes: number;
}

/** Pass network connection */
export interface PassNetworkConnection {
  from_id: string;
  to_id: string;
  count: number;
}

export interface PassNetworkTeam {
  players: PassNetworkPlayer[];
  connections: PassNetworkConnection[];
}

export interface MatchPassNetwork {
  home: PassNetworkTeam;
  away: PassNetworkTeam;
}

/** Per-player match stats for scatter plot */
export interface MatchPlayerStat {
  name: string;
  team: string;
  side: "home" | "away";
  minutes_played: number;
  passes: number;
  key_passes: number;
  defensive: number;
  dribbles: number;
  shot_assists: number;
  goals: number;
  aerials_won: number;
  fouls_drawn: number;
  progressive_passes: number;
  /** Cutout (preferred) or headshot. Optional — absent when the player can't be
   *  resolved to a canonical profile; the scatter falls back to initials. */
  photo_url?: string | null;
}

/** A shot in a match: Understat's, or BSD's converted to Understat's shape */
export interface MatchShot {
  player_id_us: string;
  side: "h" | "a";
  minute: number;
  x: number;
  y: number;
  xg: number;
  result: string;
  situation: string;
  shot_type: string;
  last_action: string;
  player_name?: string;
  player_photo_url?: string;
  /** True when this "goal" is an own goal — render distinctly, never as the
   *  shooter's scored goal. Club shots set it from either provider; WC shots
   *  from BSD. */
  is_own_goal?: boolean;
  /** Which provider the shot (and its xG model) came from. Club shots only. */
  source?: "understat" | "bsd";
  /** The shot's provider id (club_shots.shot_id): what the viz API addresses
   *  one shot by. Club shots only. */
  shot_id?: string;
}
