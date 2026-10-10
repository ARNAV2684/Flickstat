import type { PressingBoardRow } from "@/types/team";

/**
 * PRESSING BOARD — derived data.
 *
 * Two measures that answer different questions. `press_height` is WHERE a
 * side defends; `ppda` is how hard they go once they are there. They are not
 * interchangeable: across LaLiga this season the two rankings correlate at
 * 0.428, the biggest gap is thirteen places, and four clubs sit eight or more
 * places apart. Showing one of them would describe Real Madrid as an
 * aggressive pressing side and Racing Santander as a passive one, and be
 * wrong about both.
 */

export type Metric = "ppda" | "height";

export const METRIC_LABEL: Record<Metric, string> = {
  ppda: "PPDA",
  height: "Press height",
};

/** PPDA is better when LOWER; press height is better when higher. */
export function metricValue(row: PressingBoardRow, metric: Metric): number | null {
  return metric === "ppda" ? row.ppda : row.press_height;
}

export function metricRank(row: PressingBoardRow, metric: Metric): number | null {
  return metric === "ppda" ? row.ppda_rank : row.height_rank;
}

export function format(value: number | null, metric: Metric): string {
  if (value === null) return "–";
  return metric === "ppda" ? value.toFixed(2) : `${value.toFixed(1)}`;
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

/** Sorted best first, which means ascending PPDA and descending height. */
export function sortByMetric(
  rows: PressingBoardRow[],
  metric: Metric,
): PressingBoardRow[] {
  return [...rows]
    .filter((r) => metricValue(r, metric) !== null)
    .sort((a, b) => {
      const av = metricValue(a, metric)!;
      const bv = metricValue(b, metric)!;
      return metric === "ppda" ? av - bv : bv - av;
    });
}

export interface Extent {
  min: number;
  max: number;
  median: number;
}

/**
 * Range and median of a measure across the division.
 *
 * MEDIAN, not mean: it is the line the quadrants are drawn on, and one club
 * with a freakish number should not drag the boundary across half the
 * division. With an even count it is the midpoint of the middle two.
 */
export function extent(rows: PressingBoardRow[], metric: Metric): Extent | null {
  const values = rows
    .map((r) => metricValue(r, metric))
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);

  if (values.length === 0) return null;

  const mid = Math.floor(values.length / 2);
  const median =
    values.length % 2 === 0 ? (values[mid - 1] + values[mid]) / 2 : values[mid];

  return { min: values[0], max: values[values.length - 1], median };
}

export interface Plotted {
  row: PressingBoardRow;
  /** 0 at the deepest line in the division, 1 at the highest. */
  x: number;
  /**
   * Fraction from the TOP of the chart: 0 is the most intense press in the
   * division, 1 the most passive.
   *
   * Measured downwards on purpose, because that is the direction SVG y runs
   * and the consumer plots it straight. Returning it the other way round and
   * flipping at the call site is how this went out wrong the first time, with
   * the league's hardest pressers sitting along the bottom edge.
   */
  y: number;
}

/**
 * Positions for the quadrant chart.
 *
 * A LOW PPDA is an aggressive press, and the top of the chart has to mean
 * "presses harder": a chart where the best teams sit along the bottom is a
 * trap no axis label rescues. Since y here is measured downwards, the raw
 * PPDA fraction is used as-is and the lowest number lands at the top.
 *
 * Both axes are padded by 6% of their range so the extreme clubs are not
 * drawn half outside the plot.
 */
export function plot(
  rows: PressingBoardRow[],
  height: Extent,
  ppda: Extent,
): Plotted[] {
  const pad = 0.06;
  const span = (lo: number, hi: number, v: number) => {
    if (hi === lo) return 0.5;
    const t = (v - lo) / (hi - lo);
    return pad + t * (1 - pad * 2);
  };

  return rows
    .filter((r) => r.press_height !== null)
    .map((row) => ({
      row,
      x: span(height.min, height.max, row.press_height!),
      // Lowest PPDA -> smallest fraction -> top of the chart.
      y: span(ppda.min, ppda.max, row.ppda),
    }));
}

export type Quadrant = "high-press" | "high-patient" | "deep-aggressive" | "low-block";

export const QUADRANT_LABEL: Record<Quadrant, string> = {
  "high-press": "High press",
  "high-patient": "High line, patient",
  "deep-aggressive": "Deep but aggressive",
  "low-block": "Low block",
};

/**
 * Which quarter of the chart a club falls in.
 *
 * These are descriptions of where the numbers sit against the division's own
 * medians, not judgements. A club on the line is counted on the calmer side,
 * so nothing is called a high press on a hair's breadth.
 */
export function quadrantOf(
  row: PressingBoardRow,
  height: Extent,
  ppda: Extent,
): Quadrant | null {
  if (row.press_height === null) return null;
  const high = row.press_height > height.median;
  const intense = row.ppda < ppda.median;

  if (high && intense) return "high-press";
  if (high) return "high-patient";
  if (intense) return "deep-aggressive";
  return "low-block";
}

/**
 * The sentence above the chart.
 *
 * Only what the two numbers say. When the club's two ranks disagree sharply
 * that IS the story, so it gets said plainly; when they agree the sentence
 * just states the style.
 */
export function summary(
  rows: PressingBoardRow[],
  competitionName: string,
): string | null {
  const me = rows.find((r) => r.is_focus);
  if (!me) return null;

  const h = extent(rows, "height");
  const p = extent(rows, "ppda");
  if (!h || !p) return null;

  const quad = quadrantOf(me, h, p);
  const style = quad ? QUADRANT_LABEL[quad].toLowerCase() : null;

  const ppdaPart = `${ordinal(me.ppda_rank)} in ${competitionName} for pressing intensity`;

  if (me.height_rank === null || !style) {
    return `${me.name} rank ${ppdaPart} at ${me.ppda.toFixed(2)} PPDA.`;
  }

  const gap = Math.abs(me.ppda_rank - me.height_rank);
  const heightPart = `${ordinal(me.height_rank)} for how high they defend`;

  if (gap >= 6) {
    return `${me.name} rank ${ppdaPart} but ${heightPart}. The two do not agree, which is what a ${style} looks like.`;
  }

  return `${me.name} rank ${ppdaPart} and ${heightPart}: a ${style}.`;
}
