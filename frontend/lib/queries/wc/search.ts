import { supabase } from "@/lib/supabase/client";
import type { SearchResult } from "@/lib/queries/search";
import { getWcPlayerSlugMap } from "@/lib/queries/wc/players";

/**
 * World Cup 2026 — player search over the 48 finalised squads (`wc_players`).
 *
 * Drop-in replacement for the EPL `searchPlayers` (same `SearchResult` shape)
 * so the search page renders unchanged while pointing at the WC pipeline.
 * Reads the `wc_` tables directly via the anon key (every wc_ table is
 * anon-read), like the rest of `lib/queries/wc/*`. Unlike the hub queries this
 * is NOT cached — the query string is user-driven and unbounded, so caching
 * would just poison memory; mirrors how the EPL search RPC ran uncached.
 *
 * The card's "team" slot shows the player's WC nation (`wc_teams.country_name`
 * + nation badge). `overall_rating_ws` has no WC equivalent → null.
 * Folds into a `search_wc_players` RPC later (see FRONTEND_HANDOFF §5).
 */
export async function searchWcPlayers(query: string): Promise<SearchResult[]> {
  if (!query || query.trim().length < 3) return [];

  const q = query.trim();

  // Finals only — cut players are soft-deleted (filter deleted_at IS NULL).
  const { data, error } = await supabase
    .from("wc_players")
    .select(
      "lens_wc_player_id, full_name, normalized_name, position, photo_url, cutout_url, lens_wc_team_id",
    )
    .is("deleted_at", null)
    .ilike("full_name", `%${q}%`)
    .order("is_legend", { ascending: false })
    .limit(20);

  if (error) {
    console.error("searchWcPlayers error:", error);
    return [];
  }

  const rows = data ?? [];
  if (rows.length === 0) return [];

  // Resolve each player's WC nation (badge + display name) and the canonical
  // collision-aware slug map (so links match the player page's slugs exactly).
  const teamIds = [...new Set(rows.map((r) => r.lens_wc_team_id).filter(Boolean))];
  const [teamsRes, slugMap] = await Promise.all([
    teamIds.length
      ? supabase
          .from("wc_teams")
          .select("lens_wc_team_id, country_name, badge_url")
          .in("lens_wc_team_id", teamIds)
      : Promise.resolve({ data: [], error: null }),
    getWcPlayerSlugMap(),
  ]);

  if (teamsRes.error) {
    console.error("searchWcPlayers teams error:", teamsRes.error);
  }

  const teamById = new Map((teamsRes.data ?? []).map((t) => [t.lens_wc_team_id, t]));

  return rows.map((r) => {
    const team = teamById.get(r.lens_wc_team_id);
    return {
      lens_player_id: r.lens_wc_player_id,
      name: r.full_name,
      // Real normalized_name (not full_name) so duals can be de-duped against
      // EPL results by a comparable key.
      normalized_name: r.normalized_name,
      position: r.position,
      photo_url: r.photo_url,
      cutout_url: r.cutout_url,
      team_name: team?.country_name ?? null,
      badge_url: team?.badge_url ?? null,
      overall_rating_ws: null,
      slug: slugMap[r.lens_wc_player_id],
      source: "wc",
    } satisfies SearchResult;
  });
}
