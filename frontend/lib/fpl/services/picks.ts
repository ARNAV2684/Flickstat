/**
 * Fantasy service — picks.
 *
 * The squad a manager actually fielded in a gameweek: fifteen players, captain
 * and vice, bench order, and the chip (if any) that was active.
 */

import { FplApiError, getJson, type FplRequestOptions } from "../client";
import { managerPicksUrl } from "../endpoints";
import type { FplPick, FplPicksResponse } from "../types";

/**
 * Raw picks payload for one manager-gameweek.
 *
 * Throws `FplApiError` with `isNotFound` when the gameweek's deadline has not
 * passed. That is a timing fact rather than a failure, and the page renders a
 * "locks at <deadline>" state from it — see `getPicksOrNull`.
 */
export async function getPicks(
  managerId: number,
  gameweek: number,
  options?: FplRequestOptions,
): Promise<FplPicksResponse> {
  return getJson<FplPicksResponse>(managerPicksUrl(managerId, gameweek), options);
}

/**
 * Picks, or null when the gameweek is not yet locked.
 *
 * Collapses the ONE 404 that is a normal state into a null, and lets every
 * other failure through untouched. Two things it deliberately does not do:
 * swallow a network error (that must still surface, or a broken page renders
 * as an empty one), and swallow a 404 from a bad manager id (that comes from
 * `entry/{id}/`, a different call, and needs a different message).
 *
 * Use this when "no squad yet" is a state you render. Use `getPicks` when the
 * absence of a squad would itself be a bug.
 */
export async function getPicksOrNull(
  managerId: number,
  gameweek: number,
  options?: FplRequestOptions,
): Promise<FplPicksResponse | null> {
  try {
    return await getPicks(managerId, gameweek, options);
  } catch (e) {
    if (e instanceof FplApiError && e.isNotFound) return null;
    throw e;
  }
}

/**
 * The eleven who started, in FPL's own pitch order.
 *
 * Order is preserved rather than sorted by anything of ours: `position` IS the
 * order, and re-sorting would silently throw away the bench ordering that
 * decides who comes on first.
 */
export function startingEleven(payload: FplPicksResponse): FplPick[] {
  return payload.picks.filter((p) => p.position <= 11);
}

/** The four substitutes, in the order they would come on. */
export function bench(payload: FplPicksResponse): FplPick[] {
  return payload.picks.filter((p) => p.position > 11);
}

/**
 * Formation of the starting eleven, as `"4-4-2"`.
 *
 * Derived by counting `element_type` rather than read from a field, because
 * FPL does not send one. The goalkeeper is excluded — a formation is outfield
 * only, and "1-4-4-2" is not a thing anyone writes.
 *
 * Counting the XI (not all fifteen) is the whole point: the bench would turn
 * every squad into the same 2-5-5-3.
 */
export function formation(payload: FplPicksResponse): string {
  const xi = startingEleven(payload);
  const count = (type: number) => xi.filter((p) => p.element_type === type).length;
  return [count(2), count(3), count(4)].join("-");
}

/**
 * The captained pick, or null.
 *
 * Keyed on `multiplier >= 2` rather than `is_captain`. Under Triple Captain the
 * multiplier is 3, and if the captain does not play, FPL moves the armband to
 * the vice — after which the vice's multiplier is doubled while `is_captain`
 * still points at the original pick. The multiplier is what actually scored.
 */
export function captain(payload: FplPicksResponse): FplPick | null {
  return payload.picks.find((p) => p.multiplier >= 2) ?? null;
}
