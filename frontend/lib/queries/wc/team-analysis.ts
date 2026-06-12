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
