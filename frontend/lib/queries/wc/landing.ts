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
 *   live → most recent finished result → next upcoming fixture.
 *
 * Liveness is owned by `wc_live_snapshots` (status='live') — the SAME source
 * the match page's WcLiveRegion subscribes to over Realtime — NOT
 * `wc_matches.status` (which only ever holds notstarted/scheduled/finished).
 * We return the match's `lens_wc_match_id` so the (client) featured card can
 * subscribe to the live snapshot and tick the score in real time over the
 * websocket. This cached read just picks WHICH match leads; the live score
 * itself comes from the client subscription.
 */
export type WcFeaturedKind = "live" | "result" | "upcoming";
export type WcFeaturedLive = {
  homeScore: number | null;
  awayScore: number | null;
  minute: number | null;
  period: string | null;
};
export type WcFeatured = {
  match: WcFixtureRow;
  lensMatchId: string;
  kind: WcFeaturedKind;
  /** Initial live score from the server snapshot when kind='live'. */
  live: WcFeaturedLive | null;
} | null;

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
  "lens_wc_match_id, match_no, kickoff_utc, status, stage, stadium, home_score, away_score, home_team_id, away_team_id, home_slot_label, away_slot_label";

/** Load one wc_matches row → {fixture row, lens id} (teams resolved). */
async function _featuredFromRow(
  row: { lens_wc_match_id: string } & Parameters<typeof _resolveFixture>[0],
): Promise<{ match: WcFixtureRow; lensMatchId: string }> {
  return { match: await _resolveFixture(row), lensMatchId: row.lens_wc_match_id };
}

async function _getWcFeaturedMatchCached(): Promise<WcFeatured> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  // 1. Live match — source of truth is wc_live_snapshots.status='live'
  //    (wc_matches.status never holds 'live'). Pick the most recently updated.
  const { data: liveSnaps } = await supabase
    .from("wc_live_snapshots")
    .select("lens_wc_match_id, home_score, away_score, minute, period")
    .eq("status", "live")
    .order("updated_at", { ascending: false })
    .limit(1);
  const snap = liveSnaps?.[0];
  if (snap) {
    const { data: row } = await supabase
      .from("wc_matches")
      .select(_FIXTURE_COLS)
      .eq("lens_wc_match_id", snap.lens_wc_match_id)
      .maybeSingle();
    if (row) {
      const { match, lensMatchId } = await _featuredFromRow(row);
      // Snapshot score is more current than wc_matches.
      match.home_score = snap.home_score;
      match.away_score = snap.away_score;
      return {
        match,
        lensMatchId,
        kind: "live",
        live: {
          homeScore: snap.home_score,
          awayScore: snap.away_score,
          minute: snap.minute,
          period: snap.period,
        },
      };
    }
  }

  // 2. Most recent finished result.
  const { data: finishedRows } = await supabase
    .from("wc_matches")
    .select(_FIXTURE_COLS)
    .eq("status", "finished")
    .order("kickoff_utc", { ascending: false })
    .limit(1);
  if (finishedRows && finishedRows.length) {
    const { match, lensMatchId } = await _featuredFromRow(finishedRows[0]);
    return { match, lensMatchId, kind: "result", live: null };
  }

  // 3. Next upcoming fixture (not yet started).
  const { data: upRows } = await supabase
    .from("wc_matches")
    .select(_FIXTURE_COLS)
    .in("status", ["scheduled", "notstarted"])
    .order("kickoff_utc", { ascending: true })
    .limit(1);
  if (upRows && upRows.length) {
    const { match, lensMatchId } = await _featuredFromRow(upRows[0]);
    return { match, lensMatchId, kind: "upcoming", live: null };
  }

  return null;
}

export async function getWcFeaturedMatch(): Promise<WcFeatured> {
  return safeFallback(_getWcFeaturedMatchCached, null, "getWcFeaturedMatch");
}
