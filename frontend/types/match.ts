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
}
