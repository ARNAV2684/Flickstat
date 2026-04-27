import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import type { MatchProfile, MatchKeyEvent, MatchShot, MatchMomentumEvent, MatchTeamStats, MatchFlankStats, MatchHeatmapData, MatchPassNetwork, MatchPlayerStat } from "@/types/match";

/**
 * Get full match profile by URL slug (e.g. "liverpool-vs-bournemouth-2025-08-15")
 */
async function _getMatchBySlugCached(slug: string): Promise<MatchProfile | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match", `match-${slug}`);

  const { data, error } = await supabase.rpc("get_match_by_slug", {
    p_slug: slug,
  });

  if (error) throw new Error(`getMatchBySlug RPC failed: ${error.message}`);
  return data ?? null;
}

export async function getMatchBySlug(slug: string): Promise<MatchProfile | null> {
  return safeFallback(() => _getMatchBySlugCached(slug), null, "getMatchBySlug");
}

/**
 * Get all match slugs for static generation.
 * Returns slugs in format: "home-team-vs-away-team-YYYY-MM-DD"
 *
 * Not cached: called only at build time by generateStaticParams.
 */
export async function getAllMatchSlugs(): Promise<string[]> {
  const { data, error } = await supabase.rpc("get_all_match_slugs");

  if (error) {
    console.error("getAllMatchSlugs error:", error);
    return [];
  }

  return (data ?? []).map((m: { home_team: string; away_team: string; match_date: string }) => {
    const home = m.home_team.toLowerCase().replace(/\s+/g, "-");
    const away = m.away_team.toLowerCase().replace(/\s+/g, "-");
    return `${home}-vs-${away}-${m.match_date}`;
  });
}

/**
 * Get key match events (goals, cards, subs) with player names resolved
 */
async function _getMatchKeyEventsCached(wsMatchId: string): Promise<MatchKeyEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_key_events", {
    p_ws_match_id: wsMatchId,
  });

  if (error) throw new Error(`getMatchKeyEvents RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getMatchKeyEvents(wsMatchId: string): Promise<MatchKeyEvent[]> {
  return safeFallback(
    () => _getMatchKeyEventsCached(wsMatchId),
    [],
    "getMatchKeyEvents",
  );
}

/**
 * Get momentum events (key passes + successful take-ons) for a match
 */
async function _getMatchMomentumEventsCached(
  wsMatchId: string,
): Promise<MatchMomentumEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_momentum_events", {
    p_ws_match_id: wsMatchId,
  });

  if (error) throw new Error(`getMatchMomentumEvents RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getMatchMomentumEvents(
  wsMatchId: string,
): Promise<MatchMomentumEvent[]> {
  return safeFallback(
    () => _getMatchMomentumEventsCached(wsMatchId),
    [],
    "getMatchMomentumEvents",
  );
}

/**
 * Get flank attack stats (final-third entries + shots per zone)
 */
async function _getMatchFlankStatsCached(
  wsMatchId: string,
): Promise<MatchFlankStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_flank_stats", {
    p_ws_match_id: wsMatchId,
  });

  if (error) throw new Error(`getMatchFlankStats RPC failed: ${error.message}`);
  return data ?? null;
}

export async function getMatchFlankStats(
  wsMatchId: string,
): Promise<MatchFlankStats | null> {
  return safeFallback(
    () => _getMatchFlankStatsCached(wsMatchId),
    null,
    "getMatchFlankStats",
  );
}

/**
 * Get aggregated team stats for broadcast-style stat bars
 */
async function _getMatchTeamStatsCached(
  wsMatchId: string,
): Promise<MatchTeamStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_team_stats", {
    p_ws_match_id: wsMatchId,
  });

  if (error) throw new Error(`getMatchTeamStats RPC failed: ${error.message}`);
  return data ?? null;
}

export async function getMatchTeamStats(
  wsMatchId: string,
): Promise<MatchTeamStats | null> {
  return safeFallback(
    () => _getMatchTeamStatsCached(wsMatchId),
    null,
    "getMatchTeamStats",
  );
}

/**
 * Get heatmap grid data (20x20 cells per team) for a match
 */
async function _getMatchHeatmapCached(
  wsMatchId: string,
): Promise<MatchHeatmapData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_heatmap", {
    p_ws_match_id: wsMatchId,
  });

  if (error) throw new Error(`getMatchHeatmap RPC failed: ${error.message}`);
  return data ?? null;
}

export async function getMatchHeatmap(
  wsMatchId: string,
): Promise<MatchHeatmapData | null> {
  return safeFallback(
    () => _getMatchHeatmapCached(wsMatchId),
    null,
    "getMatchHeatmap",
  );
}

/**
 * Get pass network (player avg positions + top passing connections) for a match
 */
async function _getMatchPassNetworkCached(
  wsMatchId: string,
): Promise<MatchPassNetwork | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_pass_network", {
    p_ws_match_id: wsMatchId,
  });

  if (error) throw new Error(`getMatchPassNetwork RPC failed: ${error.message}`);
  return data ?? null;
}

export async function getMatchPassNetwork(
  wsMatchId: string,
): Promise<MatchPassNetwork | null> {
  return safeFallback(
    () => _getMatchPassNetworkCached(wsMatchId),
    null,
    "getMatchPassNetwork",
  );
}

/**
 * Get per-player match stats for scatter plot
 */
async function _getMatchPlayerStatsCached(
  wsMatchId: string,
): Promise<MatchPlayerStat[]> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_player_stats", {
    p_ws_match_id: wsMatchId,
  });

  if (error) throw new Error(`getMatchPlayerStats RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getMatchPlayerStats(
  wsMatchId: string,
): Promise<MatchPlayerStat[]> {
  return safeFallback(
    () => _getMatchPlayerStatsCached(wsMatchId),
    [],
    "getMatchPlayerStats",
  );
}

/**
 * Get all Understat shots for a match (used for xG bar + shot map)
 */
async function _getMatchShotsCached(usMatchId: string): Promise<MatchShot[]> {
  "use cache";
  cacheLife("max");
  cacheTag("match");
  // 1. Fetch raw shots
  const { data: shots, error: shotsError } = await supabase
    .from("raw_understat_shots_players")
    .select("player_id_us, side, minute, x, y, xg, result, situation, shot_type, last_action")
    .eq("match_id_us", usMatchId)
    .order("minute", { ascending: true });

  if (shotsError) throw new Error(`getMatchShots primary query failed: ${shotsError.message}`);
  if (!shots) return [];

  // 2. Fetch player info for these shots
  const playerIds = Array.from(new Set(shots.map((s) => s.player_id_us)));
  if (playerIds.length === 0) return shots;

  const { data: playerMappings, error: mappingError } = await supabase
    .from("player_external_ids")
    .select(`
      external_id,
      player:players!lens_player_id(
        name,
        photo_url,
        cutout_url
      )
    `)
    .eq("provider", "understat")
    .in("external_id", playerIds);

  // Player-mapping failure is non-fatal — we still return the raw shots
  // so the shot map renders, just without player names. This matches the
  // pre-refactor behaviour and intentionally does NOT throw, so the cache
  // entry can still be saved with the partial-but-useful result.
  if (mappingError) {
    console.error("getMatchShots mapping error:", mappingError);
    return shots;
  }

  // 3. Merge player info into shots using string keys for the map
  const playerMap = new Map();
  playerMappings?.forEach((m) => {
    // Supabase sometimes returns joins as arrays even for many-to-one relations
    const p = Array.isArray(m.player) ? m.player[0] : m.player;
    if (m.external_id) {
      playerMap.set(String(m.external_id), p);
    }
  });

  return (shots ?? []).map((s) => {
    const p: any = playerMap.get(String(s.player_id_us));
    return {
      ...s,
      player_name: p?.name,
      player_photo_url: p?.cutout_url || p?.photo_url,
    };
  });
}

export async function getMatchShots(usMatchId: string): Promise<MatchShot[]> {
  return safeFallback(() => _getMatchShotsCached(usMatchId), [], "getMatchShots");
}
