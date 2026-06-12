import { supabase } from "@/lib/supabase/client";
import type { SearchResult } from "@/lib/queries/search";
import type { WcFixtureRow } from "@/types/wc";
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

export type WcTeamSearchResult = {
  lens_wc_team_id: string;
  country_name: string;
  normalized_name: string;
  badge_url: string | null;
  colour_primary: string | null;
  fifa_code: string | null;
};

/**
 * World Cup 2026 — nation search over the 48 teams (`wc_teams`). Matches on
 * country name or FIFA code ("BRA"). Uncached (user-driven query), like
 * searchWcPlayers. Cards link to /worldcup/team/[slug] (slug = normalized_name
 * with spaces→hyphens, via wcTeamHref).
 */
export async function searchWcTeams(query: string): Promise<WcTeamSearchResult[]> {
  if (!query || query.trim().length < 2) return [];
  const q = query.trim().replace(/[%,()]/g, "");
  if (!q) return [];

  const { data, error } = await supabase
    .from("wc_teams")
    .select("lens_wc_team_id, country_name, normalized_name, badge_url, colour_primary, fifa_code")
    .or(`country_name.ilike.%${q}%,fifa_code.ilike.%${q}%`)
    .order("country_name", { ascending: true })
    .limit(15);

  if (error) {
    console.error("searchWcTeams error:", error);
    return [];
  }
  return (data ?? []) as WcTeamSearchResult[];
}

type WcTeamLite = {
  lens_wc_team_id: string;
  country_name: string;
  normalized_name: string;
  badge_url: string | null;
  colour_primary: string | null;
  fifa_code: string | null;
};

function _toFixtureRow(
  row: {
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
  },
  byId: Map<string, WcTeamLite>,
): WcFixtureRow {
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

const _MATCH_COLS =
  "match_no, kickoff_utc, status, stage, stadium, home_score, away_score, home_team_id, away_team_id, home_slot_label, away_slot_label";

/**
 * World Cup 2026 — match search (`wc_matches`). Matches a query against either
 * nation (e.g. "Brazil", "BRA" — resolved to team ids first) or the stage
 * ("Final", "semi"). Returns fixtures in the shared WcFixtureRow shape so they
 * render with the same row UI as the hub; cards link to /worldcup/match/[no].
 * Uncached (user-driven query).
 */
export async function searchWcMatches(query: string): Promise<WcFixtureRow[]> {
  if (!query || query.trim().length < 2) return [];
  const q = query.trim().replace(/[%,()]/g, "");
  if (!q) return [];

  // Nations matching the query → their ids feed the match filter.
  const { data: matchedTeams } = await supabase
    .from("wc_teams")
    .select("lens_wc_team_id")
    .or(`country_name.ilike.%${q}%,fifa_code.ilike.%${q}%`)
    .limit(12);
  const teamIds = (matchedTeams ?? []).map((t) => t.lens_wc_team_id);

  // Match on stage always; on either side's team when a nation matched.
  const orParts = [`stage.ilike.%${q}%`];
  if (teamIds.length) {
    const list = `(${teamIds.join(",")})`;
    orParts.push(`home_team_id.in.${list}`, `away_team_id.in.${list}`);
  }

  const { data: rows, error } = await supabase
    .from("wc_matches")
    .select(_MATCH_COLS)
    .or(orParts.join(","))
    .order("match_no", { ascending: true })
    .limit(20);

  if (error) {
    console.error("searchWcMatches error:", error);
    return [];
  }
  const matchRows = rows ?? [];
  if (matchRows.length === 0) return [];

  // Resolve every team referenced by the result set (opponents included).
  const ids = [
    ...new Set(
      matchRows.flatMap((r) => [r.home_team_id, r.away_team_id]).filter(Boolean) as string[],
    ),
  ];
  const { data: allTeams } = ids.length
    ? await supabase
        .from("wc_teams")
        .select("lens_wc_team_id, country_name, normalized_name, badge_url, colour_primary, fifa_code")
        .in("lens_wc_team_id", ids)
    : { data: [] };
  const byId = new Map((allTeams ?? []).map((t) => [t.lens_wc_team_id, t as WcTeamLite]));

  return matchRows.map((r) => _toFixtureRow(r, byId));
}
