import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import type { TrendingMedia, TrendingMediaWithTeam } from "@/types/media";

/**
 * Videos posted by a team's official channel — for the team page Media tab.
 * Joins through media_teams so this picks up:
 *   - Videos posted by THIS team's channel (channel-team attribution)
 *   - Videos posted by OPPONENT channels where the parser identified
 *     this team in a match-highlight title (cross-attribution)
 */
async function _getTrendingForTeamCached(
  lensTeamId: string,
  limit: number,
): Promise<TrendingMedia[]> {
  "use cache";
  cacheLife("max");
  cacheTag("media", `media-team-${lensTeamId}`);

  const { data, error } = await supabase
    .from("trending_media")
    .select("*, media_teams!inner(lens_team_id)")
    .eq("media_teams.lens_team_id", lensTeamId)
    .order("published_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`getTrendingForTeam RPC failed: ${error.message}`);
  return (data ?? []) as unknown as TrendingMedia[];
}

export async function getTrendingForTeam(
  lensTeamId: string,
  limit = 24,
): Promise<TrendingMedia[]> {
  return safeFallback(
    () => _getTrendingForTeamCached(lensTeamId, limit),
    [],
    "getTrendingForTeam",
  );
}

/**
 * The single highlight video attached to a match — for the match page card.
 *
 * Any video with match_id set has already passed the strict three-check
 * attribution (parser + score-or-team match + 5-day date window + channel
 * team sanity check) in the ingest function, so it IS a real match recap
 * by construction. The `category` label is a classification convenience,
 * not a quality gate — e.g. an action-titled recap like
 *   "Rayan scores AGAIN... | Fulham 0-1 AFC Bournemouth"
 * gets category='other' because the title lacks the literal word
 * "highlights", but it's still the canonical match recap. So we don't
 * filter on category; we just prefer category='highlights' as a soft
 * sort signal when multiple uploads cover the same match.
 */
async function _getMatchHighlightCached(
  lensMatchId: string,
): Promise<TrendingMedia | null> {
  "use cache";
  cacheLife("max");
  cacheTag("media", `media-match-${lensMatchId}`);

  const { data, error } = await supabase
    .from("trending_media")
    .select("*")
    .eq("match_id", lensMatchId)
    .order("view_count", { ascending: false })
    .limit(10);

  if (error) throw new Error(`getMatchHighlight RPC failed: ${error.message}`);
  const rows = (data ?? []) as TrendingMedia[];
  if (rows.length === 0) return null;
  // Prefer a category='highlights' row when one exists, otherwise the
  // most-viewed row (already at index 0 since we ordered by view_count).
  return rows.find((r) => r.category === "highlights") ?? rows[0];
}

export async function getMatchHighlight(
  lensMatchId: string,
): Promise<TrendingMedia | null> {
  return safeFallback(
    () => _getMatchHighlightCached(lensMatchId),
    null,
    "getMatchHighlight",
  );
}

/**
 * Top-N trending videos across all channels for the home-page rail.
 * Filters to the last 30 days then orders by view_count — proxy for
 * "trending right now" without burning cycles on a recency-weighted
 * formula. The 30-day window keeps the rail fresh as the season moves.
 *
 * Each row also carries the channel's team badge for cross-team
 * attribution in the rail card corner.
 */
async function _getTrendingRailCached(
  limit: number,
): Promise<TrendingMediaWithTeam[]> {
  "use cache";
  cacheLife("max");
  cacheTag("media", "media-rail");

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 30);

  const { data, error } = await supabase
    .from("trending_media")
    .select(`
      id, youtube_id, title, description, thumbnail_url, published_at,
      duration_seconds, view_count, channel_id, category, aspect, match_id,
      media_channels!inner(
        teams!inner(name, normalized_name, badge_url)
      )
    `)
    .gte("published_at", thirtyDaysAgo.toISOString())
    .order("view_count", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`getTrendingRail RPC failed: ${error.message}`);

  // Flatten the nested join into the wide row shape the UI wants.
  type Row = TrendingMedia & {
    media_channels: { teams: { name: string; normalized_name: string; badge_url: string | null } };
  };
  return (data ?? []).map((r) => {
    const row = r as unknown as Row;
    return {
      id: row.id,
      youtube_id: row.youtube_id,
      title: row.title,
      description: row.description,
      thumbnail_url: row.thumbnail_url,
      published_at: row.published_at,
      duration_seconds: row.duration_seconds,
      view_count: row.view_count,
      channel_id: row.channel_id,
      category: row.category,
      aspect: row.aspect,
      match_id: row.match_id,
      team_name: row.media_channels.teams.name,
      team_normalized_name: row.media_channels.teams.normalized_name,
      team_badge_url: row.media_channels.teams.badge_url,
    };
  });
}

export async function getTrendingRail(
  limit = 12,
): Promise<TrendingMediaWithTeam[]> {
  return safeFallback(
    () => _getTrendingRailCached(limit),
    [],
    "getTrendingRail",
  );
}
