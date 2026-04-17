import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import type { PlayerProfile, PlayerEventStats, HeatmapCell, TouchEvent, HeatmapFilter, PassEvent, DefensiveAction, GoalkeeperEvent, RadarData } from "@/types/player";
import type { Shot } from "@/types/feed";

/**
 * Get all player slugs for static generation (generateStaticParams).
 * Returns normalized_name which is used as the URL slug.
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
export async function getPlayerBySlug(
  slug: string
): Promise<PlayerProfile | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player", `player-${slug}`);

  const { data, error } = await supabase.rpc("get_player_by_slug", {
    player_slug: slug,
  });

  if (error) {
    console.error("getPlayerBySlug error:", error);
    return null;
  }

  return data?.[0] ?? null;
}

/**
 * Get all shots for a player (for the full shot map)
 */
export async function getPlayerShots(playerIdUs: string): Promise<Shot[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  const { data, error } = await supabase
    .rpc("get_player_shots", { p_player_id_us: playerIdUs })
    .range(0, 9999);

  if (error) {
    console.error("getPlayerShots error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get aggregated event-based stats for a player (passes, tackles, aerials, GK events, etc.)
 */
export async function getPlayerEventStats(
  lensPlayerId: string
): Promise<PlayerEventStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_event_stats", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) {
    console.error("getPlayerEventStats error:", error);
    return null;
  }

  return data?.[0] ?? null;
}

/**
 * Get heatmap grid data (5x5 cells, WhoScored events aggregated)
 */
export async function getPlayerHeatmap(
  lensPlayerId: string
): Promise<HeatmapCell[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_heatmap", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) {
    console.error("getPlayerHeatmap error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get individual touch events for heatmap interaction (up to 2500)
 */
export async function getPlayerTouchEvents(
  lensPlayerId: string
): Promise<TouchEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  // Top midfielders exceed 3000 touch events per season.
  const { data, error } = await supabase
    .rpc("get_player_touch_events", { p_lens_player_id: lensPlayerId })
    .range(0, 9999);

  if (error) {
    console.error("getPlayerTouchEvents error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get all passes for a player (for pass map arrows)
 */
export async function getPlayerPasses(
  lensPlayerId: string
): Promise<PassEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  // Top midfielders exceed 2000 passes per season (Bruno: 1843 season-to-date).
  const { data, error } = await supabase
    .rpc("get_player_passes", { p_lens_player_id: lensPlayerId })
    .range(0, 9999);

  if (error) {
    console.error("getPlayerPasses error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get defensive actions for a player (tackles, interceptions, recoveries, aerials, clearances)
 */
export async function getPlayerDefensiveActions(
  lensPlayerId: string
): Promise<DefensiveAction[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  // .range() overrides PostgREST's default 1000-row cap on SETOF return.
  // Defensive-by-default for consistency across player-scoped queries.
  const { data, error } = await supabase
    .rpc("get_player_defensive_actions", { p_lens_player_id: lensPlayerId })
    .range(0, 9999);

  if (error) {
    console.error("getPlayerDefensiveActions error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get goalkeeper-specific events (saves, claims, sweepers, punches, pickups, smothers)
 */
export async function getGoalkeeperEvents(
  lensPlayerId: string
): Promise<GoalkeeperEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_goalkeeper_events", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) {
    console.error("getGoalkeeperEvents error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get radar chart percentile data for a player (compared against position peers)
 */
export async function getPlayerRadar(
  lensPlayerId: string
): Promise<RadarData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_radar", {
    p_lens_player_id: lensPlayerId,
  });

  if (error) {
    console.error("getPlayerRadar error:", error);
    return null;
  }

  return data ?? null;
}

/**
 * Get filtered heatmap grid (server-side filter by event category)
 */
export async function getPlayerHeatmapFiltered(
  lensPlayerId: string,
  filter: HeatmapFilter = "all"
): Promise<HeatmapCell[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_heatmap_filtered", {
    p_lens_player_id: lensPlayerId,
    p_filter: filter,
  });

  if (error) {
    console.error("getPlayerHeatmapFiltered error:", error);
    return [];
  }

  return data ?? [];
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
export async function getTeamsForBadges(): Promise<TeamBadgeInfo[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_league_standings");

  if (error) {
    console.error("getTeamsForBadges error:", error);
    return [];
  }

  return (data ?? []).map((row: { team_name: string; normalized_name: string; badge_url: string | null }) => ({
    name: row.team_name,
    normalized_name: row.normalized_name,
    badge_url: row.badge_url,
  }));
}
