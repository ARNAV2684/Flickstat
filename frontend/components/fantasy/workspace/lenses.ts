/**
 * The workspace's lenses: which columns of the replacement table to show.
 *
 * A LENS IS ONLY A LIST OF COLUMN KEYS. Every column is still defined once, in
 * `replacements/columns.tsx`; a lens picks and orders some of them. Thirty
 * columns is the reason a phone reader thinks we show less than FPL does
 * (FANTASY_UI_UX.md §11) — a lens answers one question in at most seven.
 *
 * PRICE LEADS EVERY LENS. It is the one number every transfer question starts
 * from, and a lens that hid it would have the reader switching lenses to check
 * whether a row is even affordable.
 *
 * "All" keeps the full registry for the reader who wants every number; it is
 * the table exactly as the mobile drawer shows it.
 */

export type LensKey = "returns" | "value" | "fixtures" | "all";

export interface Lens {
  key: LensKey;
  label: string;
  /** One line under the pills: what question the lens answers. */
  description: string;
  /** Column keys in display order, or null for every column. */
  columns: readonly string[] | null;
}

export const LENSES: readonly Lens[] = [
  {
    key: "returns",
    label: "Returns",
    description: "What he has scored, and what the underlying numbers say he should.",
    columns: [
      "price",
      "total_points",
      "form",
      "points_per_game",
      "bonus",
      "expected_goal_involvements",
      "defensive_contribution",
    ],
  },
  {
    key: "value",
    label: "Value",
    description: "What he costs against what he returns, and where the crowd is moving.",
    columns: [
      "price",
      "points_per_million",
      "gw_points",
      "ownership",
      "net_transfers_event",
      "cost_change_event",
    ],
  },
  {
    key: "fixtures",
    label: "Fixtures",
    description: "How kind his next five gameweeks are.",
    columns: ["price", "form", "fixture_avg", "fixtures"],
  },
  {
    key: "all",
    label: "All",
    description: "Every column we hold. Scroll the table sideways.",
    columns: null,
  },
];

export const DEFAULT_LENS: LensKey = "returns";

export function lensFor(key: LensKey): Lens {
  return LENSES.find((l) => l.key === key) ?? LENSES[0];
}
