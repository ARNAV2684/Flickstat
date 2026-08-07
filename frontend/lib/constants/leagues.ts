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
  /** Identity colour (hex) — active pill fill/text + future accent glow. */
  accent: string;
  /** True once the league has real data behind it (PL only, for now). */
  live: boolean;
}

export const LEAGUES: LeagueMeta[] = [
  { id: "premier-league", name: "Premier League", accent: "#FF4F38", live: true },
  { id: "la-liga", name: "La Liga", accent: "#E23A45", live: false },
  { id: "bundesliga", name: "Bundesliga", accent: "#D20515", live: false },
  { id: "serie-a", name: "Serie A", accent: "#3B9BD6", live: false },
  { id: "ligue-1", name: "Ligue 1", accent: "#DA0812", live: false },
];

export const DEFAULT_LEAGUE: LeagueId = "premier-league";

export function leagueMeta(id: LeagueId): LeagueMeta {
  return LEAGUES.find((l) => l.id === id) ?? LEAGUES[0];
}
