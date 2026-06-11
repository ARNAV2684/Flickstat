import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type {
  WcFixtureRow,
  WcHeroCard,
  WcPlayerCard,
  WcScorerRow,
} from "@/types/wc";

/**
 * World Cup 2026 — hub "living dashboard" reads, backed by the get_wc_*
 * homepage RPCs (migration 0016). Same house pattern as the rest of the WC
 * layer: an inner `"use cache"` fn that throws on error + cacheLife("max") +
 * cacheTag("wc", "wc-landing"), behind safeFallback (a cached null poisons
 * forever otherwise — see lib/queries/safe-cache.ts).
 *
 * The coarse "wc" tag is busted by the post-scrape revalidate
 * (`POST /api/revalidate {tags:["wc"]}`), so once the live pipeline lands
 * finished matches + wc_raw_bsd_player_stats, the empty sections (results,
 * top scorers, heroes) fill in automatically without a redeploy.
 */

async function _getWcUpcomingFixturesCached(lim: number): Promise<WcFixtureRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_upcoming_fixtures", { lim });
  if (error) throw new Error(`getWcUpcomingFixtures RPC failed: ${error.message}`);
  return (data ?? []) as WcFixtureRow[];
}

export async function getWcUpcomingFixtures(lim = 5): Promise<WcFixtureRow[]> {
  return safeFallback(
    () => _getWcUpcomingFixturesCached(lim),
    [],
    "getWcUpcomingFixtures",
  );
}

async function _getWcRecentResultsCached(lim: number): Promise<WcFixtureRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_recent_results", { lim });
  if (error) throw new Error(`getWcRecentResults RPC failed: ${error.message}`);
  return (data ?? []) as WcFixtureRow[];
}

export async function getWcRecentResults(lim = 6): Promise<WcFixtureRow[]> {
  return safeFallback(
    () => _getWcRecentResultsCached(lim),
    [],
    "getWcRecentResults",
  );
}

async function _getWcTopScorersCached(lim: number): Promise<WcScorerRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_top_scorers", { lim });
  if (error) throw new Error(`getWcTopScorers RPC failed: ${error.message}`);
  return (data ?? []) as WcScorerRow[];
}

export async function getWcTopScorers(lim = 10): Promise<WcScorerRow[]> {
  return safeFallback(() => _getWcTopScorersCached(lim), [], "getWcTopScorers");
}

async function _getWcYoungPlayersCached(lim: number): Promise<WcPlayerCard[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_young_players", { lim });
  if (error) throw new Error(`getWcYoungPlayers RPC failed: ${error.message}`);
  return (data ?? []) as WcPlayerCard[];
}

export async function getWcYoungPlayers(lim = 10): Promise<WcPlayerCard[]> {
  return safeFallback(
    () => _getWcYoungPlayersCached(lim),
    [],
    "getWcYoungPlayers",
  );
}

async function _getWcStarPlayersCached(lim: number): Promise<WcPlayerCard[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_star_players", { lim });
  if (error) throw new Error(`getWcStarPlayers RPC failed: ${error.message}`);
  return (data ?? []) as WcPlayerCard[];
}

export async function getWcStarPlayers(lim = 10): Promise<WcPlayerCard[]> {
  return safeFallback(() => _getWcStarPlayersCached(lim), [], "getWcStarPlayers");
}

async function _getWcMatchdayHeroesCached(): Promise<WcHeroCard[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_matchday_heroes");
  if (error) throw new Error(`getWcMatchdayHeroes RPC failed: ${error.message}`);
  return (data ?? []) as WcHeroCard[];
}

export async function getWcMatchdayHeroes(): Promise<WcHeroCard[]> {
  return safeFallback(_getWcMatchdayHeroesCached, [], "getWcMatchdayHeroes");
}
