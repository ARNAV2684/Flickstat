import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";

export interface WcHeroTickerData {
  total_goals: number;
  total_shots: number;
  matches_played: number;
  final_third_recoveries: number;
  avg_press_height: number;
  u21_prog_leader: string | null;
  u21_prog_passes: number;
  back3_nations: number;
  formations_used: number;
  xg_overperformer: string | null;
  xg_delta: number;
  mid_prog_leader: string | null;
  mid_prog_passes: number;
  xa_leader: string | null;
  xa_per90: number;
  ft_pass_leader: string | null;
  ft_passes: number;
}

async function _getWcHeroTickerCached(): Promise<WcHeroTickerData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_hero_ticker");
  if (error) throw new Error(`get_wc_hero_ticker RPC failed: ${error.message}`);
  return data as WcHeroTickerData | null;
}

export async function getWcHeroTicker(): Promise<WcHeroTickerData | null> {
  return safeFallback(
    () => _getWcHeroTickerCached(),
    null,
    "getWcHeroTicker",
  );
}
