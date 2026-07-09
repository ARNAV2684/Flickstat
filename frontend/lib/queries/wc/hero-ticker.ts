import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";

/**
 * "Did you know?" facts for the hub's rotating ticker — get_wc_fun_facts
 * (migration 0037). Replaced the original analytics-jargon ticker (xA per 90,
 * progressive passes, avg press height — see 0029) with plain facts anyone
 * can read in one glance. Every field is nullable: pre-tournament (zero
 * finished matches) or a fact with no qualifying data (e.g. no hat-trick yet)
 * leaves its group null — the component skips any fact missing a field it needs.
 */
export interface WcFunFactsData {
  matches_played: number;
  total_goals: number;
  avg_goals_per_match: number;

  fastest_player: string | null;
  fastest_minute: number | null;
  fastest_team: string | null;
  fastest_opponent: string | null;

  biggest_win_team: string | null;
  biggest_win_opponent: string | null;
  biggest_win_score: number | null;
  biggest_win_conceded: number | null;

  craziest_home: string | null;
  craziest_away: string | null;
  craziest_home_score: number | null;
  craziest_away_score: number | null;
  craziest_total: number | null;

  youngest_player: string | null;
  youngest_team: string | null;
  youngest_age: number | null;

  hattrick_count: number;
  hattrick_player: string | null;
  hattrick_team: string | null;

  shootout_count: number;
  own_goal_count: number;
}

async function _getWcFunFactsCached(): Promise<WcFunFactsData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_fun_facts");
  if (error) throw new Error(`get_wc_fun_facts RPC failed: ${error.message}`);
  return data as WcFunFactsData | null;
}

export async function getWcFunFacts(): Promise<WcFunFactsData | null> {
  return safeFallback(
    () => _getWcFunFactsCached(),
    null,
    "getWcFunFacts",
  );
}
