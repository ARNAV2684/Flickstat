/**
 * The top-5 European leagues FlickStat is expanding to cover.
 *
 * Premier League is the only league with live data today; the other four are
 * being ingested (see app/leagues/page.tsx roadmap). The `accent` is that
 * league's identity colour — used for the active state of the home-page
 * league filter and, later, per-league accent glows on the hub. Keep this the
 * single source of truth so the filter, cards and any future per-league theming
 * all read the same palette (mirrors how lib/constants/wc.ts holds WC_THEME).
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
}

export const LEAGUES: LeagueMeta[] = [
  { id: "premier-league", name: "Premier League", short: "PL",  accent: "#FF4F38", live: true,  logo: "/leagues/Premier_League.svg" },
  { id: "la-liga",        name: "La Liga",        short: "LAL", accent: "#E23A45", live: false, logo: "/leagues/La_liga.svg" },
  { id: "bundesliga",     name: "Bundesliga",     short: "BUN", accent: "#D20515", live: false, logo: "/leagues/Bundesliga.svg" },
  { id: "serie-a",        name: "Serie A",        short: "SA",  accent: "#3B9BD6", live: false, logo: "/leagues/SerieA.svg" },
  { id: "ligue-1",        name: "Ligue 1",        short: "L1",  accent: "#DA0812", live: false, logo: "/leagues/Ligue_1.svg", logoDark: "/leagues/Ligue_1_white.svg" },
];

export const DEFAULT_LEAGUE: LeagueId = "premier-league";

export function leagueMeta(id: LeagueId): LeagueMeta {
  return LEAGUES.find((l) => l.id === id) ?? LEAGUES[0];
}
