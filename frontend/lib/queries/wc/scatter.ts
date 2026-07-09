import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type { WcScatterPlayer } from "@/types/wc";

/**
 * World Cup 2026 — tournament-wide player scatter/comparison data, backed by
 * get_wc_player_scatter (migration wc_player_scatter_rpc). Same house pattern
 * as the rest of the WC layer: an inner `"use cache"` fn that throws on error
 * + cacheLife("max") + cacheTag("wc", "wc-scatter"), behind safeFallback (a
 * cached [] poisons forever otherwise — see lib/queries/safe-cache.ts).
 *
 * The coarse "wc" tag is busted by the post-scrape revalidate
 * (`POST /api/revalidate {tags:["wc"]}`), so this refreshes automatically as
 * more matches are scraped, same as every other WC read.
 *
 * min_minutes defaults to 180 (2 full matches) rather than the EPL scatter's
 * 450 — the World Cup's realistic ceiling is ~10 matches (~900 minutes) for
 * a finalist, a fraction of a 38-game league season.
 */
async function _getWcPlayerScatterCached(
  minMinutes: number,
): Promise<WcScatterPlayer[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-scatter");

  const { data, error } = await supabase.rpc("get_wc_player_scatter", {
    min_minutes: minMinutes,
  });

  if (error) throw new Error(`getWcPlayerScatter RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getWcPlayerScatter(
  minMinutes = 180,
): Promise<WcScatterPlayer[]> {
  return safeFallback(
    () => _getWcPlayerScatterCached(minMinutes),
    [],
    "getWcPlayerScatter",
  );
}
