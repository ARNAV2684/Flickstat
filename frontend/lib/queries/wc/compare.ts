import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import { getWcPlayerSlugMap } from "@/lib/queries/wc/players";
import type { PositionCategory } from "@/types/player";

/**
 * World Cup 2026 — compare-candidate list for the head-to-head radar picker.
 *
 * Sourced from `mv_wc_player_radar` (migration 0025/0026, granted anon-read in
 * 0027): the players in a position bucket who clear the minutes floor — i.e.
 * exactly the players whose compare radar will actually render. Same-bucket only,
 * so both polygons share one position-peer baseline (fair comparison). Joined to
 * `wc_players` / `wc_teams` for the card, and to the collision-safe slug map so
 * links match the player page. Cached + tagged so the live pipeline refreshes the
 * pool each run.
 */

export interface WcCompareCandidate {
  lens_wc_player_id: string;
  name: string;
  slug: string;
  position: string | null;
  photo_url: string | null;
  team_name: string | null;
  badge_url: string | null;
  colour_primary: string | null;
  minutes: number;
  apps: number;
}

async function _getWcCompareCandidatesCached(
  posCat: PositionCategory,
): Promise<WcCompareCandidate[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-player", "wc-player-radar");

  const { data: pool, error } = await supabase
    .from("mv_wc_player_radar")
    .select("lens_wc_player_id, minutes, apps")
    .eq("pos_cat", posCat)
    .order("minutes", { ascending: false });
  if (error) throw new Error(`getWcCompareCandidates pool failed: ${error.message}`);

  const rows = pool ?? [];
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.lens_wc_player_id);
  const [playersRes, slugMap] = await Promise.all([
    supabase
      .from("wc_players")
      .select("lens_wc_player_id, full_name, position, photo_url, lens_wc_team_id")
      .in("lens_wc_player_id", ids),
    getWcPlayerSlugMap(),
  ]);
  if (playersRes.error) throw new Error(`getWcCompareCandidates players failed: ${playersRes.error.message}`);
  const players = new Map((playersRes.data ?? []).map((p) => [p.lens_wc_player_id, p]));

  const teamIds = [
    ...new Set((playersRes.data ?? []).map((p) => p.lens_wc_team_id).filter(Boolean)),
  ];
  const teamsRes = teamIds.length
    ? await supabase
        .from("wc_teams")
        .select("lens_wc_team_id, country_name, badge_url, colour_primary")
        .in("lens_wc_team_id", teamIds)
    : { data: [], error: null };
  const teams = new Map((teamsRes.data ?? []).map((t) => [t.lens_wc_team_id, t]));

  return rows
    .map((r): WcCompareCandidate => {
      const p = players.get(r.lens_wc_player_id);
      const t = p?.lens_wc_team_id ? teams.get(p.lens_wc_team_id) : null;
      return {
        lens_wc_player_id: r.lens_wc_player_id,
        name: p?.full_name ?? "",
        slug: slugMap[r.lens_wc_player_id] ?? "",
        position: p?.position ?? null,
        photo_url: p?.photo_url ?? null,
        team_name: t?.country_name ?? null,
        badge_url: t?.badge_url ?? null,
        colour_primary: t?.colour_primary ?? null,
        minutes: r.minutes,
        apps: r.apps,
      };
    })
    .filter((c) => c.name && c.slug);
}

export async function getWcCompareCandidates(
  posCat: PositionCategory,
): Promise<WcCompareCandidate[]> {
  return safeFallback(
    () => _getWcCompareCandidatesCached(posCat),
    [],
    "getWcCompareCandidates",
  );
}
