import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import type { PlayerProfile, PlayerSeasonStats, PlayerEventStats, HeatmapCell, TouchEvent, HeatmapFilter, PassEvent, DefensiveAction, GoalkeeperEvent, ShotFaced, RadarData, PlayerLongBallStats, GoalkeeperMatchStats, PlayerAppearanceStats } from "@/types/player";
import type { Shot } from "@/types/feed";

/**
 * Which competition-season a player page is showing.
 *
 * Every query below takes one. The page resolves it once -- from the ?season=
 * search param, falling back to the player's most recent season -- and passes
 * the same object to all of them, so no two panels can end up on different
 * seasons.
 *
 * It is also part of each `"use cache"` key, which is what makes switching
 * seasons a real fetch rather than a cached repaint.
 */
export interface PlayerScope {
  competitionCode: string;
  seasonStartYear: number;
}

export interface PlayerSeason {
  competition_code: string;
  competition_name: string;
  season_start_year: number;
  season_label: string;
  matches: number;
  events: number;
  has_events: boolean;
  /**
   * Canonical club the player was at for this competition-season, or null
   * when the provider's team string has no mapping. Null means "we don't
   * know", never "same as now" — see migration 0116 for why an unresolved
   * name is withheld rather than passed through.
   */
  team_name: string | null;
}

/**
 * Every (competition, season) this player actually has data for, newest first.
 *
 * Drives the profile's season switcher. It deliberately reports only seasons
 * with data behind them, so the control can never offer a season that renders
 * an empty page.
 */
async function _getPlayerSeasonsCached(
  lensPlayerId: string,
): Promise<PlayerSeason[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_seasons", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) throw new Error(`getPlayerSeasons RPC failed: ${error.message}`);
  return (data ?? []) as PlayerSeason[];
}

export async function getPlayerSeasons(
  lensPlayerId: string,
): Promise<PlayerSeason[]> {
  return safeFallback(
    () => _getPlayerSeasonsCached(lensPlayerId),
    [],
    "getPlayerSeasons",
  );
}

/**
 * Get all player slugs for static generation (generateStaticParams).
 * Returns normalized_name which is used as the URL slug.
 *
 * Not cached: called only at build time by generateStaticParams.
 */
export async function getAllPlayerSlugs(): Promise<string[]> {
  const { data, error } = await supabase.rpc("get_all_player_slugs");

  if (error) {
    console.error("getAllPlayerSlugs error:", error);
    return [];
  }

  return (data ?? []).map((row: { slug: string }) => row.slug);
}

/**
 * Get full player profile by URL slug (e.g. "erling-haaland")
 */
async function _getPlayerBySlugCached(slug: string): Promise<PlayerProfile | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player", `player-${slug}`);

  const { data, error } = await supabase.rpc("get_player_by_slug", {
    player_slug: slug,
  });

  if (error) throw new Error(`getPlayerBySlug RPC failed: ${error.message}`);
  return data?.[0] ?? null;
}

export async function getPlayerBySlug(slug: string): Promise<PlayerProfile | null> {
  return safeFallback(
    () => _getPlayerBySlugCached(slug),
    null,
    "getPlayerBySlug",
  );
}

/**
 * The season-varying half of the profile, for the selected competition-season.
 *
 * getPlayerBySlug() above cannot take a scope: the page needs the player
 * before it can look up which seasons he has, so the identity fetch has to
 * come first. It reads the v_display_* views, which expose only the current
 * season — so goals, assists, xA and rating stayed on 2026/27 no matter
 * which tab was selected, while every scoped panel around them moved. The
 * page merges this over the profile once scope is resolved.
 */
async function _getPlayerSeasonStatsCached(
  lensPlayerId: string,
  scope: PlayerScope,
): Promise<PlayerSeasonStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_season_stats", {
    p_lens_player_id: lensPlayerId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getPlayerSeasonStats RPC failed: ${error.message}`);
  return data?.[0] ?? null;
}

export async function getPlayerSeasonStats(
  lensPlayerId: string,
  scope: PlayerScope,
): Promise<PlayerSeasonStats | null> {
  return safeFallback(
    () => _getPlayerSeasonStatsCached(lensPlayerId, scope),
    null,
    "getPlayerSeasonStats",
  );
}

/**
 * Get all shots for a player (for the full shot map).
 *
 * Keyed on the canonical id, so it includes shots BSD supplied for matches
 * Understat never delivered, and works for a player Understat has never
 * listed. Own goals are left out by the function: they are not shots at the
 * goal he attacks.
 */
async function _getPlayerShotsCached(lensPlayerId: string, scope: PlayerScope): Promise<Shot[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  const { data, error } = await supabase
    .rpc("get_player_shots", { p_lens_player_id: lensPlayerId, p_competition_code: scope.competitionCode, p_season_start_year: scope.seasonStartYear })
    .range(0, 9999);

  if (error) throw new Error(`getPlayerShots RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerShots(lensPlayerId: string, scope: PlayerScope): Promise<Shot[]> {
  return safeFallback(
    () => _getPlayerShotsCached(lensPlayerId, scope),
    [],
    "getPlayerShots",
  );
}

/**
 * Get aggregated event-based stats for a player (passes, tackles, aerials, GK events, etc.)
 */
async function _getPlayerEventStatsCached(
  lensPlayerId: string, scope: PlayerScope
): Promise<PlayerEventStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_event_stats", {
    p_lens_player_id: lensPlayerId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getPlayerEventStats RPC failed: ${error.message}`);
  return data?.[0] ?? null;
}

export async function getPlayerEventStats(
  lensPlayerId: string, scope: PlayerScope
): Promise<PlayerEventStats | null> {
  return safeFallback(
    () => _getPlayerEventStatsCached(lensPlayerId, scope),
    null,
    "getPlayerEventStats",
  );
}

/**
 * Get heatmap grid data (5x5 cells, WhoScored events aggregated)
 */
async function _getPlayerHeatmapCached(lensPlayerId: string, scope: PlayerScope): Promise<HeatmapCell[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_heatmap", {
    p_lens_player_id: lensPlayerId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getPlayerHeatmap RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerHeatmap(lensPlayerId: string, scope: PlayerScope): Promise<HeatmapCell[]> {
  return safeFallback(
    () => _getPlayerHeatmapCached(lensPlayerId, scope),
    [],
    "getPlayerHeatmap",
  );
}

/**
 * Get individual touch events for heatmap interaction (up to 2500)
 */
async function _getPlayerTouchEventsCached(
  lensPlayerId: string, scope: PlayerScope
): Promise<TouchEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  // Top midfielders exceed 3000 touch events per season.
  const { data, error } = await supabase
    .rpc("get_player_touch_events", { p_lens_player_id: lensPlayerId, p_competition_code: scope.competitionCode, p_season_start_year: scope.seasonStartYear })
    .range(0, 9999);

  if (error) throw new Error(`getPlayerTouchEvents RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerTouchEvents(
  lensPlayerId: string, scope: PlayerScope
): Promise<TouchEvent[]> {
  return safeFallback(
    () => _getPlayerTouchEventsCached(lensPlayerId, scope),
    [],
    "getPlayerTouchEvents",
  );
}

/**
 * Get all passes for a player (for pass map arrows)
 */
async function _getPlayerPassesCached(lensPlayerId: string, scope: PlayerScope): Promise<PassEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  // Top midfielders exceed 2000 passes per season (Bruno: 1843 season-to-date).
  const { data, error } = await supabase
    .rpc("get_player_passes", { p_lens_player_id: lensPlayerId, p_competition_code: scope.competitionCode, p_season_start_year: scope.seasonStartYear })
    .range(0, 9999);

  if (error) throw new Error(`getPlayerPasses RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerPasses(lensPlayerId: string, scope: PlayerScope): Promise<PassEvent[]> {
  return safeFallback(
    () => _getPlayerPassesCached(lensPlayerId, scope),
    [],
    "getPlayerPasses",
  );
}

/**
 * Get defensive actions for a player (tackles, interceptions, recoveries, aerials, clearances)
 */
async function _getPlayerDefensiveActionsCached(
  lensPlayerId: string, scope: PlayerScope
): Promise<DefensiveAction[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  // Defensive-by-default for consistency across player-scoped queries.
  const { data, error } = await supabase
    .rpc("get_player_defensive_actions", { p_lens_player_id: lensPlayerId, p_competition_code: scope.competitionCode, p_season_start_year: scope.seasonStartYear })
    .range(0, 9999);

  if (error) throw new Error(`getPlayerDefensiveActions RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerDefensiveActions(
  lensPlayerId: string, scope: PlayerScope
): Promise<DefensiveAction[]> {
  return safeFallback(
    () => _getPlayerDefensiveActionsCached(lensPlayerId, scope),
    [],
    "getPlayerDefensiveActions",
  );
}

/**
 * Get goalkeeper-specific events (saves, claims, sweepers, punches, pickups, smothers)
 */
async function _getGoalkeeperEventsCached(
  lensPlayerId: string, scope: PlayerScope
): Promise<GoalkeeperEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() like every sibling event read: PostgREST otherwise caps the
  // result at 1,000 rows and truncates silently.
  const { data, error } = await supabase
    .rpc("get_goalkeeper_events", {
      p_lens_player_id: lensPlayerId,
      p_competition_code: scope.competitionCode,
      p_season_start_year: scope.seasonStartYear,
    })
    .range(0, 9999);

  if (error) throw new Error(`getGoalkeeperEvents RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getGoalkeeperEvents(
  lensPlayerId: string, scope: PlayerScope
): Promise<GoalkeeperEvent[]> {
  return safeFallback(
    () => _getGoalkeeperEventsCached(lensPlayerId, scope),
    [],
    "getGoalkeeperEvents",
  );
}

/** Row shape of get_goalkeeper_shots_faced (migration 0162). */
interface ShotFacedRow {
  shot_id: string;
  minute: number;
  x: number;
  y: number;
  xg: number | string;
  xgot: number | string | null;
  result: string;
  situation: string | null;
  shot_type: string | null;
  shooter_name: string | null;
  shooter_slug: string | null;
  home_team: string | null;
  away_team: string | null;
  match_date: string | null;
}

/**
 * Every on-target shot a goalkeeper faced (saves + goals conceded), with the
 * shooter — feeds the save map. See migration 0162 for the definition.
 */
async function _getGoalkeeperShotsFacedCached(
  lensPlayerId: string, scope: PlayerScope
): Promise<ShotFaced[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_goalkeeper_shots_faced", {
    p_lens_player_id: lensPlayerId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getGoalkeeperShotsFaced RPC failed: ${error.message}`);
  return ((data ?? []) as ShotFacedRow[]).map((r) => ({
    shot_id: String(r.shot_id),
    x: Number(r.x),
    y: Number(r.y),
    xg: Number(r.xg) || 0,
    xgot: r.xgot == null ? null : Number(r.xgot),
    result: r.result === "Goal" ? "Goal" : "SavedShot",
    situation: r.situation ?? "",
    shot_type: r.shot_type ?? "",
    minute: Number(r.minute) || 0,
    shooter_name: r.shooter_name,
    shooter_href: r.shooter_slug ? `/player/${r.shooter_slug}` : null,
    home_team: r.home_team ?? "",
    away_team: r.away_team ?? "",
    match_date: r.match_date ? String(r.match_date).slice(0, 10) : "",
  }));
}

export async function getGoalkeeperShotsFaced(
  lensPlayerId: string, scope: PlayerScope
): Promise<ShotFaced[]> {
  return safeFallback(
    () => _getGoalkeeperShotsFacedCached(lensPlayerId, scope),
    [],
    "getGoalkeeperShotsFaced",
  );
}

/**
 * Get radar chart percentile data for a player (compared against position peers)
 */
async function _getPlayerRadarCached(lensPlayerId: string, scope: PlayerScope): Promise<RadarData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_radar", {
    p_lens_player_id: lensPlayerId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getPlayerRadar RPC failed: ${error.message}`);
  return data ?? null;
}

export async function getPlayerRadar(lensPlayerId: string, scope: PlayerScope): Promise<RadarData | null> {
  return safeFallback(
    () => _getPlayerRadarCached(lensPlayerId, scope),
    null,
    "getPlayerRadar",
  );
}

/**
 * Get filtered heatmap grid (server-side filter by event category)
 */
async function _getPlayerHeatmapFilteredCached(
  lensPlayerId: string,
  filter: HeatmapFilter = "all",
  scope: PlayerScope
): Promise<HeatmapCell[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_heatmap_filtered", {
    p_lens_player_id: lensPlayerId,
    p_filter: filter,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getPlayerHeatmapFiltered RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerHeatmapFiltered(
  lensPlayerId: string,
  filter: HeatmapFilter = "all",
  scope: PlayerScope
): Promise<HeatmapCell[]> {
  return safeFallback(
    () => _getPlayerHeatmapFilteredCached(lensPlayerId, filter, scope),
    [],
    "getPlayerHeatmapFiltered",
  );
}

/**
 * Long-ball pass aggregates (count + completions) for a player.
 * Used by compare-flow MID/DEF/GK stat groups.
 */
async function _getPlayerLongBallStatsCached(
  lensPlayerId: string, scope: PlayerScope
): Promise<PlayerLongBallStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_long_ball_stats", {
    p_lens_player_id: lensPlayerId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getPlayerLongBallStats RPC failed: ${error.message}`);
  // RPC returns a single-row table; supabase-js gives us an array.
  return data?.[0] ?? null;
}

export async function getPlayerLongBallStats(
  lensPlayerId: string, scope: PlayerScope
): Promise<PlayerLongBallStats | null> {
  return safeFallback(
    () => _getPlayerLongBallStatsCached(lensPlayerId, scope),
    null,
    "getPlayerLongBallStats",
  );
}

/**
 * Match-level GK aggregates: matches played, goals conceded, clean
 * sheets, penalties faced, penalties saved. Used by the GK row in
 * the compare-flow stat groups. Only meaningful for goalkeepers — for
 * outfield players it returns "team-level" defensive stats which
 * aren't appropriate to surface as personal performance.
 */
async function _getGoalkeeperMatchStatsCached(
  lensPlayerId: string, scope: PlayerScope
): Promise<GoalkeeperMatchStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_goalkeeper_match_stats", {
    p_lens_player_id: lensPlayerId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getGoalkeeperMatchStats RPC failed: ${error.message}`);
  return data?.[0] ?? null;
}

export async function getGoalkeeperMatchStats(
  lensPlayerId: string, scope: PlayerScope
): Promise<GoalkeeperMatchStats | null> {
  return safeFallback(
    () => _getGoalkeeperMatchStatsCached(lensPlayerId, scope),
    null,
    "getGoalkeeperMatchStats",
  );
}

/**
 * Per-player appearance + clean-sheet aggregates. Surfaced for defenders
 * and goalkeepers in the Advanced Stats card.
 */
async function _getPlayerAppearanceStatsCached(
  lensPlayerId: string, scope: PlayerScope
): Promise<PlayerAppearanceStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_appearance_stats", {
    p_lens_player_id: lensPlayerId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getPlayerAppearanceStats RPC failed: ${error.message}`);
  return data?.[0] ?? null;
}

export async function getPlayerAppearanceStats(
  lensPlayerId: string, scope: PlayerScope
): Promise<PlayerAppearanceStats | null> {
  return safeFallback(
    () => _getPlayerAppearanceStatsCached(lensPlayerId, scope),
    null,
    "getPlayerAppearanceStats",
  );
}

/** Minimal team info needed for opponent badge matching */
export interface TeamBadgeInfo {
  name: string;
  normalized_name: string;
  badge_url: string | null;
  aliases: string[];
}

/**
 * Get all teams for opponent badges (uses standings RPC to bypass table RLS)
 */
async function _getTeamsForBadgesCached(): Promise<TeamBadgeInfo[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // Every club in every league, with the names each provider uses for it.
  // This used to read get_league_standings(), which defaults to EPL, so La
  // Liga pages resolved opponents against Premier League clubs only and every
  // match chip fell back to a letter.
  const { data, error } = await supabase.rpc("get_team_badges");

  if (error) throw new Error(`getTeamsForBadges RPC failed: ${error.message}`);

  return (data ?? []).map((row: TeamBadgeInfo) => ({
    name: row.name,
    normalized_name: row.normalized_name,
    badge_url: row.badge_url,
    aliases: row.aliases ?? [],
  }));
}

export async function getTeamsForBadges(): Promise<TeamBadgeInfo[]> {
  return safeFallback(_getTeamsForBadgesCached, [], "getTeamsForBadges");
}

/**
 * Pick the (competition, season) a player page should render.
 *
 * `param` is the raw ?season= value, so it is untrusted: a hand-edited URL, a
 * stale bookmark from before a player's data was rescoped, or a season the
 * player never played in. Anything that does not match a season we actually
 * hold falls back to the newest one rather than rendering an empty page, which
 * is why this returns a scope rather than null.
 *
 * Matching is on the YEAR alone even though the scope is a (competition,
 * season) pair. "?season=2025" reads better than "?season=EPL-2025" and the
 * ambiguous case -- one player, two competitions, same season -- resolves to
 * whichever he played more of, which is the one worth showing by default.
 */
export function resolvePlayerScope(
  seasons: PlayerSeason[],
  param?: string | null,
): PlayerScope | null {
  if (seasons.length === 0) return null;

  const year = param ? Number.parseInt(param, 10) : NaN;
  const match = Number.isNaN(year)
    ? null
    : seasons.find((s) => s.season_start_year === year);

  // get_player_seasons() already orders newest-first, then by events, so the
  // first row is the default the database would have chosen anyway.
  const chosen = match ?? seasons[0];
  return {
    competitionCode: chosen.competition_code,
    seasonStartYear: chosen.season_start_year,
  };
}

/** Which club a player played for in each of his matches of one
 *  competition-season (migration 0181). Splits a mid-season mover's maps by
 *  club on the player page and in the viz API (lib/viz/player-club.ts). */
export interface PlayerMatchClub {
  home_team: string;
  away_team: string;
  match_date: string;
  club_id: string | null;
  club_name: string | null;
  club_slug: string | null;
  club_colour: string | null;
}

async function _getPlayerMatchClubsCached(lensPlayerId: string, scope: PlayerScope): Promise<PlayerMatchClub[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_match_clubs", {
    p_lens_player_id: lensPlayerId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });
  if (error) throw new Error(`getPlayerMatchClubs RPC failed: ${error.message}`);
  return (data ?? []) as PlayerMatchClub[];
}

export async function getPlayerMatchClubs(lensPlayerId: string, scope: PlayerScope): Promise<PlayerMatchClub[]> {
  return safeFallback(() => _getPlayerMatchClubsCached(lensPlayerId, scope), [], "getPlayerMatchClubs");
}
