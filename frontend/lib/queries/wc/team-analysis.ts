import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";

/**
 * World Cup 2026 — nation/team-page readers (lineups now; team analytics + media
 * to follow). Tagged `wc` + `wc-team-<lensId>` so the live pipeline's
 * `revalidateTag("wc")` refreshes them each run.
 */

export interface WcTeamMatchRef {
  match_no: number;
  status: string | null;
  kickoff_utc: string | null;
}

/** The nation's fixtures (match_no + status), kickoff order. Lightweight — the
 *  Lineups/Analytics tabs hydrate each from the existing per-match readers. */
async function _getWcTeamMatchesCached(lensTeamId: string): Promise<WcTeamMatchRef[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-team", `wc-team-${lensTeamId}`);

  const { data, error } = await supabase
    .from("wc_matches")
    .select("match_no, status, kickoff_utc")
    .or(`home_team_id.eq.${lensTeamId},away_team_id.eq.${lensTeamId}`)
    .order("kickoff_utc", { ascending: true });
  if (error) throw new Error(`getWcTeamMatches failed: ${error.message}`);
  return (data ?? []) as WcTeamMatchRef[];
}

export async function getWcTeamMatches(lensTeamId: string): Promise<WcTeamMatchRef[]> {
  return safeFallback(() => _getWcTeamMatchesCached(lensTeamId), [], "getWcTeamMatches");
}

/* ── Team analytics (tournament aggregates → EPL team viz) ─────────────────── */

export interface WcZonePoint { x: number; y: number; event_type: string }
export interface WcGoalBand { band: string; goals_for: number; goals_against: number }
export interface WcNetworkPlayer {
  player_id: string; name: string; short_name: string;
  avg_x: number; avg_y: number; passes: number;
}
export interface WcConnection { from_id: string; to_id: string; count: number }
export interface WcPressRow { team_name: string; avg_x: number; badge_url: string | null }
export interface WcFoulRow { team_name: string; fouls: number; avg_x: number; badge_url: string | null }
export interface WcPpdaRow { team_name: string; ppda: number; badge_url: string | null }
export interface WcTeamAnalyticsData {
  chance_creation: WcZonePoint[];
  goal_timing: WcGoalBand[];
  pass_network: { players: WcNetworkPlayer[]; connections: WcConnection[] };
  pressing_zones: WcZonePoint[];
  press_rank: number;
  press_height: WcPressRow[];
  foul_data: WcFoulRow[];
  /** Passes Per Defensive Action — lower means more aggressive pressing.
   *  Null when the nation hasn't got enough defensive-action data yet. */
  ppda: number | null;
  ppda_rank: number;
  ppda_board: WcPpdaRow[];
}

async function _getWcTeamAnalyticsCached(lensTeamId: string): Promise<WcTeamAnalyticsData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-team", `wc-team-${lensTeamId}`);
  const { data, error } = await supabase.rpc("get_wc_team_analytics", { p_lens_team_id: lensTeamId });
  if (error) {
    console.warn(`getWcTeamAnalytics RPC failed for ${lensTeamId}: ${error.message}. Returning null to prevent build failure.`);
    return null;
  }
  return (data ?? null) as WcTeamAnalyticsData | null;
}

export async function getWcTeamAnalytics(lensTeamId: string): Promise<WcTeamAnalyticsData | null> {
  return safeFallback(() => _getWcTeamAnalyticsCached(lensTeamId), null, "getWcTeamAnalytics");
}
