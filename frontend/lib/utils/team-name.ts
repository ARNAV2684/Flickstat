/**
 * displayTeamName — fan-friendly rendering of team names.
 *
 * Two normalisations:
 *
 *  1. Strip trailing " FC" / " AFC" suffix.
 *     Source data carries official names like "Chelsea FC", "Sunderland AFC",
 *     but no fan calls their club that. Trailing-only — leading "AFC " (as in
 *     "AFC Bournemouth") is part of the brand identity and is left intact.
 *
 *  2. Expand short forms used inconsistently across data sources.
 *     Standings RPC returns "Leeds United" but match data carries "Leeds";
 *     this mapping closes that gap so fans don't see their club shortened.
 *
 * Display only — never apply to slugs, IDs, or anything used for routing
 * or matching against the database.
 */
const SHORT_FORM_EXPANSIONS: Record<string, string> = {
  Leeds: "Leeds United",
};

export function displayTeamName(name: string): string {
  if (SHORT_FORM_EXPANSIONS[name]) return SHORT_FORM_EXPANSIONS[name];
  return name.replace(/\s+A?FC$/, "");
}
