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
 * `season_stats_ws` object (PascalCase keys). Apps = started + sub.
 */
export interface WcSeasonForm {
  competition: string;
  appsStarted: number;
  appsSub: number;
  goals: number;
  assists: number;
  rating: number | null;
  keyPasses: number;
  totalTackles: number;
  interceptions: number;
  dribbles: number;
  aerialWon: number;
  yellow: number;
  red: number;
  shots: number;
  /** AccuratePasses / TotalPasses, 0–100, null when no passes recorded. */
  passAccuracyPct: number | null;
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
  seasonForm: WcSeasonForm[];
  /** Legend-only; empty otherwise. */
  journey: WcPlayerJourney[];
  /** Legend-only; empty otherwise. */
  honours: WcPlayerHonour[];
  /** EPL profile slug when this player is a dual (cross-link); else null. */
  eplSlug: string | null;
}
