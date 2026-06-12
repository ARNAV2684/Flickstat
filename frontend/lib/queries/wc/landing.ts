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

/**
 * The single match to feature at the very top of the hub. Priority:
 *   live (status='live') → most recent finished result → next upcoming fixture.
 * So a visitor lands on the most relevant match — the live score if there is
 * one, otherwise the latest full-time score, otherwise the next kickoff.
 * Cached like the rest of the dashboard; the live score refreshes when the
 * pipeline posts `{tags:["wc"]}` (true second-by-second streaming is the
 * per-match page's job, not the hub).
 */
export type WcFeaturedKind = "live" | "result" | "upcoming";
export type WcFeatured = { match: WcFixtureRow; kind: WcFeaturedKind } | null;

/** Map a raw wc_matches row + its two teams into the WcFixtureRow shape. */
async function _resolveFixture(row: {
  match_no: number;
  kickoff_utc: string | null;
  status: string | null;
  stage: string | null;
  stadium: string | null;
  home_score: number | null;
  away_score: number | null;
  home_team_id: string | null;
  away_team_id: string | null;
  home_slot_label: string | null;
  away_slot_label: string | null;
}): Promise<WcFixtureRow> {
  const ids = [row.home_team_id, row.away_team_id].filter(Boolean) as string[];
  const { data: teams } = ids.length
    ? await supabase
        .from("wc_teams")
        .select(
          "lens_wc_team_id, country_name, normalized_name, badge_url, colour_primary, fifa_code",
        )
        .in("lens_wc_team_id", ids)
    : { data: [] };
  const byId = new Map((teams ?? []).map((t) => [t.lens_wc_team_id, t]));
  const h = row.home_team_id ? byId.get(row.home_team_id) : null;
  const a = row.away_team_id ? byId.get(row.away_team_id) : null;
  return {
    match_no: row.match_no,
    kickoff_utc: row.kickoff_utc,
    status: row.status,
    stage: row.stage,
    stadium: row.stadium,
    home_score: row.home_score,
    away_score: row.away_score,
    home_team_id: row.home_team_id,
    home_country: h?.country_name ?? null,
    home_normalized: h?.normalized_name ?? null,
    home_badge: h?.badge_url ?? null,
    home_colour: h?.colour_primary ?? null,
    home_fifa: h?.fifa_code ?? null,
    away_team_id: row.away_team_id,
    away_country: a?.country_name ?? null,
    away_normalized: a?.normalized_name ?? null,
    away_badge: a?.badge_url ?? null,
    away_colour: a?.colour_primary ?? null,
    away_fifa: a?.fifa_code ?? null,
    home_slot_label: row.home_slot_label,
    away_slot_label: row.away_slot_label,
  };
}

const _FIXTURE_COLS =
  "match_no, kickoff_utc, status, stage, stadium, home_score, away_score, home_team_id, away_team_id, home_slot_label, away_slot_label";

async function _getWcFeaturedMatchCached(): Promise<WcFeatured> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  // 1. A live match wins the top slot.
  const { data: liveRows, error: liveErr } = await supabase
    .from("wc_matches")
    .select(_FIXTURE_COLS)
    .eq("status", "live")
    .order("kickoff_utc", { ascending: true })
    .limit(1);
  if (liveErr) throw new Error(`getWcFeaturedMatch live select failed: ${liveErr.message}`);
  if (liveRows && liveRows.length) {
    return { match: await _resolveFixture(liveRows[0]), kind: "live" };
  }

  // 2. Else the most recent finished result.
  const { data: recent, error: recentErr } = await supabase.rpc(
    "get_wc_recent_results",
    { lim: 1 },
  );
  if (recentErr) throw new Error(`getWcFeaturedMatch recent RPC failed: ${recentErr.message}`);
  if (recent && recent.length) return { match: recent[0] as WcFixtureRow, kind: "result" };

  // 3. Else the next upcoming fixture.
  const { data: up, error: upErr } = await supabase.rpc("get_wc_upcoming_fixtures", {
    lim: 1,
  });
  if (upErr) throw new Error(`getWcFeaturedMatch upcoming RPC failed: ${upErr.message}`);
  if (up && up.length) return { match: up[0] as WcFixtureRow, kind: "upcoming" };

  return null;
}

export async function getWcFeaturedMatch(): Promise<WcFeatured> {
  return safeFallback(_getWcFeaturedMatchCached, null, "getWcFeaturedMatch");
}
