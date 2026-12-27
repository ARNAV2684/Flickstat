"use client";

import { parseGameweek } from "@/lib/utils/fpl-replacements";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { buyableInSuggestedOrder } from "@/lib/utils/fpl-suggest";
import { useAffordableBand } from "../replacements/affordable-cache";
import {
  compareSubject,
  useCompareList,
  useFplSelection,
} from "../replacements/selection-context";

/**
 * Who "Next candidate" goes to, and the "3 of 12" beside it.
 *
 * IT WALKS THE LIST HE WAS CHOSEN FROM. Picked from the replacement list, that
 * is the list exactly as the reader has it: one club, a search, an order, so
 * filtering to Man City and pressing Next stays at Man City. Picked from
 * "Suggested in", or when the filters match nobody, it is every buyable player
 * in the default "Suggested" order.
 *
 * A candidate who is not in the list (chosen, then filtered out) sits at no
 * position, and "Next" goes to the top.
 *
 * ONE HOOK FOR THE RAIL AND THE PHONE, so the two never disagree about who
 * comes next. Reads `?gw=`, so it must render inside a Suspense boundary.
 */
export function useNextCandidate(
  /** The affordable band's rows, for the default walk. */
  bandRows: FplCandidate[] | null,
  candidate: FplCandidate | null,
): {
  next: FplCandidate | null;
  position?: { index: number; total: number };
} {
  const { selectedElementId } = useFplSelection();
  const gameweek = parseGameweek(useSearchParams().get("gw"));
  const list = useCompareList();

  const chosenFrom =
    list !== null &&
    list.rows.length > 0 &&
    list.subject === compareSubject(selectedElementId, gameweek)
      ? list.rows
      : null;
  const walk = useMemo(
    () =>
      chosenFrom ??
      (bandRows && selectedElementId !== null
        ? buyableInSuggestedOrder(bandRows, selectedElementId)
        : []),
    [chosenFrom, bandRows, selectedElementId],
  );

  const index = candidate
    ? walk.findIndex((r) => r.fpl_element_id === candidate.fpl_element_id)
    : -1;
  return {
    next:
      walk.length === 0 || (walk.length === 1 && index === 0)
        ? null
        : walk[(index + 1) % walk.length],
    position:
      index >= 0 ? { index: index + 1, total: walk.length } : undefined,
  };
}

/**
 * Everything the phone's head-to-head layer needs, from the selection and the
 * shared affordable band: the baseline row, the budget, the candidate, and the
 * walk above.
 */
export function useCompareWalk() {
  const { selectedElementId, compare, setCompare } = useFplSelection();
  const gameweek = parseGameweek(useSearchParams().get("gw"));
  const band = useAffordableBand(selectedElementId, gameweek);
  const ok = band !== null && band.state === "ok" ? band.data : null;
  const { next, position } = useNextCandidate(ok?.band.rows ?? null, compare);

  return {
    /** The affordable band's payload, or null while loading or failed. */
    ok,
    compare,
    setCompare,
    /** The baseline row — your player, as a candidate row. */
    outgoing: ok?.outgoingRow ?? null,
    next,
    position,
  };
}
