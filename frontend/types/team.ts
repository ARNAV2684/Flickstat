export interface Team {
  lens_team_id: string;
  name: string;
  normalized_name: string;
  badge_url: string | null;
  logo_url: string | null;
  colour_primary: string | null;
  colour_secondary: string | null;
}

/** Extended team profile returned by get_team_by_slug */
export interface TeamProfile extends Team {
  country: string | null;
  league: string | null;
  wins: number;
  draws: number;
  losses: number;
  goals_for: number;
  goals_against: number;
  league_position: number;
  points: number;
  played: number;
  match_names: string[];
}

/** Row shape returned by get_team_seasons() -- drives the team page's season switcher. */
export interface TeamSeason {
  competition_code: string;
  competition_name: string;
  season_start_year: number;
  season_label: string;
  matches: number;
}

export interface TeamSquadPlayer {
  lens_player_id: string;
  name: string;
  position: string | null;
  photo_url: string | null;
  cutout_url: string | null;
  apps: number;
  goals: number;
  assists: number;
  rating: number | null;
  minutes: number;
  normalized_name: string | null;
}

export interface FormationPlayer {
  lens_player_id: string | null;
  name: string;
  short_name: string;
  normalized_name: string | null;
  position_ws: string;
  shirt_number: number | null;
  photo_url: string | null;
  cutout_url: string | null;
  goals: number;
  assists: number;
  rating: number | null;
}

export interface TeamFormationData {
  formation: string;
  match_date: string;
  opponent: string;
  is_home: boolean;
  players: FormationPlayer[];
}

export interface MatchWithTeams {
  lens_match_id: string;
  /** Competition-local matchday. What queries filter and group on. */
  match_date: string;
  /**
   * Exact kickoff instant, ISO 8601 with an offset. Null for matches scraped
   * before the column existed, and for the 2025/26 back-catalogue -- render
   * the date alone when it is missing rather than guessing a time.
   */
  kickoff_utc: string | null;
  home_team: string;
  away_team: string;
  home_score: number | null;
  away_score: number | null;
  competition: string | null;
  home_badge: string | null;
  away_badge: string | null;
  home_colour: string | null;
  away_colour: string | null;
  /**
   * The canonical club behind home_team / away_team. Join on these, not on the
   * names: home_team is WhoScored's spelling ("Brighton"), while every
   * teams-backed RPC speaks Transfermarkt ("Brighton & Hove Albion"). Null only
   * when the club could not be resolved at all, which also leaves it badgeless.
   */
  home_lens_team_id: string | null;
  away_lens_team_id: string | null;
}

export interface StandingsRow {
  team_name: string;
  lens_team_id: string;
  badge_url: string | null;
  colour_primary: string | null;
  normalized_name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  position: number;
}

export interface FormTableRow {
  team_name: string;
  lens_team_id: string;
  badge_url: string | null;
  colour_primary: string | null;
  normalized_name: string;
  form: string;        // e.g. "WWDLW" (most recent first)
  form_points: number; // points from last 5
}

export interface XgTableRow {
  team_name: string;
  lens_team_id: string;
  badge_url: string | null;
  colour_primary: string | null;
  normalized_name: string;
  xg_for: number;
  xg_against: number;
  xg_diff: number;
  goals_for: number;
  goals_against: number;
  goals_diff: number;
  matches_played: number;
}

export interface TeamTrajectoryPoint {
  gameweek: number;
  match_date: string;
  lens_match_id: string;
  match_slug: string;
  opponent: string;
  opponent_slug: string;
  opponent_badge: string | null;
  is_home: boolean;
  goals_for: number;
  goals_against: number;
  result: "W" | "D" | "L";
  points: number;
  won: number;
  drawn: number;
  lost: number;
  gd: number;
  position: number;
}

export interface TeamAnalytics {
  chance_creation: { x: number; y: number; event_type: string }[];
  goal_timing: { band: string; goals_for: number; goals_against: number }[];
  press_height: { team_name: string; avg_x: number; badge_url: string | null }[];
  foul_data: { team_name: string; fouls: number; avg_x: number; badge_url: string | null }[];
  pass_network: {
    players: { player_id: string; name: string; short_name: string; avg_x: number; avg_y: number; passes: number }[];
    connections: { from_id: string; to_id: string; count: number }[];
  };
  /**
   * EVERY defensive action as its own point. Dropped on the way out in
   * lib/queries/team.ts, because nothing reads a single action: the pressing
   * card bins them, and get_team_pressing_zones does that binning in SQL for
   * a flat 8 KB instead of 21 KB today and 115 KB by May. The field stays on
   * the type because the RPC still returns it; read `PressingZones` instead.
   */
  pressing_zones?: { x: number; y: number; event_type: string }[];
  press_rank: number;
}

/** One goal in a fixture's expanded detail. */
export interface FixtureGoal {
  minute: number;
  /** The side the goal COUNTS FOR, which for an own goal is not the scorer's
   *  own side. Resolved in migration 0135, not here. */
  side: "home" | "away";
  /** Null when the scorer is not mapped to a Lens player. */
  player_name: string | null;
  is_own_goal: boolean;
}

/**
 * What a played fixture expands to show: goalscorers plus the three tiles.
 *
 * Fetched for the WHOLE season in one call (get_team_fixture_details), not per
 * match on tap. Possession is pass share, the same definition
 * get_match_team_stats uses; it is not ball-time possession.
 */
export interface TeamFixtureDetail {
  lens_match_id: string;
  possession_home: number | null;
  possession_away: number | null;
  shots_home: number;
  shots_away: number;
  xg_home: number | null;
  xg_away: number | null;
  goals: FixtureGoal[];
}

/** One point on a club's season line: after its nth game. */
export interface RacePoint {
  /** The club's OWN match count, not the competition matchday. */
  game_no: number;
  points: number;
  position: number;
}

/** A club the trajectory chart draws a line for. */
export interface RaceTeam {
  lens_team_id: string;
  name: string;
  normalized_name: string;
  badge_url: string | null;
  colour_primary: string | null;
  is_focus: boolean;
  position: number;
  points: number;
  games: number;
  series: RacePoint[];
}

/**
 * The top four as it ACTUALLY STOOD after one of this club's games.
 *
 * Computed over the whole division in SQL, not over the handful of clubs in
 * `teams`: a club lying ninth today may well have been third in September,
 * and a top four drawn from six lines would quietly omit it.
 */
export interface RaceSnapshot {
  game_no: number;
  top: {
    name: string;
    normalized_name: string;
    is_focus: boolean;
    position: number;
    points: number;
  }[];
}

export interface LeagueRace {
  teams: RaceTeam[];
  snapshots: RaceSnapshot[];
}

/** One cell of the 9x6 pressing grid, with the league average beside it. */
export interface PressingCell {
  col: number;
  row: number;
  tackle: number;
  interception: number;
  recovery: number;
  /** Per-club averages across the division, on the same filters. */
  league_tackle: number;
  league_interception: number;
  league_recovery: number;
}

/**
 * The pressing card's data, binned in SQL.
 *
 * `x_sum` is the sum of the TRUE x per action type, so press height is a real
 * mean rather than a mean of cell centres.
 */
export interface PressingZones {
  cells: PressingCell[];
  x_sum: { tackle: number; interception: number; recovery: number };
  league_teams: number;
}

/**
 * One goal in a club's season, from the WhoScored event feed.
 *
 * `is_for` already accounts for own goals, which WhoScored files under the
 * team of the player who scored them. See migration 0139.
 */
export interface TimelineGoal {
  minute: number;
  /** "FirstHalf" or "SecondHalf". Needed because minute alone cannot place a
   *  stoppage-time goal in the right fifteen-minute window. */
  period: string;
  is_for: boolean;
  is_own_goal: boolean;
  /** Null when the scorer is not mapped to a Lens player. */
  scorer: string | null;
  opponent: string;
  is_home: boolean;
  match_date: string;
  match_slug: string;
}

/**
 * One chance this club created: a key pass, and what became of the shot.
 *
 * `c` and `m` index into ChanceCreation.creators and .matches. The strings
 * are interned because they repeat on nearly every chance (see migration
 * 0140); carried inline they roughly doubled the payload.
 */
export interface Chance {
  /** WhoScored pitch coordinates of the PASS, 0 to 100 along each axis. */
  x: number;
  y: number;
  minute: number;
  /** Index into `creators`. Null when the passer is not a mapped player. */
  c: number | null;
  /** Index into `matches`. */
  m: number;
  /** Null for the ~0.6% of key passes with no shot found after them. */
  outcome: "goal" | "on" | "off" | null;
  /** Understat's situation: OpenPlay, FromCorner, SetPiece, DirectFreekick,
   *  Penalty. Null for the ~2% that do not bridge to an Understat shot. */
  situation: string | null;
  xg: number | null;
}

export interface ChanceMatch {
  opponent: string;
  is_home: boolean;
  match_slug: string;
}

export interface ChanceCreation {
  matches: ChanceMatch[];
  creators: string[];
  chances: Chance[];
}

/**
 * One club on the league pressing board.
 *
 * Two different questions, which is the point: `press_height` is WHERE a side
 * defends, `ppda` is how hard they go once there. Across LaLiga this season
 * the two rankings correlate at only 0.428. See migration 0141.
 */
export interface PressingBoardRow {
  lens_team_id: string;
  name: string;
  normalized_name: string;
  badge_url: string | null;
  colour_primary: string | null;
  is_focus: boolean;
  /** Opponent build-up passes per defensive action. LOWER is more intense. */
  ppda: number;
  ppda_rank: number;
  /** Metres from own goal, on a standard 105 m pitch. Null if unavailable. */
  press_height: number | null;
  height_rank: number | null;
  matches: number;
}

/**
 * One club on the league foul board.
 *
 * Counts only fouls the club COMMITTED. WhoScored writes two rows per foul,
 * one for the offender and one for the player fouled; the offender is the
 * `Unsuccessful` row, established from cards rather than from the naming.
 * See migration 0142.
 */
export interface FoulBoardRow {
  lens_team_id: string;
  name: string;
  normalized_name: string;
  badge_url: string | null;
  colour_primary: string | null;
  is_focus: boolean;
  fouls: number;
  matches: number;
  fouls_per_match: number;
  /** Metres from own goal, on a standard 105 m pitch. */
  foul_height: number;
  /** 1 = commits the most fouls per match. */
  fouls_rank: number;
  /** 1 = fouls highest up the pitch. */
  height_rank: number;
}
