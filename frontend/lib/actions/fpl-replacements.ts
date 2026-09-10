"use server";

import { getProfile } from "@/lib/auth/dal";
import {
  findFplSquadPlayer,
  getFplReplacements,
  getFplSquad,
  type FplReplacements,
} from "@/lib/queries/fpl-team";
import { parseStretchStep } from "@/lib/utils/fpl-replacements";

/**
 * The replacement table, fetched for a selection that lives in React state.
 *
 * WHY THIS EXISTS AT ALL — the selection is deliberately NOT in the URL.
 *
 * `?sel=` used to carry it, which made the whole panel a server component and
 * cost nothing extra. It also made the selection part of the shareable link:
 * manager A picks Haaland, sends the URL to manager B, and B's page opens with
 * Haaland ringed on a pitch B never clicked. Two managers can own the same
 * player, so the id is perfectly valid in B's squad — it just isn't B's
 * choice. `gw` and `st` are properties of the VIEW and belong in the URL;
 * which of your own fifteen you are poking at is not, so it moved into
 * `FplSelectionProvider` and reaches the server through this action instead.
 *
 * THE MANAGER ID IS READ HERE, NEVER ACCEPTED FROM THE CALLER. A Server Action
 * is its own public endpoint — anything in the arguments is attacker-supplied.
 * `getProfile()` re-derives the id from the session on every call, so the worst
 * a forged request can do is ask about its own squad with a junk element id,
 * which falls out as `none` below.
 *
 * IT IS NOT AS EXPENSIVE AS IT LOOKS. `getFplSquad` is re-run rather than
 * threaded through, but every FPL call underneath it is behind `"use cache"`
 * keyed on (manager, gameweek) — the page has already warmed all of them by
 * the time anyone can click. What re-runs is the fifteen-item merge.
 */
export type FplReplacementsResult =
  /** A table to draw. */
  | { state: "ok"; replacements: FplReplacements }
  /**
   * Nothing to say: no manager linked, not one of the fifteen, or a stale id
   * from a gameweek whose squad was different. The section renders nothing —
   * the same treatment `?sel=banana` used to get.
   */
  | { state: "none" }
  /** In the squad, but our nightly ingest has never met him. Said in words. */
  | { state: "unknown_player" }
  /** FPL didn't answer, or the squad could not be read. */
  | { state: "unavailable" };

export async function loadFplReplacements({
  elementId,
  gameweek,
  stretchStep,
}: {
  elementId: number;
  /** The `gw` the page is showing, or null for the current one. */
  gameweek: number | null;
  /** The raw `st` param. Parsed here so the ladder has one owner. */
  stretchStep: string | undefined;
}): Promise<FplReplacementsResult> {
  if (!Number.isFinite(elementId)) return { state: "none" };

  const profile = await getProfile();
  const managerId = profile?.fpl_manager_id ?? null;
  if (!managerId) return { state: "none" };

  const result = await getFplSquad(
    managerId,
    gameweek !== null && Number.isFinite(gameweek) ? gameweek : undefined,
  );

  // Every non-`ok` squad state is already rendered by the page above this
  // section — repeating it under the pitch would say the same thing twice.
  if (result.state !== "ok") {
    return result.state === "unavailable"
      ? { state: "unavailable" }
      : { state: "none" };
  }

  const { squad } = result;
  const outgoing = findFplSquadPlayer(squad, elementId);
  if (!outgoing) return { state: "none" };

  // No position and no price, so there is no list to build. Distinguished from
  // "not in the squad" because this one deserves a sentence rather than
  // silence — see the section component.
  if (!outgoing.isKnown) return { state: "unknown_player" };

  const replacements = await getFplReplacements(
    squad,
    elementId,
    parseStretchStep(stretchStep),
  );

  return replacements
    ? { state: "ok", replacements }
    : { state: "unknown_player" };
}
