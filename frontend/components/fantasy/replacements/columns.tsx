import type { ReactNode } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { meanDifficulty, netMovement } from "@/lib/utils/fpl-stats";
import { formatNetTransfers, netTransfers } from "@/lib/utils/fpl-suggest";
import { DASH, num, priceDelta } from "../cells";
import { FplFixturePill } from "../fpl-fixture-pill";
import { FplTrendLine } from "./trend-line";

/**
 * THE COLUMN REGISTRY. Every column in the replacement table is one entry in
 * the array at the bottom of this file, and nothing else knows what the
 * columns are.
 *
 * ADDING A COLUMN IS FOUR LINES IN FOUR PLACES:
 *
 *   1. the field on `get_fpl_replacement_candidates` (a migration),
 *   2. its `key` in that function's sort whitelist, if it is to be sortable,
 *   3. the field on `FplCandidateRow` (lib/queries/fpl.ts),
 *   4. one object in `REPLACEMENT_COLUMNS` below.
 *
 * The table component, the row component, the header and the group rules all
 * read from here and none of them change. THAT IS THE WHOLE POINT OF THE FILE,
 * and it holds only as long as no column gets special-cased inside the table
 * body. If a column needs behaviour the registry cannot express, widen
 * `ReplacementColumn` — do not branch on `key` in the renderer.
 *
 *
 * `key` IS THE SORT, AND IT IS A CONTRACT WITH THE DATABASE.
 *
 * Since migration 0124 the rows are paged and ordered in SQL — a client
 * holding twenty of eighty rows cannot order the eighty — so a header click
 * sends this `key` to the RPC, which matches it against its own whitelist of
 * sortable column aliases and falls back to total points for anything it does
 * not know. A key added here and not there therefore fails SILENTLY, as a
 * column that always sorts by points. The three keys that are not stored
 * columns — `price_trend`, `ownership_trend` and `fixtures` — are computed in
 * the RPC under exactly those aliases for this reason.
 *
 *
 * `value` AND `render` ARE SEPARATE ON PURPOSE.
 *
 * `value` is what the cell READS; `render` is what it LOOKS LIKE. For most
 * columns they are the same number and `render` is omitted — `defaultCell`
 * formats `value`, and an absent value becomes a dash rather than a zero. They
 * diverge exactly where a cell is not a number: the fixture run renders three
 * coloured pills, and the trend charts render a line.
 *
 * `value` USED TO DRIVE THE SORT AS WELL, which is why the two agree on the
 * numbers they both express — the fixture run reads as the mean difficulty of
 * the run it draws, and the RPC orders by that same mean over the same window
 * (`FIXTURE_RUN_LENGTH` in lib/queries/fpl-team.ts). Keep them agreeing.
 * A column whose SQL ordering does not match what its cell shows is a table
 * that looks mis-sorted and cannot be argued with.
 *
 *
 * `higherIsBetter` DECIDES WHICH WAY THE FIRST CLICK SORTS.
 *
 * Clicking a header sorts best-first, which is not the same as descending.
 * Clicking Price on a list of transfer targets should put the CHEAPEST at the
 * top; clicking Form should put the best form at the top. Both are "the useful
 * end first". The arrow always shows the actual direction of the data, so the
 * reader is never guessing.
 */

export type ColumnGroup =
  | "player"
  | "price"
  | "ownership"
  | "returns"
  | "underlying"
  | "ict"
  | "defence"
  | "minutes"
  | "fixtures";

/** Order of the group bands across the table, and their labels. */
export const COLUMN_GROUPS: { key: ColumnGroup; label: string }[] = [
  { key: "player", label: "Player" },
  { key: "price", label: "Price" },
  { key: "ownership", label: "Ownership" },
  { key: "returns", label: "Returns" },
  { key: "underlying", label: "Underlying" },
  { key: "ict", label: "ICT" },
  { key: "defence", label: "Defence" },
  { key: "minutes", label: "Minutes" },
  { key: "fixtures", label: "Fixtures" },
];

export interface ReplacementColumn {
  key: string;
  /** Header text. Short — the header row is the width budget. */
  label: string;
  /** Spelled out, for the header's `title` and its accessible name. */
  title: string;
  group: ColumnGroup;
  align: "left" | "right";
  /**
   * What this column sorts on. Null sorts LAST in both directions — a player
   * with no xG recorded must never top an xG sort in either direction.
   */
  value: (r: FplCandidate) => number | string | null;
  /** Defaults to the raw value, formatted by `defaultCell`. */
  render?: (r: FplCandidate) => ReactNode;
  /** First click sorts best-first; this says which end "best" is. */
  higherIsBetter?: boolean;
  /** Roomier than the default for charts and pills. */
  widthClass?: string;
}

/* ── Cell helpers used to live here ──
   `DASH`, `num` and `priceDelta` moved to `components/fantasy/cells.tsx`, and
   `netMovement`/`meanDifficulty` to `lib/utils/fpl-stats.ts`, when the player
   dossier became a second reader of all five. The dossier renders the same
   kinds of value in the column beside this table, and a second copy of the
   em dash or the signed delta is how two surfaces on one page end up looking
   like two products. The moved functions are unchanged. */

// ─── The registry ───────────────────────────────────────────────────────────

export const REPLACEMENT_COLUMNS: ReplacementColumn[] = [
  // ── Price ──
  {
    key: "price",
    label: "£",
    title: "Current price",
    group: "price",
    align: "right",
    value: (r) => r.price,
    render: (r) => <span className="font-semibold">{r.price.toFixed(1)}</span>,
    // Cheapest first: this is a list of things you are deciding whether to
    // afford, so the affordable end is the useful end.
    higherIsBetter: false,
  },
  {
    key: "cost_change_event",
    label: "ΔGW",
    title: "Price change this gameweek",
    group: "price",
    align: "right",
    value: (r) => r.cost_change_event,
    render: (r) => priceDelta(r.cost_change_event),
    higherIsBetter: false,
  },
  {
    key: "cost_change_start",
    label: "Δ Season",
    title: "Price change since the season began",
    group: "price",
    align: "right",
    value: (r) => r.cost_change_start,
    render: (r) => priceDelta(r.cost_change_start),
    higherIsBetter: false,
  },
  {
    key: "price_trend",
    label: "Trend",
    title: "Price by gameweek, from the start of the season",
    group: "price",
    align: "left",
    // Sorts on net movement, renders a line. The clearest case for `value`
    // and `render` being different things.
    value: (r) => netMovement(r.price_series),
    render: (r) => (
      <FplTrendLine
        points={r.price_series}
        kind="price"
        playerName={r.web_name}
      />
    ),
    higherIsBetter: false,
    widthClass: "w-[72px]",
  },

  // ── Ownership ──
  {
    key: "ownership",
    label: "Own %",
    title: "Selected by, as a percentage of all FPL managers",
    group: "ownership",
    align: "right",
    value: (r) => r.ownership,
    render: (r) => num(r.ownership, 1),
    higherIsBetter: true,
  },
  {
    key: "ownership_trend",
    label: "Trend",
    title: "Managers owning him, by gameweek, from the start of the season",
    group: "ownership",
    align: "left",
    value: (r) => netMovement(r.ownership_series),
    render: (r) => (
      <FplTrendLine
        points={r.ownership_series}
        kind="ownership"
        playerName={r.web_name}
      />
    ),
    higherIsBetter: true,
    widthClass: "w-[72px]",
  },
  {
    key: "transfers_in_event",
    label: "In",
    title: "Transfers in this gameweek",
    group: "ownership",
    align: "right",
    value: (r) => r.transfers_in_event,
    render: (r) =>
      r.transfers_in_event == null
        ? DASH
        : r.transfers_in_event.toLocaleString(),
    higherIsBetter: true,
  },
  {
    key: "transfers_out_event",
    label: "Out",
    title: "Transfers out this gameweek",
    group: "ownership",
    align: "right",
    value: (r) => r.transfers_out_event,
    render: (r) =>
      r.transfers_out_event == null
        ? DASH
        : r.transfers_out_event.toLocaleString(),
    higherIsBetter: false,
  },
  // DERIVED COLUMNS — this one and the three below. Computed from fields the
  // row already carries, so there is no SQL key behind them: they sort in
  // memory only, which is every sort since the table started holding the
  // whole band (see replacement-table.tsx). Added for the workspace's lenses.
  {
    key: "net_transfers_event",
    label: "Net GW",
    title: "Transfers in minus transfers out, this gameweek",
    group: "ownership",
    align: "right",
    value: (r) =>
      r.transfers_in_event == null && r.transfers_out_event == null
        ? null
        : netTransfers(r),
    render: (r) =>
      r.transfers_in_event == null && r.transfers_out_event == null
        ? DASH
        : formatNetTransfers(netTransfers(r)),
    higherIsBetter: true,
  },

  // ── Returns ──
  {
    key: "total_points",
    label: "Pts",
    title: "Total points this season",
    group: "returns",
    align: "right",
    value: (r) => r.total_points,
    render: (r) => <span className="font-semibold">{r.total_points}</span>,
    higherIsBetter: true,
  },
  {
    key: "form",
    label: "Form",
    title: "Average points over the last 30 days",
    group: "returns",
    align: "right",
    value: (r) => r.form,
    render: (r) => num(r.form, 1),
    higherIsBetter: true,
  },
  {
    key: "points_per_game",
    label: "PPG",
    title: "Points per game",
    group: "returns",
    align: "right",
    value: (r) => r.points_per_game,
    render: (r) => num(r.points_per_game, 1),
    higherIsBetter: true,
  },
  {
    key: "goals",
    label: "G",
    title: "Goals scored",
    group: "returns",
    align: "right",
    value: (r) => r.goals,
    higherIsBetter: true,
  },
  {
    key: "assists",
    label: "A",
    title: "Assists",
    group: "returns",
    align: "right",
    value: (r) => r.assists,
    higherIsBetter: true,
  },
  {
    key: "bonus",
    label: "Bns",
    title: "Bonus points",
    group: "returns",
    align: "right",
    value: (r) => r.bonus,
    render: (r) => num(r.bonus),
    higherIsBetter: true,
  },
  {
    key: "bps",
    label: "BPS",
    title: "Bonus points system score — what bonus is awarded from",
    group: "returns",
    align: "right",
    value: (r) => r.bps,
    render: (r) => num(r.bps),
    higherIsBetter: true,
  },
  {
    key: "gw_points",
    label: "GW",
    title: "Points in the gameweek being viewed (live, with projected bonus)",
    group: "returns",
    align: "right",
    // Null before the first kick-off or during a live-feed outage — a dash,
    // never a misleading 0. See `FplCandidate.gw_points`.
    value: (r) => r.gw_points,
    render: (r) => num(r.gw_points),
    higherIsBetter: true,
  },
  {
    key: "points_per_million",
    label: "Pts/£m",
    title: "Season points per £1m of current price",
    group: "returns",
    align: "right",
    value: (r) => (r.price > 0 ? r.total_points / r.price : null),
    render: (r) => (r.price > 0 ? (r.total_points / r.price).toFixed(1) : DASH),
    higherIsBetter: true,
  },

  // ── Underlying ──
  {
    key: "expected_goals",
    label: "xG",
    title: "Expected goals",
    group: "underlying",
    align: "right",
    value: (r) => r.expected_goals,
    render: (r) => num(r.expected_goals, 2),
    higherIsBetter: true,
  },
  {
    key: "expected_assists",
    label: "xA",
    title: "Expected assists",
    group: "underlying",
    align: "right",
    value: (r) => r.expected_assists,
    render: (r) => num(r.expected_assists, 2),
    higherIsBetter: true,
  },
  {
    key: "expected_goal_involvements",
    label: "xGI",
    title: "Expected goal involvements — xG plus xA",
    group: "underlying",
    align: "right",
    value: (r) => r.expected_goal_involvements,
    render: (r) => num(r.expected_goal_involvements, 2),
    higherIsBetter: true,
  },
  {
    key: "expected_goals_conceded",
    label: "xGC",
    title: "Expected goals conceded while on the pitch",
    group: "underlying",
    align: "right",
    value: (r) => r.expected_goals_conceded,
    render: (r) => num(r.expected_goals_conceded, 2),
    // Conceding less is better, so the first click puts the meanest defence on
    // top rather than the leakiest.
    higherIsBetter: false,
  },

  // ── ICT ──
  {
    key: "influence",
    label: "Infl",
    title: "Influence — FPL's measure of match-deciding actions",
    group: "ict",
    align: "right",
    value: (r) => r.influence,
    render: (r) => num(r.influence, 1),
    higherIsBetter: true,
  },
  {
    key: "creativity",
    label: "Crea",
    title: "Creativity — chance creation",
    group: "ict",
    align: "right",
    value: (r) => r.creativity,
    render: (r) => num(r.creativity, 1),
    higherIsBetter: true,
  },
  {
    key: "threat",
    label: "Thrt",
    title: "Threat — goal-scoring danger",
    group: "ict",
    align: "right",
    value: (r) => r.threat,
    render: (r) => num(r.threat, 1),
    higherIsBetter: true,
  },
  {
    key: "ict_index",
    label: "ICT",
    title: "ICT index — influence, creativity and threat combined",
    group: "ict",
    align: "right",
    value: (r) => r.ict_index,
    render: (r) => num(r.ict_index, 1),
    higherIsBetter: true,
  },

  // ── Defence ──
  {
    key: "defensive_contribution",
    label: "DC",
    title:
      "Defensive contribution — tackles, interceptions, blocks, clearances and recoveries",
    group: "defence",
    align: "right",
    value: (r) => r.defensive_contribution,
    render: (r) => num(r.defensive_contribution),
    higherIsBetter: true,
  },
  {
    key: "clean_sheets",
    label: "CS",
    title: "Clean sheets",
    group: "defence",
    align: "right",
    value: (r) => r.clean_sheets,
    render: (r) => num(r.clean_sheets),
    higherIsBetter: true,
  },
  {
    key: "goals_conceded",
    label: "GC",
    title: "Goals conceded while on the pitch",
    group: "defence",
    align: "right",
    value: (r) => r.goals_conceded,
    render: (r) => num(r.goals_conceded),
    higherIsBetter: false,
  },
  {
    key: "saves",
    label: "Sv",
    title: "Saves — goalkeepers only",
    group: "defence",
    align: "right",
    value: (r) => r.saves,
    render: (r) => num(r.saves),
    higherIsBetter: true,
  },

  // ── Minutes ──
  {
    key: "minutes",
    label: "Min",
    title: "Minutes played",
    group: "minutes",
    align: "right",
    value: (r) => r.minutes,
    render: (r) => r.minutes.toLocaleString(),
    higherIsBetter: true,
  },
  {
    key: "starts",
    label: "St",
    title: "Starts",
    group: "minutes",
    align: "right",
    value: (r) => r.starts,
    higherIsBetter: true,
  },

  // ── Fixtures ──
  {
    key: "fixture_avg",
    label: "Fix avg",
    title: "Average FPL difficulty over the next five gameweeks (1 easiest, 5 hardest)",
    group: "fixtures",
    align: "right",
    value: (r) => meanDifficulty(r.fixtures),
    render: (r) => {
      const avg = meanDifficulty(r.fixtures);
      return avg == null ? DASH : avg.toFixed(1);
    },
    higherIsBetter: false,
  },
  {
    key: "fixtures",
    label: "Next 5",
    title:
      "The five gameweeks after this one. Uppercase is home, lowercase away; the wash is FPL's own 1–5 difficulty",
    group: "fixtures",
    align: "left",
    // Sorts on how kind the run is, renders the run itself.
    value: (r) => meanDifficulty(r.fixtures),
    render: (r) => (
      // Five pills, not three: each is `flex-1`, so the container's width is
      // what decides whether a three-letter club code still fits. ~28px each.
      <div className="w-[144px]">
        <FplFixturePill fixtures={r.fixtures} />
      </div>
    ),
    higherIsBetter: false,
    widthClass: "w-[152px]",
  },
];

/** Default cell contents when a column declares no `render`. */
export function defaultCell(column: ReplacementColumn, row: FplCandidate) {
  const value = column.value(row);
  if (value == null) return DASH;
  return value;
}
