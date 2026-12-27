import type { FplCandidate } from "@/lib/queries/fpl-team";
import {
  DEFAULT_REPLACEMENT_SORT,
  type ReplacementSort,
} from "@/lib/utils/fpl-replacements";
import { compareSuggestedOrder } from "@/lib/utils/fpl-suggest";
import { findStat, fplStat, type FplStat } from "./stats";

/**
 * THE DEFAULT ORDER IS "SUGGESTED", AND IT IS NOT A STAT.
 *
 * Everyone in the position is listed, never only the top few: the "Suggested
 * in" picks first (`lib/utils/fpl-suggest.ts`), then everyone else who can be
 * bought, then those who cannot. Choosing a stat orders the whole list by it
 * and drops the grouping. The score behind "Suggested" is never shown.
 */
export const SUGGESTED_SORT: ReplacementSort = {
  key: "suggested",
  direction: "desc",
};

export function isSuggestedSort(sort: ReplacementSort): boolean {
  return sort.key === SUGGESTED_SORT.key;
}

/**
 * The useful end first: the cheapest price, the best form. Not the same as
 * "descending", which is why the arrow in the header shows the real direction.
 */
export function bestFirst(stat: FplStat): ReplacementSort {
  return { key: stat.key, direction: stat.lowerIsBetter ? "asc" : "desc" };
}

/**
 * The whole list, ordered in memory.
 *
 * A MISSING NUMBER SORTS LAST IN BOTH DIRECTIONS: a player with no xG recorded
 * must never top an xG sort. Ties go to total points, then the cheaper, then
 * the name, so the order is total and the "Show more" boundary never moves
 * between two renders.
 */
export function sortReplacements(
  rows: readonly FplCandidate[],
  sort: ReplacementSort,
  budget: number,
): FplCandidate[] {
  const tieBreak = (a: FplCandidate, b: FplCandidate) =>
    (b.total_points ?? 0) - (a.total_points ?? 0) ||
    a.price - b.price ||
    a.web_name.localeCompare(b.web_name);

  if (isSuggestedSort(sort)) {
    return [...rows].sort(
      (a, b) => compareSuggestedOrder(a, b, budget) || tieBreak(a, b),
    );
  }

  const stat = findStat(sort.key) ?? fplStat(DEFAULT_REPLACEMENT_SORT.key);
  const sign = sort.direction === "asc" ? 1 : -1;
  // Each value read once, not once per comparison: some walk a fixture run or
  // a 38-point series, and a sort compares n·log n times.
  return rows
    .map((row) => ({ row, value: stat.value(row) }))
    .sort((x, y) => {
      if (x.value !== y.value) {
        if (x.value === null) return 1;
        if (y.value === null) return -1;
        return (x.value - y.value) * sign;
      }
      return tieBreak(x.row, y.row);
    })
    .map((x) => x.row);
}
