/**
 * Fantasy service — the manager ("entry").
 *
 * Profile and season history. Neither needs a session cookie: `my-team/{id}/`
 * and `me/` do, and are deliberately not used anywhere in this package —
 * everything /fantasy/team shows is reachable without asking a user for their
 * FPL login.
 */

import { getJson, type FplRequestOptions } from "../client";
import {
  managerHistoryUrl,
  managerTransfersUrl,
  managerUrl,
} from "../endpoints";
import type {
  FplEntry,
  FplEntryHistory,
  FplEntryHistoryRow,
  FplTransfer,
} from "../types";

/**
 * The manager's profile — team name, overall points and rank.
 *
 * Throws `FplApiError` with `isNotFound` for an id that does not exist, which
 * is the cheapest way to validate a manager id: `saveFplManagerId` currently
 * accepts any 1–9 digit number, so a typo that happens to be a real entry
 * silently links somebody else's team.
 */
export async function getEntry(
  managerId: number,
  options?: FplRequestOptions,
): Promise<FplEntry> {
  return getJson<FplEntry>(managerUrl(managerId), options);
}

/**
 * Season history: one row per gameweek played, plus past seasons and the chips
 * already played.
 */
export async function getEntryHistory(
  managerId: number,
  options?: FplRequestOptions,
): Promise<FplEntryHistory> {
  return getJson<FplEntryHistory>(managerHistoryUrl(managerId), options);
}

/**
 * Every transfer made this season, across all gameweeks.
 *
 * Returned newest-first by FPL. Callers wanting one gameweek filter on `event`
 * rather than asking for a narrower endpoint — see `managerTransfersUrl` for
 * why the per-gameweek variant is unusable.
 *
 * An empty array is the correct, common answer: a manager who has made no
 * transfers all season, or one on a Wildcard week where FPL records the swaps
 * but the hit is nil. Absence of transfers is never an error.
 */
export async function getEntryTransfers(
  managerId: number,
  options?: FplRequestOptions,
): Promise<FplTransfer[]> {
  return getJson<FplTransfer[]>(managerTransfersUrl(managerId), options);
}

/**
 * How the squad's value moved across one gameweek, in tenths of a million.
 *
 * The signed number behind the ▲/▼ beside team value. Returns null when there
 * is no previous row to compare against — GW1, or a manager who joined late —
 * because showing `0` there would assert "unchanged", which we do not know.
 * The caller renders no arrow at all for null rather than a flat one.
 *
 * Takes the season's rows (`history.current[]`) rather than making a second
 * picks call: they already hold every gameweek's `value`, so the delta is a
 * subtraction rather than a round trip.
 */
export function valueDelta(
  rows: FplEntryHistoryRow[],
  gameweek: number,
): number | null {
  const current = rows.find((r) => r.event === gameweek);
  const previous = rows.find((r) => r.event === gameweek - 1);
  if (!current || !previous) return null;
  return current.value - previous.value;
}
