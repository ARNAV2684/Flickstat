import { getSeasonScatter } from "./landing";
import type { SeasonScatterPlayer } from "@/types/player";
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
 * we know about in that bucket, sorted by minutes desc. Used to:
 *
 *   1. Populate the modal's empty state (top 5 by minutes)
 *   2. Drive the type-ahead search (client-side filter on `name`)
 */

/**
 * Get all players in a given position bucket, eligible to be picked
 * as a compare opponent.
 *
 * Reuses `getSeasonScatter(0)` so we get every player with a known
 * season position regardless of how many minutes they've played.
 * The compare flow shouldn't hide young / fringe players — users
 * explicitly want to compare them. The per-90 noise warning on the
 * page handles the small-sample caveat.
 */
export async function getCompareCandidates(
  positionCat: PositionCategoryShort,
): Promise<SeasonScatterPlayer[]> {
  const all = await getSeasonScatter(0);
  return all
    .filter((p) => p.position_cat === positionCat)
    .sort((a, b) => (b.minutes_us ?? 0) - (a.minutes_us ?? 0));
}
