import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import type { PlayerProfile, PlayerEventStats, HeatmapCell, TouchEvent, HeatmapFilter, PassEvent, DefensiveAction, GoalkeeperEvent, RadarData, PlayerLongBallStats, GoalkeeperMatchStats, PlayerAppearanceStats } from "@/types/player";
import type { Shot } from "@/types/feed";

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
 * Get all shots for a player (for the full shot map)
 */
async function _getPlayerShotsCached(playerIdUs: string): Promise<Shot[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  const { data, error } = await supabase
    .rpc("get_player_shots", { p_player_id_us: playerIdUs })
    .range(0, 9999);

  if (error) throw new Error(`getPlayerShots RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerShots(playerIdUs: string): Promise<Shot[]> {
  return safeFallback(
    () => _getPlayerShotsCached(playerIdUs),
    [],
    "getPlayerShots",
  );
}

/**
 * Get aggregated event-based stats for a player (passes, tackles, aerials, GK events, etc.)
 */
async function _getPlayerEventStatsCached(
  lensPlayerId: string,
): Promise<PlayerEventStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_event_stats", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) throw new Error(`getPlayerEventStats RPC failed: ${error.message}`);
  return data?.[0] ?? null;
}

export async function getPlayerEventStats(
  lensPlayerId: string,
): Promise<PlayerEventStats | null> {
  return safeFallback(
    () => _getPlayerEventStatsCached(lensPlayerId),
    null,
    "getPlayerEventStats",
  );
}

/**
 * Get heatmap grid data (5x5 cells, WhoScored events aggregated)
 */
async function _getPlayerHeatmapCached(lensPlayerId: string): Promise<HeatmapCell[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_heatmap", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) throw new Error(`getPlayerHeatmap RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerHeatmap(lensPlayerId: string): Promise<HeatmapCell[]> {
  return safeFallback(
    () => _getPlayerHeatmapCached(lensPlayerId),
    [],
    "getPlayerHeatmap",
  );
}

/**
 * Get individual touch events for heatmap interaction (up to 2500)
 */
async function _getPlayerTouchEventsCached(
  lensPlayerId: string,
): Promise<TouchEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  // Top midfielders exceed 3000 touch events per season.
  const { data, error } = await supabase
    .rpc("get_player_touch_events", { p_lens_player_id: lensPlayerId })
    .range(0, 9999);

  if (error) throw new Error(`getPlayerTouchEvents RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerTouchEvents(
  lensPlayerId: string,
): Promise<TouchEvent[]> {
  return safeFallback(
    () => _getPlayerTouchEventsCached(lensPlayerId),
    [],
    "getPlayerTouchEvents",
  );
}

/**
 * Get all passes for a player (for pass map arrows)
 */
async function _getPlayerPassesCached(lensPlayerId: string): Promise<PassEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  // Top midfielders exceed 2000 passes per season (Bruno: 1843 season-to-date).
  const { data, error } = await supabase
    .rpc("get_player_passes", { p_lens_player_id: lensPlayerId })
    .range(0, 9999);

  if (error) throw new Error(`getPlayerPasses RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerPasses(lensPlayerId: string): Promise<PassEvent[]> {
  return safeFallback(
    () => _getPlayerPassesCached(lensPlayerId),
    [],
    "getPlayerPasses",
  );
}

/**
 * Get defensive actions for a player (tackles, interceptions, recoveries, aerials, clearances)
 */
async function _getPlayerDefensiveActionsCached(
  lensPlayerId: string,
): Promise<DefensiveAction[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  // Defensive-by-default for consistency across player-scoped queries.
  const { data, error } = await supabase
    .rpc("get_player_defensive_actions", { p_lens_player_id: lensPlayerId })
    .range(0, 9999);

  if (error) throw new Error(`getPlayerDefensiveActions RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerDefensiveActions(
  lensPlayerId: string,
): Promise<DefensiveAction[]> {
  return safeFallback(
    () => _getPlayerDefensiveActionsCached(lensPlayerId),
    [],
    "getPlayerDefensiveActions",
  );
}

/**
 * Get goalkeeper-specific events (saves, claims, sweepers, punches, pickups, smothers)
 */
async function _getGoalkeeperEventsCached(
  lensPlayerId: string,
): Promise<GoalkeeperEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_goalkeeper_events", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) throw new Error(`getGoalkeeperEvents RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getGoalkeeperEvents(
  lensPlayerId: string,
): Promise<GoalkeeperEvent[]> {
  return safeFallback(
    () => _getGoalkeeperEventsCached(lensPlayerId),
    [],
    "getGoalkeeperEvents",
  );
}

/**
 * Get radar chart percentile data for a player (compared against position peers)
 */
async function _getPlayerRadarCached(lensPlayerId: string): Promise<RadarData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_radar", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) throw new Error(`getPlayerRadar RPC failed: ${error.message}`);
  return data ?? null;
}

export async function getPlayerRadar(lensPlayerId: string): Promise<RadarData | null> {
  return safeFallback(
    () => _getPlayerRadarCached(lensPlayerId),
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
): Promise<HeatmapCell[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_heatmap_filtered", {
    p_lens_player_id: lensPlayerId,
    p_filter: filter,
  });

  if (error) throw new Error(`getPlayerHeatmapFiltered RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getPlayerHeatmapFiltered(
  lensPlayerId: string,
  filter: HeatmapFilter = "all",
): Promise<HeatmapCell[]> {
  return safeFallback(
    () => _getPlayerHeatmapFilteredCached(lensPlayerId, filter),
    [],
    "getPlayerHeatmapFiltered",
  );
}

/**
 * Long-ball pass aggregates (count + completions) for a player.
 * Used by compare-flow MID/DEF/GK stat groups.
 */
async function _getPlayerLongBallStatsCached(
  lensPlayerId: string,
): Promise<PlayerLongBallStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_long_ball_stats", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) throw new Error(`getPlayerLongBallStats RPC failed: ${error.message}`);
  // RPC returns a single-row table; supabase-js gives us an array.
  return data?.[0] ?? null;
}

export async function getPlayerLongBallStats(
  lensPlayerId: string,
): Promise<PlayerLongBallStats | null> {
  return safeFallback(
    () => _getPlayerLongBallStatsCached(lensPlayerId),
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
  lensPlayerId: string,
): Promise<GoalkeeperMatchStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_goalkeeper_match_stats", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) throw new Error(`getGoalkeeperMatchStats RPC failed: ${error.message}`);
  return data?.[0] ?? null;
}

export async function getGoalkeeperMatchStats(
  lensPlayerId: string,
): Promise<GoalkeeperMatchStats | null> {
  return safeFallback(
    () => _getGoalkeeperMatchStatsCached(lensPlayerId),
    null,
    "getGoalkeeperMatchStats",
  );
}

/**
 * Per-player appearance + clean-sheet aggregates. Surfaced for defenders
 * and goalkeepers in the Advanced Stats card.
 */
async function _getPlayerAppearanceStatsCached(
  lensPlayerId: string,
): Promise<PlayerAppearanceStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_appearance_stats", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) throw new Error(`getPlayerAppearanceStats RPC failed: ${error.message}`);
  return data?.[0] ?? null;
}

export async function getPlayerAppearanceStats(
  lensPlayerId: string,
): Promise<PlayerAppearanceStats | null> {
  return safeFallback(
    () => _getPlayerAppearanceStatsCached(lensPlayerId),
    null,
    "getPlayerAppearanceStats",
  );
}

/** Minimal team info needed for opponent badge matching */
export interface TeamBadgeInfo {
  name: string;
  normalized_name: string;
  badge_url: string | null;
}

/**
 * Get all teams for opponent badges (uses standings RPC to bypass table RLS)
 */
async function _getTeamsForBadgesCached(): Promise<TeamBadgeInfo[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_league_standings");

  if (error) throw new Error(`getTeamsForBadges RPC failed: ${error.message}`);

  return (data ?? []).map((row: { team_name: string; normalized_name: string; badge_url: string | null }) => ({
    name: row.team_name,
    normalized_name: row.normalized_name,
    badge_url: row.badge_url,
  }));
}

export async function getTeamsForBadges(): Promise<TeamBadgeInfo[]> {
  return safeFallback(_getTeamsForBadgesCached, [], "getTeamsForBadges");
}
