"use client";

import { parseGameweek } from "@/lib/utils/fpl-replacements";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { buyableInSuggestedOrder } from "@/lib/utils/fpl-suggest";
import { useAffordableBand } from "../replacements/affordable-cache";
import { useFplSelection } from "../replacements/selection-context";

/**
 * Everything a head-to-head card needs, from the selection and the shared
 * affordable band: the baseline row, the budget, the candidate, and the walk
 * "Next candidate" steps through.
 *
 * THE WALK IS EVERY BUYABLE PLAYER IN THE DEFAULT "SUGGESTED" ORDER — the same
 * list the desktop rail walks, so the workspace, the rail and the phone's
 * compare layer never disagree about who comes next. A candidate who is not
 * in it (an over-budget row compared from the table) sits at no position, and
 * "Next" goes to the top of the walk.
 *
 * Reads `?gw=`, so it must render inside a Suspense boundary.
 */
export function useCompareWalk() {
  const { selectedElementId, compare, setCompare } = useFplSelection();
  const searchParams = useSearchParams();
  const gameweek = parseGameweek(searchParams.get("gw"));
  const band = useAffordableBand(selectedElementId, gameweek);
  const ok = band !== null && band.state === "ok" ? band.data : null;

  const walk = useMemo<FplCandidate[]>(
    () =>
      ok && selectedElementId !== null
        ? buyableInSuggestedOrder(ok.band.rows, selectedElementId)
        : [],
    [ok, selectedElementId],
  );

  const index = compare
    ? walk.findIndex((r) => r.fpl_element_id === compare.fpl_element_id)
    : -1;
  const next =
    walk.length === 0 || (walk.length === 1 && index === 0)
      ? null
      : walk[(index + 1) % walk.length];

  return {
    /** The affordable band's payload, or null while loading or failed. */
    ok,
    compare,
    setCompare,
    /** The baseline row — your player, as a candidate row. */
    outgoing: ok?.outgoingRow ?? null,
    next,
    position:
      index >= 0 ? { index: index + 1, total: walk.length } : undefined,
  };
}
