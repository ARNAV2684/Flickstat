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
export const WC_HOSTS = ["Canada", "Mexico", "USA"] as const;

/** Area palette — FIFA blue + gold spark over deeper black. */
export const WC_THEME = {
  /** Deeper than base Flickstat bg (#1A1819) so the WC area feels distinct. */
  bgDeep: "#0A0E1A",
  blue: "#0B5FFF",
  blueDeep: "#06122E",
  gold: "#F5C518",
  /** Neutral accent for nations with no colour in the DB (~16 of 48). */
  neutralAccent: "#5B6478",
} as const;

/** Format helper: 'A' -> '/world-cup/group/a'. */
export function wcGroupHref(groupLabel: string): string {
  return `/world-cup/group/${groupLabel.toLowerCase()}`;
}
