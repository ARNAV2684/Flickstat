/**
 * Fantasy service — gameweeks.
 *
 * `bootstrap-static/` is a ~1.7 MB payload and this asks it one small question,
 * so anything reading it should be cached by the caller. It is not cached here:
 * see the note in `../client.ts`.
 */

import { getJson, type FplRequestOptions } from "../client";
import { bootstrapUrl } from "../endpoints";
import type { FplBootstrap, FplChip, FplEvent } from "../types";

export async function getBootstrap(
  options?: FplRequestOptions,
): Promise<FplBootstrap> {
  return getJson<FplBootstrap>(bootstrapUrl(), options);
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
  return pickCurrentEvent(await getEvents());
}

/**
 * Every gameweek in the season, in FPL's own order.
 *
 * For callers that need more than "which one is now" — a gameweek switcher
 * needs each event's name and the id of the last one, and deriving those from
 * `getCurrentGameweek()` alone is impossible. Same 1.7 MB bootstrap behind it,
 * so a caller wanting both this and the current event should take this one and
 * run `pickCurrentEvent` over it rather than making two calls.
 */
export async function getEvents(
  options?: FplRequestOptions,
): Promise<FplEvent[]> {
  const boot = await getBootstrap(options);
  return boot.events;
}

/**
 * The current-gameweek rule, factored out so it has exactly one definition.
 *
 * Split from `getCurrentGameweek` so a caller that already holds the event
 * list can apply the same `is_current` → `is_next` fallback without re-reading
 * bootstrap. Inlining the rule at such a call site is the bug this prevents:
 * two places deciding what "current" means, disagreeing in the one window
 * (before GW1's deadline) where the fallback is what makes the page work.
 */
export function pickCurrentEvent(events: FplEvent[]): FplEvent | null {
  return (
    events.find((e) => e.is_current) ?? events.find((e) => e.is_next) ?? null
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
