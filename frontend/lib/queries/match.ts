import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import type { MatchProfile, MatchKeyEvent, MatchShot, MatchMomentumEvent, MatchTeamStats, MatchFlankStats, MatchHeatmapData, MatchPassNetwork, MatchPlayerStat } from "@/types/match";

/**
 * Get full match profile by URL slug (e.g. "liverpool-vs-bournemouth-2025-08-15")
 */
export async function getMatchBySlug(
  slug: string
): Promise<MatchProfile | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match", `match-${slug}`);

  const { data, error } = await supabase.rpc("get_match_by_slug", {
    p_slug: slug,
  });

  if (error) {
    console.error("getMatchBySlug error:", error);
    return null;
  }

  return data ?? null;
}

/**
 * Get all match slugs for static generation.
 * Returns slugs in format: "home-team-vs-away-team-YYYY-MM-DD"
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
export async function getMatchKeyEvents(
  wsMatchId: string
): Promise<MatchKeyEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_key_events", {
    p_ws_match_id: wsMatchId,
  });

  if (error) {
    console.error("getMatchKeyEvents error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get momentum events (key passes + successful take-ons) for a match
 */
export async function getMatchMomentumEvents(
  wsMatchId: string
): Promise<MatchMomentumEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_momentum_events", {
    p_ws_match_id: wsMatchId,
  });

  if (error) {
    console.error("getMatchMomentumEvents error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get flank attack stats (final-third entries + shots per zone)
 */
export async function getMatchFlankStats(
  wsMatchId: string
): Promise<MatchFlankStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_flank_stats", {
    p_ws_match_id: wsMatchId,
  });

  if (error) {
    console.error("getMatchFlankStats error:", error);
    return null;
  }

  return data ?? null;
}

/**
 * Get aggregated team stats for broadcast-style stat bars
 */
export async function getMatchTeamStats(
  wsMatchId: string
): Promise<MatchTeamStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_team_stats", {
    p_ws_match_id: wsMatchId,
  });

  if (error) {
    console.error("getMatchTeamStats error:", error);
    return null;
  }

  return data ?? null;
}

/**
 * Get heatmap grid data (20x20 cells per team) for a match
 */
export async function getMatchHeatmap(
  wsMatchId: string
): Promise<MatchHeatmapData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_heatmap", {
    p_ws_match_id: wsMatchId,
  });

  if (error) {
    console.error("getMatchHeatmap error:", error);
    return null;
  }

  return data ?? null;
}

/**
 * Get pass network (player avg positions + top passing connections) for a match
 */
export async function getMatchPassNetwork(
  wsMatchId: string
): Promise<MatchPassNetwork | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_pass_network", {
    p_ws_match_id: wsMatchId,
  });

  if (error) {
    console.error("getMatchPassNetwork error:", error);
    return null;
  }

  return data ?? null;
}

/**
 * Get per-player match stats for scatter plot
 */
export async function getMatchPlayerStats(
  wsMatchId: string
): Promise<MatchPlayerStat[]> {
  "use cache";
  cacheLife("max");
  cacheTag("match");

  const { data, error } = await supabase.rpc("get_match_player_stats", {
    p_ws_match_id: wsMatchId,
  });

  if (error) {
    console.error("getMatchPlayerStats error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get all Understat shots for a match (used for xG bar + shot map)
 */
export async function getMatchShots(
  usMatchId: string
): Promise<MatchShot[]> {
  "use cache";
  cacheLife("max");
  cacheTag("match");
  // 1. Fetch raw shots
  const { data: shots, error: shotsError } = await supabase
    .from("raw_understat_shots_players")
    .select("player_id_us, side, minute, x, y, xg, result, situation, shot_type, last_action")
    .eq("match_id_us", usMatchId)
    .order("minute", { ascending: true });

  if (shotsError || !shots) {
    console.error("getMatchShots error:", shotsError);
    return [];
  }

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

  if (mappingError) {
    console.error("mappingError:", mappingError);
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
