import type { PassEvent } from "@/types/player";

/* ═══════════════════════════════════════════════════════════
   PASS MAP — pure geometry

   No React, no state, no JSX: everything here is a function of its
   arguments, so it can be reasoned about (and tested) on its own. The
   desktop and mobile cards share all of it and differ only in which
   projection they pass in.
   ═══════════════════════════════════════════════════════════ */

/* ─── Pitch model ───
 * The pitch is held in real-world-ish units (105 × 68) and scaled by UNIT
 * into the viewBox, which is how the design lays out every constant.
 *   105 * 6.4 + 2*4 = 680   ·   68 * 6.4 + 2*4 = 443.2
 */
export const UNIT = 6.4;
export const PAD = 4;
export const PITCH_X = 105;
export const PITCH_Y = 68;

/** Long side of the viewBox (along the direction of attack) */
export const VB_LONG = 680;
/** Short side of the viewBox (touchline to touchline) */
export const VB_SHORT = 443;

/* Zone grid — 6 columns × 4 rows = 24 cells */
export const COLS = 6;
export const ROWS = 4;
export const CELL_X = PITCH_X / COLS; // 17.5
export const CELL_Y = PITCH_Y / ROWS; // 17

/* ─── Palette ───
 * KEY / FAIL are fixed: coral is the brand accent (--color-accent) and grey
 * reads as "didn't come off" against any team colour. The completed-pass
 * colour is the team's, falling back to the design's blue.
 */
export const KEY_COL = "#FF4F38";
export const FAIL_COL = "#8a8aa3";
export const DEFAULT_ACCENT = "#5b9be6";

/* ─── Pass-type chip depth ───
 * The layer chips (All passes / Progressive / Key passes / Corners) are
 * raised buttons rather than flat pills: a top-lit gradient, a 1px highlight
 * along the top edge, a darker lip along the bottom, and a soft drop shadow.
 * The active chip keeps its coral border and glow on top of the same relief.
 * Shared by both cards so desktop and mobile can't drift apart.
 */
export function layerChipStyle(on: boolean) {
  return on
    ? {
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.05) 100%)",
        borderColor: KEY_COL,
        boxShadow: [
          "inset 0 1px 0 rgba(255,255,255,0.18)",
          "inset 0 -1px 0 rgba(0,0,0,0.35)",
          "0 2px 6px rgba(0,0,0,0.45)",
          "0 0 20px rgba(255,79,56,0.16)",
        ].join(", "),
      }
    : {
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.012) 100%)",
        borderColor: "rgba(255,255,255,0.07)",
        boxShadow: [
          "inset 0 1px 0 rgba(255,255,255,0.07)",
          "inset 0 -1px 0 rgba(0,0,0,0.35)",
          "0 1px 2px rgba(0,0,0,0.5)",
          "0 2px 6px rgba(0,0,0,0.25)",
        ].join(", "),
      };
}

/** Pressed state: the chip sinks 1px as the shadow would suggest. */
export const LAYER_CHIP_PRESS = "active:translate-y-px";

/** Minimum corners before the Corners chip appears — a coordinate heuristic
 *  on a non-taker produces a handful of false positives, and a chip for them
 *  is worse than no chip. */
export const CORNER_CHIP_THRESHOLD = 5;

/** Below this many passes in the active layer, skip the zone summary and draw
 *  them individually — key passes and corners are already readable. */
export const RAW_LAYER_MAX = 30;

/* ─── Projections ───
 * A projection turns pitch space (x 0..105 towards goal, y 0..68 top-down)
 * into SVG user units. The two orientations are the same pitch seen from a
 * quarter-turn apart, so every other piece of maths is shared.
 */
export type Point = [number, number];
export interface Projection {
  vbW: number;
  vbH: number;
  /** Extra half-width on the zone flow arrows — the taller mobile pitch
   *  needs a slightly fatter arrow to read at phone size. */
  arrowBase: number;
  project(px: number, py: number): Point;
}

/** Desktop: attack left → right. */
export const HORIZONTAL: Projection = {
  vbW: VB_LONG,
  vbH: VB_SHORT,
  arrowBase: 2,
  project: (px, py) => [PAD + px * UNIT, PAD + py * UNIT],
};

/** Mobile: attack bottom → top, so the pitch fills the phone's width. */
export const VERTICAL: Projection = {
  vbW: VB_SHORT,
  vbH: VB_LONG,
  arrowBase: 2.5,
  project: (px, py) => [PAD + py * UNIT, PAD + (PITCH_X - px) * UNIT],
};

/* ─── Coordinate conversion ───
 * WhoScored x: 0 = own goal → 100 = opponent goal.
 * WhoScored y: 0 = right touchline → 100 = left touchline (INVERTED),
 * so pitch-space y (top-down) is (100 - wsY).
 */
export const toPitchX = (wsX: number) => (wsX / 100) * PITCH_X;
export const toPitchY = (wsY: number) => ((100 - wsY) / 100) * PITCH_Y;

export const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, v));

/** Right-hand penalty box in pitch space */
export const inBox = (x: number, y: number) =>
  x > 88.5 && y > 13.84 && y < 54.16;

/** Coarse zone label — deliberately few buckets so "mostly to" aggregates */
export function zoneName(x: number, y: number): string {
  if (inBox(x, y)) return "Penalty box";
  const third = x < 35 ? "Own third" : x < 70 ? "Middle third" : "Final third";
  const lane = y < 22.7 ? "left" : y < 45.3 ? "centre" : "right";
  return `${third} · ${lane}`;
}

export function cellOf(x: number, y: number): number {
  const c = Math.min(COLS - 1, Math.floor(x / CELL_X));
  const r = Math.min(ROWS - 1, Math.floor(y / CELL_Y));
  return c + COLS * r;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "").trim();
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n) || full.length !== 6) return hexToRgb(DEFAULT_ACCENT);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Team colour at an arbitrary alpha. */
export function withAlpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Key passes are always brand coral, misplaced ones grey, the rest team. */
export function colourOf(p: Shaped, accent: string): string {
  return p.keyP ? KEY_COL : p.ok ? accent : FAIL_COL;
}

/** Tapered quad from `a` (half-width w0) to `b` (half-width w1).
 *  Direction reads from the taper, so no arrowheads are needed. */
export function wedge(a: Point, b: Point, w0: number, w1: number): string {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const f = (v: number) => v.toFixed(1);
  return [
    `${f(a[0] + nx * w0)},${f(a[1] + ny * w0)}`,
    `${f(b[0] + nx * w1)},${f(b[1] + ny * w1)}`,
    `${f(b[0] - nx * w1)},${f(b[1] - ny * w1)}`,
    `${f(a[0] - nx * w0)},${f(a[1] - ny * w0)}`,
  ].join(" ");
}

/* ─── Shaped pass — pitch-space geometry precomputed once ─── */
export interface Shaped {
  id: number;
  raw: PassEvent;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  dist: number;
  cell: number;
  ok: boolean;
  keyP: boolean;
  prog: boolean;
  corner: boolean;
  from: string;
  to: string;
}

/** Stable empty list, so flow mode doesn't hand the memos a fresh array. */
export const NO_PASSES: Shaped[] = [];

/* ─── Corner detection — coordinate heuristic ───
 * Corners are kicked from the attacking corner flag in WhoScored coords:
 *   x ≈ 100 AND (y ≈ 0 OR y ≈ 100). Tolerance of 1 absorbs jitter.
 */
export function isCorner(p: PassEvent): boolean {
  return p.x >= 99 && (p.y <= 1 || p.y >= 99);
}

export function shape(passes: PassEvent[]): Shaped[] {
  return passes.map((p, i) => {
    const sx = toPitchX(p.x);
    const sy = toPitchY(p.y);
    const ex = toPitchX(p.end_x);
    const ey = toPitchY(p.end_y);
    return {
      id: i,
      raw: p,
      sx,
      sy,
      ex,
      ey,
      dist: Math.hypot(ex - sx, ey - sy),
      cell: cellOf(sx, sy),
      ok: p.outcome === "Successful",
      keyP: p.is_key_pass,
      prog: p.is_progressive,
      corner: isCorner(p),
      from: zoneName(sx, sy),
      to: zoneName(ex, ey),
    };
  });
}

/** Same composite key `extractMatches` builds, so a pass can find its fixture. */
export const matchKeyOf = (p: PassEvent) =>
  `${p.home_team}|${p.away_team}|${p.match_date}`;

/* ─── Zone summary ───
 * Projection-free: counts, accuracy and the mean direction of every zone.
 * Each card turns these into rects and arrows with its own projection.
 */
export interface ZoneStat {
  i: number;
  col: number;
  row: number;
  n: number;
  /** Share of the busiest zone, 0..1 — drives fill alpha and arrow width. */
  t: number;
  acc: number;
  /** Unit mean direction of passes leaving the zone, in pitch space. */
  ux: number;
  uy: number;
  /** Arrow length in pitch units. */
  armLen: number;
  /** Zones with fewer than 3 passes get no arrow — too little to average. */
  hasArrow: boolean;
}

export function zoneStats(layer: Shaped[]): ZoneStat[] {
  const groups: Shaped[][] = Array.from({ length: COLS * ROWS }, () => []);
  for (const p of layer) groups[p.cell].push(p);
  const max = Math.max(1, ...groups.map((g) => g.length));

  return groups.map((g, i) => {
    let mx = 0;
    let my = 0;
    let ml = 0;
    for (const p of g) {
      mx += p.ex - p.sx;
      my += p.ey - p.sy;
      ml += p.dist;
    }
    const len = Math.hypot(mx, my) || 1;
    return {
      i,
      col: i % COLS,
      row: Math.floor(i / COLS),
      n: g.length,
      t: g.length / max,
      acc: g.length ? g.filter((p) => p.ok).length / g.length : 0,
      ux: mx / len,
      uy: my / len,
      // Arrow length tracks the zone's mean pass length, capped so a
      // long-ball zone doesn't spear across three neighbours.
      armLen: g.length ? clamp((ml / g.length) * 0.5, 6, 13) : 0,
      hasArrow: g.length >= 3,
    };
  });
}

/* ─── Drawn zone cell ─── */
export interface ZoneRect {
  i: number;
  n: number;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  stroke: string;
  sw: number;
}

export function zoneRects(
  stats: ZoneStat[],
  proj: Projection,
  accent: string,
  selectedZone: number | null,
  hoverZone: number | null,
): ZoneRect[] {
  return stats.map((z) => {
    const a = proj.project(z.col * CELL_X, z.row * CELL_Y);
    const b = proj.project((z.col + 1) * CELL_X, (z.row + 1) * CELL_Y);
    const on = selectedZone === z.i;
    const hov = hoverZone === z.i;
    const dim = selectedZone !== null && !on;
    return {
      i: z.i,
      n: z.n,
      x: Math.min(a[0], b[0]),
      y: Math.min(a[1], b[1]),
      w: Math.abs(b[0] - a[0]),
      h: Math.abs(b[1] - a[1]),
      fill: on
        ? withAlpha(accent, 0.12)
        : dim
          ? "rgba(0,0,0,0)"
          : hov
            ? "rgba(255,255,255,0.05)"
            : z.n
              ? withAlpha(accent, Number((0.03 + 0.2 * z.t).toFixed(3)))
              : "rgba(0,0,0,0)",
      stroke: on ? withAlpha(accent, 0.7) : "rgba(255,255,255,0.035)",
      sw: on ? 1.5 : 1,
    };
  });
}

/* ─── Drawn flow arrow ─── */
export interface FlowArrow {
  i: number;
  pts: string;
  ex: number;
  ey: number;
  er: number;
  op: number;
}

export function flowArrows(stats: ZoneStat[], proj: Projection): FlowArrow[] {
  const out: FlowArrow[] = [];
  for (const z of stats) {
    if (!z.hasArrow) continue;
    const cx = z.col * CELL_X + CELL_X / 2;
    const cy = z.row * CELL_Y + CELL_Y / 2;
    const a = proj.project(cx - (z.ux * z.armLen) / 2, cy - (z.uy * z.armLen) / 2);
    const b = proj.project(cx + (z.ux * z.armLen) / 2, cy + (z.uy * z.armLen) / 2);
    const w1 = proj.arrowBase + 7 * Math.sqrt(z.t);
    out.push({
      i: z.i,
      pts: wedge(a, b, 1, w1),
      ex: b[0],
      ey: b[1],
      er: w1 * 0.9,
      // Accuracy maps 60%→100% onto the visible opacity range; below 60%
      // everything bottoms out at 0.28 rather than vanishing.
      op: Number((0.28 + 0.72 * clamp((z.acc - 0.6) / 0.35, 0, 1)).toFixed(2)),
    });
  }
  return out;
}

/* ─── Drawn individual pass ─── */
export interface PassShape {
  id: number;
  pts: string;
  fill: string;
  op: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  er: number;
}

export function passShapes(
  shown: Shaped[],
  proj: Projection,
  accent: string,
  sel: number | null,
  /** Phone strokes are 1.35× so a single pass stays tappable. */
  mobile: boolean,
  /** Everything at once with nothing picked is a wall — halve it. */
  fadeAll: boolean,
): PassShape[] {
  return shown.map((p) => {
    const isSel = sel === p.id;
    let op = p.ok ? 0.9 : 0.55;
    if (sel !== null && !isSel) op = Math.min(op, 0.14);
    if (fadeAll && sel === null) op *= 0.5;
    const w1 = mobile
      ? (isSel ? 4.2 : p.keyP ? 3 : 2.3) * 1.35
      : isSel
        ? 3.2
        : p.keyP
          ? 2
          : 1.4;
    const a = proj.project(p.sx, p.sy);
    const b = proj.project(p.ex, p.ey);
    return {
      id: p.id,
      pts: wedge(a, b, 0.5, w1),
      fill: colourOf(p, accent),
      op: isSel ? 1 : op,
      x1: a[0],
      y1: a[1],
      x2: b[0],
      y2: b[1],
      er: w1 * 0.95,
    };
  });
}

/* ─── Selection ring + destination label ─── */
export interface Ring {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  col: string;
  tx: number;
  ty: number;
  anchor: "start" | "end";
  label: string;
}

export function ringFor(
  selected: Shaped | null,
  proj: Projection,
  accent: string,
): Ring | null {
  if (!selected) return null;
  const a = proj.project(selected.sx, selected.sy);
  const b = proj.project(selected.ex, selected.ey);
  // Flip the label inside when the endpoint is near the right edge, or it
  // gets clipped by the viewBox.
  const right = b[0] < proj.vbW - 110;
  return {
    x1: a[0],
    y1: a[1],
    x2: b[0],
    y2: b[1],
    col: colourOf(selected, accent),
    tx: right ? b[0] + 18 : b[0] - 18,
    ty: b[1] + 4,
    anchor: right ? "start" : "end",
    label: selected.ok ? selected.to : "Lost",
  };
}
