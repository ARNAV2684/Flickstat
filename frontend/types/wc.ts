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
