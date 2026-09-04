import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import { getLiveCompetitions } from "./competitions";
import type { CompareCandidate, PooledCompareCandidate } from "@/types/player";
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
  positionCat: PositionCategoryShort | null | "all" | undefined,
  competitionCode: string,
): Promise<CompareCandidate[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_compare_candidates", {
    p_position_cat: (positionCat as string) === "all" ? null : positionCat,
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getCompareCandidates RPC failed: ${error.message}`);
  return data ?? [];
}

/**
 * Players offered in the compare modal, for ONE competition.
 *
 * competitionCode is required rather than defaulted. The RPC has always taken
 * it and has always defaulted it to 'EPL'; this function simply never passed
 * one, so opening Compare on a La Liga player's page offered a list of
 * Premier League players and there was no way to reach Pedri from Bellingham.
 *
 * Making the argument mandatory is the point — a default here is what let the
 * omission go unnoticed, and it is the same shape as the bug that had every
 * La Liga team page rendering the Premier League table.
 */
export async function getCompareCandidates(
  positionCat: PositionCategoryShort | null | "all" | undefined,
  competitionCode: string,
): Promise<CompareCandidate[]> {
  return safeFallback(
    () => _getCompareCandidatesCached(positionCat, competitionCode),
    [],
    "getCompareCandidates",
  );
}

/**
 * Every candidate across every league we hold data for, the current
 * player's own league first.
 *
 * Cross-league comparison is allowed (the compare route has no competition
 * guard, the same way it has no position guard), but until this existed
 * there was no way to *reach* it — the modal only ever offered one league,
 * so Pedri vs Foden was a URL you had to hand-type.
 *
 * Built from getLiveCompetitions() rather than a hardcoded EPL/LALIGA pair
 * so a league joins the pool the moment its first scrape lands — `has_data`
 * is derived in SQL, not a flag anyone has to remember to flip.
 *
 * Restricted to domestic leagues: a continental competition's players are
 * the same people as their league's, so including one would list them
 * twice under two headers.
 *
 * Own league first because the modal's empty state shows the top of this
 * list, and "who should I compare this player to" almost always means
 * someone he actually plays against.
 */
export async function getCompareCandidatePool(
  ownCompetitionCode: string,
): Promise<PooledCompareCandidate[]> {
  const leagues = (await getLiveCompetitions()).filter(
    (c) => c.kind === "domestic_league",
  );

  // Own league first, remaining leagues in their display order.
  const ordered = [
    ...leagues.filter((c) => c.code === ownCompetitionCode),
    ...leagues.filter((c) => c.code !== ownCompetitionCode),
  ];

  // All in flight together. Each is a "use cache" read keyed by
  // competition, so leagues shared across player pages cost one fetch.
  const perLeague = await Promise.all(
    ordered.map((c) => getCompareCandidates(null, c.code)),
  );

  return ordered.flatMap((c, i) =>
    perLeague[i].map((cand) => ({
      ...cand,
      competition_code: c.code,
      competition_name: c.name,
    })),
  );
}
