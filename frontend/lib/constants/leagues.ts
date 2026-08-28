/**
 * Per-league crest artwork for the home-page league filter.
 *
 * This file used to hold the entire league registry: display name, short code,
 * accent colour and a hand-maintained `live` boolean. All four of those are
 * columns on public.competitions, which made this the fourth copy of a
 * registry that already existed (after config.settings.COMPETITIONS,
 * public.competitions itself, and the per-scraper LEAGUES dicts). The values
 * happened to agree, but nothing kept them agreeing -- and `live` was the one
 * that could not: it had to be flipped by hand when a league's first scrape
 * landed, so La Liga could sit there with 380 matches still announcing
 * "Sample data".
 *
 * Those four fields now come from getCompetitions() -> lib/queries/
 * competitions.ts, where `live` is `has_data`, derived in SQL from whether the
 * competition-season actually has matches. A league lights up on its own.
 *
 * What stays here is the part the database has no opinion about: which SVG to
 * draw and how tall to draw it.
 *
 * LEAGUE_CRESTS ALSO DEFINES THE FILTER'S MEMBERSHIP.
 *
 * public.competitions holds more competitions than the filter should offer --
 * Champions League is in there, and the World Cup has its own hub entirely.
 * Rather than a second list saying which ones qualify, the rule is: a
 * competition appears in the league filter when we have crest artwork for it.
 * That is checked by the compiler (the Record is exhaustive over LeagueId) and
 * it fails in the right direction -- add a competition to the database and it
 * gets a hub page immediately, but it only joins the filter once someone has
 * drawn it a crest.
 *
 * Bundesliga, Serie A and Ligue 1 are deliberately absent, and their crest SVGs
 * sit unused in public/leagues/ waiting for them. They were offered here while
 * a seeded generator seeded standings, scorers and xG for them, with a
 * "Sample data" caption as the only thing telling invented numbers apart from
 * measured ones. A caption is not a safeguard -- it reads past at a glance and
 * screenshots travel without it -- so the generator is deleted and the leagues
 * are out of the filter entirely.
 *
 * To bring one back: add its slug to LeagueId and its crest here. `live` comes
 * from the database, so nothing else needs touching -- and it will only light
 * up once `has_data` is true, which is the honest check.
 */

/** Slug of a league the home-page filter can offer. Matches competitions.slug. */
export type LeagueId = "premier-league" | "la-liga";

export interface LeagueCrest {
  /**
   * Crest SVG, public/-relative. Ligue 1's crest is pure black line art with
   * no transparent-safe alternative, so it ships in two fills -- `logo` for
   * the light theme, `logoDark` swapped in on dark (mirrors the header's
   * logo/logo-light swap). Every other crest already reads on both themes,
   * so `logoDark` is left unset and the component falls back to `logo`.
   */
  logo: string;
  logoDark?: string;
  /**
   * Rendered crest height in px, at a fixed 26px width. Every crest's own
   * artwork is a different natural aspect ratio (Bundesliga's badge is much
   * flatter than Ligue 1's tall "1"), so a forced square box shrinks the
   * non-square ones down to illegibility -- letterboxing within width:26px
   * and this per-league height (matching the source design) keeps each
   * crest's own proportions and its baked-in wordmark text readable.
   */
  logoHeight: number;
}

export const LEAGUE_CRESTS: Record<LeagueId, LeagueCrest> = {
  "premier-league": { logo: "/leagues/Premier_League.svg", logoHeight: 26 },
  "la-liga":        { logo: "/leagues/La_liga.svg",        logoHeight: 24 },
};

export const DEFAULT_LEAGUE: LeagueId = "premier-league";

/**
 * Narrow an arbitrary competition slug to one the filter can show.
 *
 * Used to seed the filter from the route's own competition, and to drop the
 * competitions with no crest (Champions League, World Cup) out of the list the
 * provider builds.
 */
export function isLeagueId(slug: string): slug is LeagueId {
  return slug in LEAGUE_CRESTS;
}
