/**
 * Fantasy service — gameweeks.
 *
 * `bootstrap-static/` is a ~1.7 MB payload and this asks it one small question,
 * so anything reading it should be cached by the caller. It is not cached here:
 * see the note in `../client.ts`.
 */

import { getJson } from "../client";
import { bootstrapUrl } from "../endpoints";
import type { FplBootstrap, FplChip, FplEvent } from "../types";

export async function getBootstrap(): Promise<FplBootstrap> {
  return getJson<FplBootstrap>(bootstrapUrl());
}

/**
 * The gameweek to render a squad for.
 *
 * `is_current` is the gameweek whose deadline has passed — the last squad FPL
 * will actually serve. It stays set after the gameweek finishes and until the
 * next deadline, which is why it is the right anchor: in that window the FPL
 * site shows the user their *draft* for the next gameweek, and no public
 * endpoint exposes a draft. Asking for `is_next` there would 404.
 *
 * Falls back to `is_next` for exactly one case: before GW1's deadline, when
 * nothing is current yet. Picks will 404 for it, and the page renders the
 * pre-deadline state off the returned event's `deadline_time`.
 *
 * Returns null only if FPL serves a season with no events at all, which would
 * be a broken payload rather than a state worth modelling.
 */
export async function getCurrentGameweek(): Promise<FplEvent | null> {
  const boot = await getBootstrap();
  return (
    boot.events.find((e) => e.is_current) ??
    boot.events.find((e) => e.is_next) ??
    null
  );
}

/**
 * The chip catalogue as FPL states it.
 *
 * Prefer the `get_fpl_chips()` RPC (migration 0117) — it reads the same data
 * from our own nightly-ingested copy without a 1.7 MB fetch. This exists for
 * the case where the two disagree and you need to see the source.
 */
export async function getChipDefinitions(): Promise<FplChip[]> {
  const boot = await getBootstrap();
  return boot.chips;
}
