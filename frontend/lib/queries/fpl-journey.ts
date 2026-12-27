import { getFplManagerMeta } from "@/lib/queries/fpl-team";
import { buildFplJourney, type FplJourney } from "@/lib/utils/fpl-journey";

export type FplJourneyResult =
  | { state: "ok"; journey: FplJourney }
  /** The linked id is not a real FPL team. Offer a relink. */
  | { state: "unknown_manager" }
  /** FPL did not answer in time. */
  | { state: "unavailable" };

/**
 * A manager's seasons and mini-leagues, for the account page.
 *
 * No cache of its own: `getFplManagerMeta` is cached and time-limited, and the
 * rest is arithmetic.
 */
export async function getFplJourney(
  managerId: number,
): Promise<FplJourneyResult> {
  const meta = await getFplManagerMeta(managerId);
  if (meta.state !== "ok") return meta;
  return { state: "ok", journey: buildFplJourney(meta.entry, meta.history) };
}
