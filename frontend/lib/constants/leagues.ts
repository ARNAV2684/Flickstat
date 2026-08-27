/**
 * The top-5 European leagues FlickStat is expanding to cover.
 *
 * Premier League and La Liga have live data today; the other three are still
 * being ingested (see app/leagues/page.tsx roadmap). The `accent` is that
 * league's identity colour — used for the active state of the home-page
 * league filter and, later, per-league accent glows on the hub. Keep this the
 * single source of truth so the filter, cards and any future per-league theming
 * all read the same palette (mirrors how lib/constants/wc.ts holds WC_THEME).
 *
 * `live` doubles as routing intent for the in-page league filter
 * (`lib/home/league-scope.tsx`): picking a live league navigates to its real
 * `/leagues/<id>` route (id doubles as the URL slug), picking a non-live one
 * swaps in placeholder data client-side without navigating. Flip a league to
 * `live: true` here once `public.competitions.has_data` is true for it AND
 * its placeholder entries are removed from lib/home/dummy-leagues.ts /
 * dummy-performers.ts — otherwise the filter will try to route to a page
 * whose data doesn't back up "Sample data" no longer being shown.
 */

export type LeagueId =
  | "premier-league"
  | "la-liga"
  | "bundesliga"
  | "serie-a"
  | "ligue-1";

export interface LeagueMeta {
  id: LeagueId;
  /** Display name shown on the filter pill. */
  name: string;
  /**
   * 2–3 char code for the compact filter variant. The half-width sections
   * (Table / Form / Golden Boot / xG) can't fit five full league names on
   * their header line, so they render these instead.
   */
  short: string;
  /** Identity colour (hex) — active pill fill/text + future accent glow. */
  accent: string;
  /** True once the league has real data behind it (PL only, for now). */
  live: boolean;
  /**
   * Crest SVG, public/-relative. Ligue 1's crest is pure black line art with
   * no transparent-safe alternative, so it ships in two fills — `logo` for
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
   * non-square ones down to illegibility — letterboxing within width:26px
   * and this per-league height (matching the source design) keeps each
   * crest's own proportions and its baked-in wordmark text readable.
   */
  logoHeight: number;
}

export const LEAGUES: LeagueMeta[] = [
  { id: "premier-league", name: "Premier League", short: "PL",  accent: "#FF4F38", live: true,  logo: "/leagues/Premier_League.svg", logoHeight: 26 },
  { id: "la-liga",        name: "La Liga",        short: "LAL", accent: "#E23A45", live: true,  logo: "/leagues/La_liga.svg", logoHeight: 24 },
  { id: "bundesliga",     name: "Bundesliga",     short: "BUN", accent: "#D20515", live: false, logo: "/leagues/Bundesliga.svg", logoHeight: 20 },
  { id: "serie-a",        name: "Serie A",        short: "SA",  accent: "#3B9BD6", live: false, logo: "/leagues/SerieA.svg", logoHeight: 24 },
  { id: "ligue-1",        name: "Ligue 1",        short: "L1",  accent: "#DA0812", live: false, logo: "/leagues/Ligue_1.svg", logoDark: "/leagues/Ligue_1_white.svg", logoHeight: 24 },
];

export const DEFAULT_LEAGUE: LeagueId = "premier-league";

export function leagueMeta(id: LeagueId): LeagueMeta {
  return LEAGUES.find((l) => l.id === id) ?? LEAGUES[0];
}
