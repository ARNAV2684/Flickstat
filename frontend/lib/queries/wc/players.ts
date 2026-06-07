import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type { WcPlayerHonour } from "@/types/wc";

export interface WcPlayerExtras {
  /**
   * The player's authoritative WC squad nation (single, clean value from
   * `wc_players.nationality`). Unlike the EPL `players.nationality` — which
   * lists every Transfermarkt citizenship (~41% have 2+, e.g. "Brazil\n
   * Spain") and breaks single-country badge/colour lookups — this is always
   * one country and always matches a `wc_teams` / wc-groups.json key. Null
   * when the EPL player has no WC squad row.
   */
  nationality: string | null;
  /** Legend trophy cabinet (empty for non-legends). */
  honours: WcPlayerHonour[];
}

/**
 * World Cup 2026 — WC-specific extras for a player rendered on the
 * `/worldcup/player/[slug]` page: their authoritative WC nation and their
 * legend trophy cabinet (`wc_player_honours`).
 *
 * That page resolves players through the EPL `get_player_by_slug` RPC, so all
 * it holds is an EPL `lens_player_id`. The WC data lives in the isolated `wc_`
 * pipeline keyed by `lens_wc_player_id` — a different id space. We bridge the
 * two via the **shared Transfermarkt id** (both pipelines store the player's
 * `player_id_tm`), which is the stable, name-independent join:
 *
 *   players ──player_external_ids(tm)──▶ player_id_tm
 *           ──wc_player_external_ids(tm)──▶ lens_wc_player_id
 *           ──wc_players / wc_player_honours──▶ nation + trophy rows
 *
 * Honours are legend-only (48 players); a non-legend — or any EPL player
 * without a WC squad row — returns `{ nationality: null, honours: [] }`.
 * Reads `wc_` tables directly via the anon key; folds cleanly into a
 * `get_wc_player_extras` RPC later. Static pre-tournament → cacheLife("max").
 */
async function _getWcPlayerExtrasCached(
  lensPlayerId: string,
): Promise<WcPlayerExtras> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-player-${lensPlayerId}`);

  const empty: WcPlayerExtras = { nationality: null, honours: [] };

  // 1. EPL player → Transfermarkt id.
  const { data: tmRows, error: tmErr } = await supabase
    .from("player_external_ids")
    .select("external_id")
    .eq("lens_player_id", lensPlayerId)
    .eq("provider", "transfermarkt")
    .limit(1);
  if (tmErr)
    throw new Error(`getWcPlayerExtras tm-id select failed: ${tmErr.message}`);
  const tmId = tmRows?.[0]?.external_id;
  if (!tmId) return empty;

  // 2. Transfermarkt id → WC player id.
  const { data: wcRows, error: wcErr } = await supabase
    .from("wc_player_external_ids")
    .select("lens_wc_player_id")
    .eq("provider", "transfermarkt")
    .eq("external_id", tmId)
    .limit(1);
  if (wcErr)
    throw new Error(`getWcPlayerExtras wc-id select failed: ${wcErr.message}`);
  const lensWcPlayerId = wcRows?.[0]?.lens_wc_player_id;
  if (!lensWcPlayerId) return empty;

  // 3. WC player id → WC nation + trophy cabinet (parallel).
  const [playerRes, honoursRes] = await Promise.all([
    supabase
      .from("wc_players")
      .select("nationality")
      .eq("lens_wc_player_id", lensWcPlayerId)
      .is("deleted_at", null)
      .limit(1),
    supabase
      .from("wc_player_honours")
      .select("honour, category, times_won, teams, seasons, trophy_url")
      .eq("lens_wc_player_id", lensWcPlayerId)
      .order("times_won", { ascending: false }),
  ]);

  if (playerRes.error)
    throw new Error(
      `getWcPlayerExtras nation select failed: ${playerRes.error.message}`,
    );
  if (honoursRes.error)
    throw new Error(
      `getWcPlayerExtras honours select failed: ${honoursRes.error.message}`,
    );

  return {
    nationality: playerRes.data?.[0]?.nationality ?? null,
    honours: (honoursRes.data ?? []) as WcPlayerHonour[],
  };
}

export async function getWcPlayerExtras(
  lensPlayerId: string,
): Promise<WcPlayerExtras> {
  return safeFallback(
    () => _getWcPlayerExtrasCached(lensPlayerId),
    { nationality: null, honours: [] },
    "getWcPlayerExtras",
  );
}
