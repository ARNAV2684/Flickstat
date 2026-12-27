import type { FplCandidate } from "@/lib/queries/fpl-team";
import { meanDifficulty, netMovement } from "@/lib/utils/fpl-stats";
import { formatNetTransfers, netTransfers } from "@/lib/utils/fpl-suggest";

/**
 * EVERY STAT THE REPLACEMENTS VIEW CAN SHOW OR SORT BY, once.
 *
 * Four things read this list and none of them keeps its own copy: the list's
 * columns and sort menu (`replacement-list.tsx`, `workspace-toolbar.tsx`), the
 * phone's table (`replacement-table.tsx`), the comparison
 * (`compare/stat-columns.tsx`) and the six numbers of the head-to-head
 * (`compare/head-to-head.ts`). Adding a stat is one entry here; it then appears
 * in the menu and the table, and in the comparison once `stat-columns.tsx`
 * names its key.
 *
 * NUMBERS ONLY. A stat is a value and a way to print it, so the same entry can
 * be sorted, compared and drawn. The two trend lines are the exception: they
 * are drawings, and `stat-columns.tsx` places them.
 */

export type StatGroup =
  | "returns"
  | "minutes"
  | "underlying"
  | "ict"
  | "fixtures"
  | "price"
  | "defence"
  | "discipline";

/**
 * The order of the sort menu and the phone table's columns. The comparison
 * follows it too, but for Discipline (see `stat-columns.tsx`).
 */
export const STAT_GROUPS: { key: StatGroup; label: string }[] = [
  { key: "returns", label: "Returns" },
  { key: "minutes", label: "Minutes" },
  { key: "underlying", label: "Underlying" },
  { key: "ict", label: "ICT" },
  { key: "fixtures", label: "Fixtures" },
  { key: "price", label: "Price and ownership" },
  { key: "defence", label: "Defence" },
  { key: "discipline", label: "Discipline" },
];

export interface FplStat {
  key: string;
  /** In full, for the comparison and the sort menu. */
  label: string;
  /** For a column header about 56px wide. */
  short: string;
  group: StatGroup;
  /** Null when there is no number. It sorts last and is never compared. */
  value: (row: FplCandidate) => number | null;
  format: (value: number) => string;
  /** Which end sorts first, and which of two values is ahead. */
  lowerIsBetter?: boolean;
  /**
   * Has an order but no better end. A price that rose or an ownership of 40%
   * is a fact about a player, not a point for him, so neither side is marked.
   */
  neutral?: boolean;
}

/** PostgREST hands `numeric` over as a string often enough to guard here. */
function num(value: number | string | null | undefined): number | null {
  if (value == null) return null;
  const n = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(n) ? n : null;
}

const whole = (v: number) => v.toLocaleString("en-GB");
/** Four digits have no room for a decimal, or a use for one. */
const dp1 = (v: number) => (v >= 1000 ? whole(Math.round(v)) : v.toFixed(1));
const dp2 = (v: number) => v.toFixed(2);
/** 138123 → "138k". `formatNetTransfers` without its sign. */
const compact = (v: number) => formatNetTransfers(v).replace(/^[+−]/, "");
const signed = (v: number) =>
  `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}`;

/** His first three gameweeks after the one being viewed; a double has both. */
export function nextThree(row: Pick<FplCandidate, "fixtures">) {
  const events = [...new Set(row.fixtures.map((f) => f.eventId))].slice(0, 3);
  return row.fixtures.filter((f) => events.includes(f.eventId));
}

export const FPL_STATS: FplStat[] = [
  // ── Returns ──
  {
    key: "total_points",
    label: "Total points",
    short: "Pts",
    group: "returns",
    value: (r) => num(r.total_points),
    format: whole,
  },
  {
    key: "form",
    label: "Form",
    short: "Form",
    group: "returns",
    value: (r) => num(r.form),
    format: dp1,
  },
  {
    key: "points_per_game",
    label: "Points per game",
    short: "PPG",
    group: "returns",
    value: (r) => num(r.points_per_game),
    format: dp1,
  },
  {
    key: "points_last3",
    label: "Points, last 3 GWs",
    short: "Last 3",
    group: "returns",
    value: (r) => num(r.points_last3),
    format: whole,
  },
  {
    // Null before the first kick-off or while FPL's live feed is down, never a
    // misleading 0. See `FplCandidate.gw_points`.
    key: "gw_points",
    label: "Points, this GW",
    short: "GW",
    group: "returns",
    value: (r) => num(r.gw_points),
    format: whole,
  },
  {
    key: "points_per_million",
    label: "Points per £m",
    short: "Pts/£m",
    group: "returns",
    value: (r) => (r.price > 0 ? r.total_points / r.price : null),
    format: dp1,
  },
  {
    key: "goals",
    label: "Goals",
    short: "Goals",
    group: "returns",
    value: (r) => num(r.goals),
    format: whole,
  },
  {
    key: "assists",
    label: "Assists",
    short: "Assists",
    group: "returns",
    value: (r) => num(r.assists),
    format: whole,
  },
  {
    key: "bonus",
    label: "Bonus points",
    short: "Bonus",
    group: "returns",
    value: (r) => num(r.bonus),
    format: whole,
  },
  {
    key: "bps",
    label: "Bonus score (BPS)",
    short: "BPS",
    group: "returns",
    value: (r) => num(r.bps),
    format: whole,
  },

  // ── Minutes ──
  {
    key: "minutes",
    label: "Minutes",
    short: "Mins",
    group: "minutes",
    value: (r) => num(r.minutes),
    format: whole,
  },
  {
    key: "starts",
    label: "Starts",
    short: "Starts",
    group: "minutes",
    value: (r) => num(r.starts),
    format: whole,
  },

  // ── Underlying ──
  {
    key: "expected_goals",
    label: "Expected goals",
    short: "xG",
    group: "underlying",
    value: (r) => num(r.expected_goals),
    format: dp2,
  },
  {
    key: "expected_assists",
    label: "Expected assists",
    short: "xA",
    group: "underlying",
    value: (r) => num(r.expected_assists),
    format: dp2,
  },
  {
    key: "expected_goal_involvements",
    label: "xG plus xA",
    short: "xGI",
    group: "underlying",
    value: (r) => num(r.expected_goal_involvements),
    format: dp2,
  },
  {
    key: "expected_goals_conceded",
    label: "xG conceded",
    short: "xGC",
    group: "underlying",
    value: (r) => num(r.expected_goals_conceded),
    format: dp2,
    lowerIsBetter: true,
  },

  // ── ICT ──
  {
    key: "influence",
    label: "Influence",
    short: "Infl",
    group: "ict",
    value: (r) => num(r.influence),
    format: dp1,
  },
  {
    key: "creativity",
    label: "Creativity",
    short: "Creat",
    group: "ict",
    value: (r) => num(r.creativity),
    format: dp1,
  },
  {
    key: "threat",
    label: "Threat",
    short: "Threat",
    group: "ict",
    value: (r) => num(r.threat),
    format: dp1,
  },
  {
    key: "ict_index",
    label: "ICT index",
    short: "ICT",
    group: "ict",
    value: (r) => num(r.ict_index),
    format: dp1,
  },

  // ── Fixtures ──
  {
    // What the list's "Next 3" pills are sorted by: the same three gameweeks
    // they draw, so the order never contradicts the cells.
    key: "fixtures_next3",
    label: "Difficulty, next 3",
    short: "Next 3",
    group: "fixtures",
    value: (r) => meanDifficulty(nextThree(r)),
    format: dp1,
    lowerIsBetter: true,
  },
  {
    key: "fixture_avg",
    label: "Difficulty, next 5",
    short: "Next 5",
    group: "fixtures",
    value: (r) => meanDifficulty(r.fixtures),
    format: dp1,
    lowerIsBetter: true,
  },

  // ── Price and ownership ──
  {
    // Neutral, though cheapest sorts first: the saving is stated in the
    // head-to-head, and an arrow beside a price reads as a price change.
    key: "price",
    label: "Price",
    short: "£m",
    group: "price",
    value: (r) => num(r.price),
    format: dp1,
    lowerIsBetter: true,
    neutral: true,
  },
  {
    key: "cost_change_event",
    label: "Change this GW",
    short: "£ GW",
    group: "price",
    value: (r) => num(r.cost_change_event),
    format: signed,
    neutral: true,
  },
  {
    key: "cost_change_start",
    label: "Change this season",
    short: "£ +/−",
    group: "price",
    value: (r) => num(r.cost_change_start),
    format: signed,
    neutral: true,
  },
  {
    key: "ownership",
    label: "Owned by",
    short: "Own %",
    group: "price",
    value: (r) => num(r.ownership),
    format: (v) => `${v.toFixed(1)}%`,
    neutral: true,
  },
  {
    key: "ownership_trend",
    label: "Owners gained this season",
    short: "Owners",
    group: "price",
    value: (r) => netMovement(r.ownership_series),
    format: formatNetTransfers,
    neutral: true,
  },
  {
    key: "transfers_in_event",
    label: "Transfers in",
    short: "In",
    group: "price",
    value: (r) => num(r.transfers_in_event),
    format: compact,
  },
  {
    key: "transfers_out_event",
    label: "Transfers out",
    short: "Out",
    group: "price",
    value: (r) => num(r.transfers_out_event),
    format: compact,
    lowerIsBetter: true,
  },
  {
    key: "net_transfers_event",
    label: "Net transfers",
    short: "Net",
    group: "price",
    value: (r) =>
      r.transfers_in_event == null && r.transfers_out_event == null
        ? null
        : netTransfers(r),
    format: formatNetTransfers,
  },

  // ── Defence ──
  {
    key: "defensive_contribution",
    label: "Def. contributions",
    short: "DC",
    group: "defence",
    value: (r) => num(r.defensive_contribution),
    format: whole,
  },
  {
    key: "clean_sheets",
    label: "Clean sheets",
    short: "CS",
    group: "defence",
    value: (r) => num(r.clean_sheets),
    format: whole,
  },
  {
    key: "goals_conceded",
    label: "Goals conceded",
    short: "GC",
    group: "defence",
    value: (r) => num(r.goals_conceded),
    format: whole,
    lowerIsBetter: true,
  },
  {
    key: "saves",
    label: "Saves",
    short: "Saves",
    group: "defence",
    value: (r) => num(r.saves),
    format: whole,
  },
  {
    key: "penalties_saved",
    label: "Penalties saved",
    short: "Pens sv",
    group: "defence",
    value: (r) => num(r.penalties_saved),
    format: whole,
  },

  // ── Discipline ──
  {
    key: "yellow_cards",
    label: "Yellow cards",
    short: "YC",
    group: "discipline",
    value: (r) => num(r.yellow_cards),
    format: whole,
    lowerIsBetter: true,
  },
  {
    key: "red_cards",
    label: "Red cards",
    short: "RC",
    group: "discipline",
    value: (r) => num(r.red_cards),
    format: whole,
    lowerIsBetter: true,
  },
  {
    key: "own_goals",
    label: "Own goals",
    short: "OG",
    group: "discipline",
    value: (r) => num(r.own_goals),
    format: whole,
    lowerIsBetter: true,
  },
  {
    key: "penalties_missed",
    label: "Penalties missed",
    short: "Pens ms",
    group: "discipline",
    value: (r) => num(r.penalties_missed),
    format: whole,
    lowerIsBetter: true,
  },
];

const BY_KEY = new Map(FPL_STATS.map((s) => [s.key, s]));

/** Undefined for `"suggested"`, which is an order and not a stat. */
export function findStat(key: string): FplStat | undefined {
  return BY_KEY.get(key);
}

/** For the keys written out in code, where a typo should fail loudly. */
export function fplStat(key: string): FplStat {
  const stat = BY_KEY.get(key);
  if (!stat) throw new Error(`Unknown FPL stat "${key}".`);
  return stat;
}

const GOALKEEPER_ONLY: ReadonlySet<string> = new Set([
  "saves",
  "penalties_saved",
]);

/**
 * Saves are nought for everyone who is not a goalkeeper. A menu entry and a
 * row that can only ever say "0" are noise, so they go.
 */
export function appliesTo(stat: FplStat, positionShort: string): boolean {
  return !GOALKEEPER_ONLY.has(stat.key) || positionShort === "GKP";
}

/** Which of two players is ahead on a stat. Null for a tie or a gap. */
export function better(
  stat: FplStat,
  a: number | null,
  b: number | null,
): "a" | "b" | null {
  if (stat.neutral || a === null || b === null || a === b) return null;
  return (stat.lowerIsBetter ? a < b : a > b) ? "a" : "b";
}
