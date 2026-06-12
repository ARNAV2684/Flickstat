import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type { TrendingMedia, TrendingMediaWithTeam } from "@/types/media";
import type { WcMatchHighlight } from "@/types/wc";

/**
 * World Cup 2026 — YouTube media readers over wc_trending_media (ingested by the
 * ingest-wc-trending-media edge function from the FIFA channel). Fanned out to:
 *   • match page  — videos attributed to a specific fixture (match_id)
 *   • nation page — videos attributed to the nation (wc_media_teams junction)
 *   • hub         — recent trending WC videos
 * Tagged `wc` + `wc-media` so the live pipeline's revalidateTag("wc") refreshes
 * them each run (the ingest cron tops up the table daily).
 */

const ytUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/* ── Match page: highlight clips for one fixture ──────────────────────────── */
async function _getWcMatchVideosCached(lensMatchId: string): Promise<WcMatchHighlight[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-media", `wc-media-match-${lensMatchId}`);

  const { data, error } = await supabase
    .from("wc_trending_media")
    .select("youtube_id, title, thumbnail_url, category, published_at, view_count")
    .eq("match_id", lensMatchId)
    .order("view_count", { ascending: false })
    .limit(12);
  if (error) throw new Error(`getWcMatchVideos failed: ${error.message}`);

  // Highlights/recaps first, then goal clips/shorts, then the rest — within each
  // bucket the view-count order from the query is preserved.
  const rank = (c: string | null) => (c === "highlights" ? 0 : c === "shorts" ? 1 : 2);
  return (data ?? [])
    .slice()
    .sort((a, b) => rank(a.category) - rank(b.category))
    .map((r) => ({
      url: ytUrl(r.youtube_id),
      youtube_id: r.youtube_id,
      title: r.title,
      thumbnail: r.thumbnail_url,
      kind: r.category,
      published_at: r.published_at,
    }));
}

export async function getWcMatchVideos(lensMatchId: string): Promise<WcMatchHighlight[]> {
  return safeFallback(() => _getWcMatchVideosCached(lensMatchId), [], "getWcMatchVideos");
}

/* ── Nation page: videos attributed to the nation ─────────────────────────── */
async function _getWcTeamMediaCached(lensTeamId: string, limit: number): Promise<TrendingMedia[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-media", `wc-media-team-${lensTeamId}`);

  const { data, error } = await supabase
    .from("wc_trending_media")
    .select("*, wc_media_teams!inner(lens_wc_team_id)")
    .eq("wc_media_teams.lens_wc_team_id", lensTeamId)
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`getWcTeamMedia failed: ${error.message}`);
  return (data ?? []) as unknown as TrendingMedia[];
}

export async function getWcTeamMedia(lensTeamId: string, limit = 24): Promise<TrendingMedia[]> {
  return safeFallback(() => _getWcTeamMediaCached(lensTeamId, limit), [], "getWcTeamMedia");
}

/* ── Hub: trending WC videos (last 30 days, by views) ─────────────────────── */
async function _getWcTrendingRailCached(limit: number): Promise<TrendingMediaWithTeam[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-media", "wc-media-rail");

  const since = new Date();
  since.setUTCDate(since.getUTCDate() - 30);

  const { data, error } = await supabase
    .from("wc_trending_media")
    .select("*")
    .gte("published_at", since.toISOString())
    .order("view_count", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`getWcTrendingRail failed: ${error.message}`);

  // The FIFA channel is competition-wide (no single team), so the rail carries
  // the FIFA wordmark rather than a per-video team badge.
  return (data ?? []).map((r) => ({
    ...(r as unknown as TrendingMedia),
    team_name: "FIFA",
    team_normalized_name: "",
    team_badge_url: null,
  }));
}

export async function getWcTrendingRail(limit = 12): Promise<TrendingMediaWithTeam[]> {
  return safeFallback(() => _getWcTrendingRailCached(limit), [], "getWcTrendingRail");
}
