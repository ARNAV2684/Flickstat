import type { FplCandidate } from "@/lib/queries/fpl-team";
import { better, fplStat, type FplStat } from "../replacements/stats";

/**
 * Your player against one candidate: the six numbers that are counted, and the
 * sentence that sums them up.
 *
 * ONE DEFINITION FOR EVERY SURFACE. The rail's card, the phone's compare layer
 * and the replacements workspace all say "ahead on 4 of 6", and they must never
 * disagree about which six.
 *
 * FACTS, NOT A VERDICT. A tally, with the money stated beside it rather than
 * folded in: whether £0.4m is worth one fewer bonus point is the manager's
 * call. A stat either side has no number for is left out of the count.
 */

export interface HeadToHeadMetric {
  stat: FplStat;
  /** Longer than the registry's where the card has the room to explain. */
  label: string;
  /** Bar length for a value. Defaults to the value itself. */
  magnitude?: (value: number) => number;
}

export const HEAD_TO_HEAD: HeadToHeadMetric[] = [
  { stat: fplStat("total_points"), label: "Total points" },
  { stat: fplStat("form"), label: "Form" },
  { stat: fplStat("points_per_game"), label: "Points per game" },
  { stat: fplStat("bonus"), label: "Bonus" },
  { stat: fplStat("net_transfers_event"), label: "Net transfers, this GW" },
  {
    stat: fplStat("fixture_avg"),
    label: "Fixtures, next 5 · avg difficulty",
    // 1 is the kindest fixture, so ease (6 − d) is what the bar measures.
    magnitude: (v) => 6 - v,
  },
];

/** The stats the head-to-head already shows, for a list that follows it. */
export const HEAD_TO_HEAD_KEYS: ReadonlySet<string> = new Set(
  HEAD_TO_HEAD.map((m) => m.stat.key),
);

export function headToHead(outgoing: FplCandidate, candidate: FplCandidate) {
  const rows = HEAD_TO_HEAD.map((metric) => {
    const a = metric.stat.value(outgoing);
    const b = metric.stat.value(candidate);
    return { metric, a, b, ahead: better(metric.stat, a, b) };
  });
  return {
    rows,
    /** How many of the six the candidate is ahead on. */
    ahead: rows.filter((r) => r.ahead === "b").length,
    /** How many could be compared at all. */
    counted: rows.filter((r) => r.a !== null && r.b !== null).length,
    price: priceDifference(outgoing, candidate),
  };
}

/** "saves £3.0m", "costs £0.4m more", "same price". In tenths, so exact. */
function priceDifference(outgoing: FplCandidate, candidate: FplCandidate): string {
  const diff =
    (Math.round(candidate.price * 10) - Math.round(outgoing.price * 10)) / 10;
  if (diff === 0) return "same price";
  return diff > 0
    ? `costs £${diff.toFixed(1)}m more`
    : `saves £${(-diff).toFixed(1)}m`;
}

/** Null when we hold no profile for one of the two: nothing to link to. */
export function compareHref(
  outgoing: FplCandidate,
  candidate: FplCandidate,
): string | null {
  return outgoing.slug && candidate.slug
    ? `/compare/${outgoing.slug}/${candidate.slug}`
    : null;
}

/** Where FPL's own transfer screen lives. Outbound, plain, never an edit. */
export const FPL_TRANSFERS_URL = "https://fantasy.premierleague.com/transfers";
