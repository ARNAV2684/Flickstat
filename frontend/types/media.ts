export type TrendingMediaCategory =
  | "highlights"
  | "interview"
  | "shorts"
  | "behind_the_scenes"
  | "other";

export type TrendingMediaAspect = "16:9" | "9:16";

/** A single ingested YouTube video (one row in `trending_media`). */
export interface TrendingMedia {
  id: string;
  youtube_id: string;
  title: string;
  description: string | null;
  thumbnail_url: string;
  published_at: string;
  duration_seconds: number;
  view_count: number;
  channel_id: string;
  category: TrendingMediaCategory;
  aspect: TrendingMediaAspect;
  match_id: string | null;
}

/**
 * Trending video joined with the channel's team metadata. Used by the
 * home-page rail so each card can show a team badge in the corner for
 * cross-team attribution.
 */
export interface TrendingMediaWithTeam extends TrendingMedia {
  team_name: string;
  team_normalized_name: string;
  team_badge_url: string | null;
}
