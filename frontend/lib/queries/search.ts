import "server-only";
import { supabase } from "@/lib/supabase/client";

export interface SearchResult {
  lens_player_id: string;
  name: string;
  normalized_name: string;
  position: string | null;
  photo_url: string | null;
  /** Transparent cutout (preferred in the UI, like the profile page). */
  cutout_url?: string | null;
  team_name: string | null;
  badge_url: string | null;
  overall_rating_ws: number | null;
  /** Canonical URL slug (WC search supplies the collision-aware slug). */
  slug?: string;
  /** Which pipeline this result is from — drives the link target. */
  source?: "wc" | "epl";
}

export interface TeamSearchResult {
  lens_team_id: string;
  name: string;
  normalized_name: string;
  badge_url: string | null;
  league: string | null;
  colour_primary: string | null;
}

export async function searchPlayers(query: string): Promise<SearchResult[]> {
  if (!query || query.trim().length < 3) return [];

  const { data, error } = await supabase.rpc("search_players", {
    query: query.trim(),
    lim: 20,
  });

  if (error) {
    console.error("searchPlayers error:", error);
    return [];
  }

  return data ?? [];
}

export async function searchTeams(query: string): Promise<TeamSearchResult[]> {
  if (!query || query.trim().length < 3) return [];

  const { data, error } = await supabase.rpc("search_teams", {
    query: query.trim(),
    lim: 10,
  });

  if (error) {
    console.error("searchTeams error:", error);
    return [];
  }

  return data ?? [];
}
