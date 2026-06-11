/**
 * World Cup 2026 — frontend constants.
 *
 * Single source of truth for the tournament's static facts and the
 * WC area's visual "spark" (FIFA blue + gold on a deeper black than
 * the base Flickstat theme). Nation colours come from the DB per team
 * (wc_teams.colour_primary/secondary); these are the area-level accents
 * used by the hero, bracket teaser, and section chrome.
 */

/** First kickoff — used by the homepage countdown. Mexico open in Group A. */
export const WC_KICKOFF_UTC = "2026-06-11T00:00:00Z";

/** The final — MetLife Stadium, East Rutherford NJ. */
export const WC_FINAL_UTC = "2026-07-19T00:00:00Z";

export const WC_EDITION = "2026";
export const WC_TITLE = "FIFA World Cup 2026";

/**
 * The three host nations, with their DB primary colours (wc_teams). USA's
 * primary is a dark navy that's near-invisible on the dark bg, so consumers
 * should pass these through lightenIfVisible() before using them as text.
 */
export const WC_HOST_NATIONS = [
  { name: "Canada", colour: "#C5281C" },
  { name: "USA", colour: "#1F2742" },
  { name: "Mexico", colour: "#00933B" },
] as const;

export const WC_HOSTS = WC_HOST_NATIONS.map((h) => h.name);

/**
 * Area palette — the WC "spark". The area keeps the base Flickstat
 * background (no separate canvas); these are the FIFA blue + gold accents
 * used by the hero glow, countdown, and bracket highlight.
 */
export const WC_THEME = {
  blue: "#0B5FFF",
  gold: "#F5C518",
  /** Neutral accent for nations with no colour in the DB (~16 of 48). */
  neutralAccent: "#5B6478",
} as const;

/** Format helper: 'A' -> '/worldcup/group/a'. */
export function wcGroupHref(groupLabel: string): string {
  return `/worldcup/group/${groupLabel.toLowerCase()}`;
}

/**
 * Team page href from a team's normalized_name (spaces -> hyphens), matching
 * the EPL slug convention. NOTE: /worldcup/team/[slug] detail pages are
 * Vedant's scope and don't exist yet — these links 404 until built (the
 * /worldcup/teams directory index does exist).
 */
export function wcTeamHref(normalizedName: string): string {
  return `/worldcup/team/${normalizedName.replace(/ /g, "-")}`;
}

/**
 * Match page href. Uses match_no (the canonical FIFA 1–104 number) as the
 * stable key — works for knockouts where teams are still TBD. The match
 * page itself is a placeholder until post-kickoff data lands.
 */
export function wcMatchHref(matchNo: number): string {
  return `/worldcup/match/${matchNo}`;
}

/**
 * Player page href from a collision-safe slug (from `wc_player_slug_map()` /
 * `getWcPlayerSlugMap()`). Resolves to /worldcup/player/[slug] (Vedant's pages).
 */
export function wcPlayerHref(slug: string): string {
  return `/worldcup/player/${slug}`;
}
