import type { PressingCell, PressingZones } from "@/types/team";

/**
 * PRESSING ZONES — derived data.
 *
 * Same split as the other team cards: the arithmetic lives here, away from
 * the markup, because it is the part most likely to be wrong.
 */

export const COLS = 9;
export const ROWS = 6;

export type ActionType = "all" | "tackle" | "interception" | "recovery";

export const ACTION_LABEL: Record<ActionType, string> = {
  all: "All actions",
  tackle: "Tackles",
  interception: "Interceptions",
  recovery: "Recoveries",
};

export function teamValue(c: PressingCell, type: ActionType): number {
  switch (type) {
    case "tackle": return c.tackle;
    case "interception": return c.interception;
    case "recovery": return c.recovery;
    case "all": return c.tackle + c.interception + c.recovery;
  }
}

export function leagueValue(c: PressingCell, type: ActionType): number {
  switch (type) {
    case "tackle": return c.league_tackle;
    case "interception": return c.league_interception;
    case "recovery": return c.league_recovery;
    case "all":
      return c.league_tackle + c.league_interception + c.league_recovery;
  }
}

export const THIRD_LABEL = ["Own third", "Middle third", "Final third"];

/** Three columns of the grid per third. */
export function thirdOf(c: PressingCell): number {
  return Math.min(2, Math.floor(c.col / (COLS / 3)));
}

/**
 * WHICH SIDE OF THE PITCH A ROW IS.
 *
 * WhoScored's y axis runs the other way round to the obvious reading: y = 0
 * is the RIGHT touchline and y = 100 the left. That is not a guess, it is the
 * rule this codebase already works to, written down in
 * components/player/touch-heatmap.tsx and used by the pass map beside it. The
 * lanes below are derived from it rather than restated, so if that convention
 * is ever found to be wrong it is wrong in one place.
 *
 * The design named the middle two lanes "Centre" and "Centre". Two zones with
 * the same name is fine on a legend and not fine in a panel heading that has
 * to say which zone you just tapped.
 */
export function laneName(row: number): string {
  // y = 0 is the right touchline under the convention above, so the top band
  // of the grid as drawn is the right wing and the bottom band is the left.
  const y = ((row + 0.5) / ROWS) * 100;
  const side = y < 50 ? "Right" : "Left";

  const fromEdge = Math.min(row, ROWS - 1 - row);
  const band = fromEdge === 0 ? "wing" : fromEdge === 1 ? "half-space" : "centre";

  return `${side} ${band}`;
}

export function zoneName(c: PressingCell): string {
  return `${THIRD_LABEL[thirdOf(c)]} · ${laneName(c.row)}`;
}

export function total(cells: PressingCell[], type: ActionType): number {
  return cells.reduce((n, c) => n + teamValue(c, type), 0);
}

/**
 * Average press height in metres.
 *
 * x is a 0 to 100 position along the pitch and a pitch is 105 m, so metres is
 * x multiplied by 1.05. The 105 is the standard length, not a measurement of
 * any particular ground: no provider tells us the real dimensions of each
 * stadium, and the number is comparable between clubs either way.
 *
 * Computed from the SUM OF TRUE x, which the RPC returns per type, rather
 * than from cell centres. Cell centres would round every action to the middle
 * of its ninth of a pitch, which is about six metres of error on a figure
 * printed to one decimal place.
 */
export function pressHeightMetres(
  data: PressingZones,
  type: ActionType,
): number | null {
  const n = total(data.cells, type);
  if (n === 0) return null;

  const sum =
    type === "all"
      ? data.x_sum.tackle + data.x_sum.interception + data.x_sum.recovery
      : data.x_sum[type];

  return (sum / n) * 1.05;
}

export interface ThirdSplit {
  index: number;
  label: string;
  count: number;
  share: number;
  /** Whole percent, rounded so the three always add up to 100. */
  pct: number;
}

/**
 * The three thirds, with percentages that add up.
 *
 * ROUNDED BY LARGEST REMAINDER, not independently. Rounding each share on its
 * own gave 38 / 51 / 10, which is 99, and left the sentence beside it saying
 * 62% outside the own third while the two chips above added to 61. Floor
 * everything, then hand the leftover points to the largest fractions: the
 * three now sum to 100 and "100 minus the own third" is exactly what the
 * other two chips show.
 */
export function thirds(cells: PressingCell[], type: ActionType): ThirdSplit[] {
  const counts = [0, 0, 0];
  for (const c of cells) counts[thirdOf(c)] += teamValue(c, type);
  const sum = counts.reduce((a, b) => a + b, 0);

  const exact = counts.map((n) => (sum > 0 ? (n / sum) * 100 : 0));
  const pct = exact.map(Math.floor);
  let left = 100 - pct.reduce((a, b) => a + b, 0);
  if (sum === 0) left = 0;

  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < left; k++) pct[order[k % order.length].i] += 1;

  return counts.map((count, index) => ({
    index,
    label: THIRD_LABEL[index],
    count,
    share: sum > 0 ? count / sum : 0,
    pct: pct[index],
  }));
}

export interface HotZone {
  cell: PressingCell;
  name: string;
  count: number;
}

/** The busiest zones, within the selected third if one is open. */
export function hottest(
  cells: PressingCell[],
  type: ActionType,
  third: number | null,
  limit = 3,
): HotZone[] {
  return cells
    .filter((c) => third === null || thirdOf(c) === third)
    .map((cell) => ({ cell, name: zoneName(cell), count: teamValue(cell, type) }))
    .filter((z) => z.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/**
 * The sentence in the overview panel.
 *
 * ONLY WHAT THE NUMBERS PROVE. The design's version ended "highest in La
 * Liga" unconditionally; that claim is only made here when the league rank
 * actually says so, and the rank is dropped entirely when we do not have one.
 */
export function story(
  cells: PressingCell[],
  type: ActionType,
  height: number | null,
  teamName: string,
  competitionName: string,
  pressRank: number,
): string | null {
  const split = thirds(cells, type);
  const sum = split.reduce((n, t) => n + t.count, 0);
  if (sum === 0) return null;

  const outside = split[1].count + split[2].count;
  const noun = type === "all" ? "defensive actions" : ACTION_LABEL[type].toLowerCase();
  const line = height !== null ? `, with the press line at ${height.toFixed(1)} m` : "";

  const rank =
    pressRank === 1
      ? ` The highest line in ${competitionName}.`
      : pressRank > 1 && pressRank <= 5
        ? ` ${ordinal(pressRank)} highest in ${competitionName}.`
        : "";

  // Taken off the SAME rounded split the chips show, so the sentence and the
  // bar above it can never disagree by a point.
  if (outside > split[0].count) {
    const pct = 100 - split[0].pct;
    return `${teamName} win ${pct}% of their ${noun} outside their own third${line}.${rank}`;
  }

  return `${split[0].pct}% of ${teamName}'s ${noun} come in their own third${line}.${rank}`;
}

export function ordinal(n: number): string {
  const rem = n % 100;
  if (rem >= 11 && rem <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

export const signed = (n: number) =>
  n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0";
