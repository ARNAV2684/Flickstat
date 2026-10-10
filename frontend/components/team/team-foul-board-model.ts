import type { FoulBoardRow } from "@/types/team";

/**
 * FOUL BOARD — derived data.
 *
 * Two measures: how OFTEN a club fouls, and how far up the pitch it does it.
 * Together they describe a defensive temperament rather than a ranking, which
 * is why the card plots them against each other instead of listing one.
 *
 * These are fouls COMMITTED. WhoScored files two rows per foul, one for the
 * offender and one for the player fouled, each in its own team's frame; the
 * offender is the `Unsuccessful` row. That was established from cards, not
 * from the naming, which points the other way. See migration 0142.
 */

export type FoulQuadrant =
  | "aggressive"
  | "clean"
  | "physical"
  | "passive";

export const FOUL_QUADRANT: Record<
  FoulQuadrant,
  { label: string; blurb: string }
> = {
  aggressive: {
    label: "Aggressive press",
    blurb: "Fouls high and often, stopping attacks before they start.",
  },
  clean: {
    label: "Clean press",
    blurb: "Defends high up the pitch without needing to foul.",
  },
  physical: {
    label: "Physical block",
    blurb: "Sits deeper and uses fouls to break play up.",
  },
  passive: {
    label: "Passive block",
    blurb: "Sits deep and rarely commits a foul.",
  },
};

export interface Extent {
  min: number;
  max: number;
  median: number;
}

/**
 * Range and median of a measure across the division.
 *
 * MEDIAN, not mean, for the same reason the pressing card uses one: the
 * middle is where the quadrant boundaries sit, and a single extreme club
 * should not drag that line across half the league.
 */
export function extent(
  rows: FoulBoardRow[],
  pick: (r: FoulBoardRow) => number,
): Extent | null {
  const values = rows.map(pick).sort((a, b) => a - b);
  if (values.length === 0) return null;

  const mid = Math.floor(values.length / 2);
  const median =
    values.length % 2 === 0 ? (values[mid - 1] + values[mid]) / 2 : values[mid];

  return { min: values[0], max: values[values.length - 1], median };
}

export const byHeight = (r: FoulBoardRow) => r.foul_height;
export const byRate = (r: FoulBoardRow) => r.fouls_per_match;

export interface Plotted {
  row: FoulBoardRow;
  /** 0 at the deepest fouling side, 1 at the highest. */
  x: number;
  /**
   * Fraction from the TOP: 0 is the club that fouls MOST, 1 the least.
   *
   * Measured downwards because that is the direction SVG y runs and the
   * component plots it straight. The pressing card had this inverted once;
   * stating the direction here is what stops it happening twice.
   */
  y: number;
}

export function plot(
  rows: FoulBoardRow[],
  height: Extent,
  rate: Extent,
): Plotted[] {
  const pad = 0.07;
  const span = (lo: number, hi: number, v: number) => {
    if (hi === lo) return 0.5;
    return pad + ((v - lo) / (hi - lo)) * (1 - pad * 2);
  };

  return rows.map((row) => ({
    row,
    x: span(height.min, height.max, row.foul_height),
    // Most fouls -> top, so the fraction runs down from the maximum.
    y: 1 - span(rate.min, rate.max, row.fouls_per_match),
  }));
}

/**
 * Which quarter of the chart a club falls in.
 *
 * Descriptions of where the numbers sit against the division's own medians,
 * not judgements. A club exactly on a line counts as the calmer side.
 */
export function quadrantOf(
  row: FoulBoardRow,
  height: Extent,
  rate: Extent,
): FoulQuadrant {
  const high = row.foul_height > height.median;
  const often = row.fouls_per_match > rate.median;

  if (high && often) return "aggressive";
  if (high) return "clean";
  if (often) return "physical";
  return "passive";
}

/** The three clubs whose foul profile is closest, by scaled distance. */
export function nearest(
  rows: FoulBoardRow[],
  target: FoulBoardRow,
  height: Extent,
  rate: Extent,
  limit = 3,
): FoulBoardRow[] {
  const hSpan = height.max - height.min || 1;
  const rSpan = rate.max - rate.min || 1;

  return rows
    .filter((r) => r.lens_team_id !== target.lens_team_id)
    .map((r) => ({
      r,
      d: Math.hypot(
        (r.foul_height - target.foul_height) / hSpan,
        (r.fouls_per_match - target.fouls_per_match) / rSpan,
      ),
    }))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((o) => o.r);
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

/**
 * How a club compares with the one whose page this is.
 *
 * Plain arithmetic, and nothing at all when the two are the same club.
 */
export function comparison(
  row: FoulBoardRow,
  focus: FoulBoardRow,
): string | null {
  if (row.lens_team_id === focus.lens_team_id) return null;

  const dRate = row.fouls_per_match - focus.fouls_per_match;
  const dHeight = row.foul_height - focus.foul_height;

  const rate =
    Math.abs(dRate) < 0.05
      ? "the same number of fouls per match"
      : `${Math.abs(dRate).toFixed(1)} ${dRate > 0 ? "more" : "fewer"} fouls per match`;

  const height =
    Math.abs(dHeight) < 0.05
      ? "at the same height"
      : `${Math.abs(dHeight).toFixed(1)} m ${dHeight > 0 ? "higher" : "deeper"}`;

  return `${row.name} commit ${rate}, ${height} up the pitch.`;
}

/** League average fouls per match, for the line under the chart. */
export function leagueAverage(rows: FoulBoardRow[]): number | null {
  if (rows.length === 0) return null;
  return rows.reduce((n, r) => n + r.fouls_per_match, 0) / rows.length;
}
