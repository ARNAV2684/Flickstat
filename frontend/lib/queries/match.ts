import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import type { MatchProfile, MatchHeaderData, MatchLineups, MatchAttackRoutes, MatchZoneControl, MatchKeyEvent, MatchShot, MatchMomentumEvent, MatchTeamStats, MatchFlankStats, MatchHeatmapData, MatchPassNetwork, MatchPlayerStat } from "@/types/match";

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
 * The match header's context: matchweek, kickoff, venue, half-time score,
 * scorers with photos, positions and form at the time, the table after it.
 */
async function _getMatchHeaderCached(lensMatchId: string): Promise<MatchHeaderData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");
  const { data, error } = await supabase.rpc("get_match_header", { p_lens_match_id: lensMatchId });
  if (error) throw new Error(`getMatchHeader RPC failed: ${error.message}`);
  return (data as MatchHeaderData | null) ?? null;
}

export async function getMatchHeader(lensMatchId: string): Promise<MatchHeaderData | null> {
  return safeFallback(() => _getMatchHeaderCached(lensMatchId), null, "getMatchHeader");
}

/**
 * Both squads with each player's goals, cards and substitution (0164).
 */
async function _getMatchLineupsCached(wsMatchId: string): Promise<MatchLineups | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");
  const { data, error } = await supabase.rpc("get_match_lineups", { p_ws_match_id: wsMatchId });
  if (error) throw new Error(`getMatchLineups RPC failed: ${error.message}`);
  return (data as MatchLineups | null) ?? null;
}

export async function getMatchLineups(wsMatchId: string): Promise<MatchLineups | null> {
  return safeFallback(() => _getMatchLineupsCached(wsMatchId), null, "getMatchLineups");
}

/**
 * How each side attacked, by route into the final third (0165).
 */
async function _getMatchAttackRoutesCached(lensMatchId: string): Promise<MatchAttackRoutes | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");
  const { data, error } = await supabase.rpc("get_match_attack_routes", { p_lens_match_id: lensMatchId });
  if (error) throw new Error(`getMatchAttackRoutes RPC failed: ${error.message}`);
  return (data as MatchAttackRoutes | null) ?? null;
}

export async function getMatchAttackRoutes(lensMatchId: string): Promise<MatchAttackRoutes | null> {
  return safeFallback(() => _getMatchAttackRoutesCached(lensMatchId), null, "getMatchAttackRoutes");
}

/**
 * Zone control: nine zones per side by half and game state (0166).
 */
async function _getMatchZoneControlCached(lensMatchId: string): Promise<MatchZoneControl | null> {
  "use cache";
  cacheLife("max");
  cacheTag("match");
  const { data, error } = await supabase.rpc("get_match_zone_control", { p_lens_match_id: lensMatchId });
  if (error) throw new Error(`getMatchZoneControl RPC failed: ${error.message}`);
  return (data as MatchZoneControl | null) ?? null;
}

export async function getMatchZoneControl(lensMatchId: string): Promise<MatchZoneControl | null> {
  return safeFallback(() => _getMatchZoneControlCached(lensMatchId), null, "getMatchZoneControl");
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
 * Get all shots for a match (used for xG bar + shot map).
 *
 * Keyed on the WhoScored id, which every match has. Shots come from Understat,
 * or from BSD when Understat never delivered the match; get_match_shots reads
 * the club_shots view (migration 0156), which converts BSD to Understat's
 * coordinates and vocabulary, so the map draws both the same way.
 */
interface MatchShotRow {
  understat_shot_id: string | null;
  player_id_us: string;
  player_name: string | null;
  side: "h" | "a";
  minute: number;
  x: number;
  y: number;
  xg: number;
  result: string;
  situation: string;
  shot_type: string;
  last_action: string;
  player_photo_url: string | null;
  source: "understat" | "bsd";
  is_own_goal: boolean;
}

async function _getMatchShotsCached(wsMatchId: string): Promise<MatchShot[]> {
  "use cache";
  cacheLife("max");
  cacheTag("match");
  const { data, error } = await supabase.rpc("get_match_shots", { p_ws_match_id: wsMatchId });
  if (error) throw new Error(`getMatchShots RPC failed: ${error.message}`);
  return ((data ?? []) as MatchShotRow[]).map((s) => ({
    player_id_us: s.player_id_us,
    side: s.side,
    minute: s.minute,
    x: s.x,
    y: s.y,
    xg: s.xg,
    result: s.result,
    situation: s.situation,
    shot_type: s.shot_type,
    last_action: s.last_action,
    player_name: s.player_name ?? undefined,
    player_photo_url: s.player_photo_url ?? undefined,
    source: s.source,
    is_own_goal: s.is_own_goal,
    shot_id: s.understat_shot_id ?? undefined,
  }));
}

export async function getMatchShots(wsMatchId: string): Promise<MatchShot[]> {
  return safeFallback(() => _getMatchShotsCached(wsMatchId), [], "getMatchShots");
}
