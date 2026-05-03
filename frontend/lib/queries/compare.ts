import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import type { CompareCandidate } from "@/types/player";
import type { PositionCategoryShort } from "@/lib/utils/position";

/**
 * Compare-flow query helpers.
 *
 * The compare page's full data fetch (profile + radar + event stats
 * for both players) is composed in the page itself via Promise.all
 * over the existing per-player query functions — no orchestrator
 * needed there.
 *
 * What lives in this file is the candidate-list query for the
 * compare-search modal: given a position bucket, return every player
 * in that bucket sorted by minutes desc. Used to:
 *
 *   1. Populate the modal's empty state (top 5 by minutes)
 *   2. Drive the type-ahead search (client-side filter on `name`)
 *
 * Backed by the dedicated `get_compare_candidates` RPC. Returns the
 * minimal shape the modal needs (slug + display chrome) without the
 * heavier per-stat columns from getSeasonScatter — keeps payload
 * small enough to ship to the client per page render.
 */

async function _getCompareCandidatesCached(
  positionCat?: PositionCategoryShort | null | "all",
): Promise<CompareCandidate[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_compare_candidates", {
    p_position_cat: (positionCat as string) === "all" ? null : positionCat,
  });

  if (error) throw new Error(`getCompareCandidates RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getCompareCandidates(
  positionCat?: PositionCategoryShort | null | "all",
): Promise<CompareCandidate[]> {
  return safeFallback(
    () => _getCompareCandidatesCached(positionCat),
    [],
    "getCompareCandidates",
  );
}
