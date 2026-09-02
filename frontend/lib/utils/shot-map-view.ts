import type { Shot } from "@/types/feed";

/* ═══════════════════════════════════════════════════════════
   PITCH GEOMETRY — upright, cropped to the attacking end

   One SVG unit = 0.1 m, so every marking below is the real
   dimension × 10 and the crop can be resized without distorting
   anything. The goal sits above y=0 in negative space, which is
   why the viewBox starts behind the line.

   Shared by the mobile and desktop shot maps so the two views
   can never drift out of alignment with each other.
   ═══════════════════════════════════════════════════════════ */
export const U = 10;                    // units per metre
export const PITCH_W = 68 * U;          // 680 — touchline to touchline
export const GOAL_DEPTH = 30;           // 3 m of net drawn behind the line
export const MIN_DEPTH = 386;           // 38.6 m — the default attacking-third crop
export const MAX_DEPTH = 52.5 * U;      // never show more than our own half

export const PA_W = 40.32 * U;          // penalty area
export const PA_D = 16.5 * U;
export const PA_X = (PITCH_W - PA_W) / 2;
export const SY_W = 18.32 * U;          // six-yard box
export const SY_D = 5.5 * U;
export const SY_X = (PITCH_W - SY_W) / 2;
export const GOAL_W = 7.32 * U;
export const GOAL_X = (PITCH_W - GOAL_W) / 2;
export const PEN_SPOT = 11 * U;
export const ARC_R = 9.15 * U;

/* WHY EVERY MAPPER BELOW FLIPS y.
 *
 * In both providers' coordinates, y = 0 is the RIGHT touchline as the
 * attacking team faces it. Screen x = 0 is the LEFT of the image. Feeding one
 * straight into the other mirrors the pitch, so every shot appeared on the
 * wrong wing.
 *
 * Confirmed two ways. Foden plays AMR and takes his corners from y <= 1, so
 * low y is the right flank; and Understat and WhoScored agree shot for shot
 * (Mbeumo v Ipswich: 0.469/47, 0.499/52, 0.419/42, 0.276/28, 0.329/33), so the
 * one convention covers both.
 *
 * The WhoScored-based maps -- pass, defensive actions, dribbles, heatmap --
 * already invert with (100 - y) and are correct. Only the Understat shot maps
 * were missing it. */

/** Understat y (0..1, 0 = RIGHT touchline) → SVG x. */
export function shotX(uy: number): number {
  return (1 - uy) * PITCH_W;
}
/** Understat x (0..1 along the pitch, 1 = goal line) → SVG y. */
export function shotY(ux: number): number {
  return (1 - ux) * 105 * U;
}

/**
 * Regions matching `classifyZone`'s thresholds, used to shade the pitch when a
 * zone row is active. Indicative only — which dots dim is decided by
 * `classifyZone` per shot, not by these rectangles.
 */
export const ZONE_RECTS: Record<string, { x: number; y: number; w: number; h: number }[]> = {
  "6-Yard Box": [{ x: SY_X, y: 0, w: SY_W, h: SY_D }],
  "Box (Central)": [{ x: (34 - 7) * U, y: 0, w: 14 * U, h: PA_D }],
  "Box (Left)": [{ x: PA_X, y: 0, w: (34 - 7) * U - PA_X, h: PA_D }],
  "Box (Right)": [{ x: (34 + 7) * U, y: 0, w: PA_X + PA_W - (34 + 7) * U, h: PA_D }],
  "Edge of Box": [
    { x: 0, y: 0, w: PA_X, h: 24 * U },
    { x: PA_X + PA_W, y: 0, w: PA_X, h: 24 * U },
    { x: 0, y: PA_D, w: PITCH_W, h: 24 * U - PA_D },
  ],
};

/**
 * Rectangles for one zone. "Outside Box" is everything beyond 24 m, so its
 * extent depends on how far the pitch is currently cropped — it can't be a
 * constant like the rest, which is why it lives here rather than in
 * ZONE_RECTS.
 */
export function zoneRectsFor(zone: string, depth: number) {
  if (zone === "Outside Box") {
    const y = 24 * U;
    return depth > y ? [{ x: 0, y, w: PITCH_W, h: depth - y }] : [];
  }
  return ZONE_RECTS[zone];
}

export const ZONE_ORDER = [
  "6-Yard Box",
  "Box (Central)",
  "Box (Left)",
  "Box (Right)",
  "Edge of Box",
  "Outside Box",
];

/* ─── Outcome colours (mirrors the design-system shot tokens) ─── */
export const SAVED_COL = "#4A90D9";
export const POST_COL = "#D4637A";
export const MISS_FILL = "rgba(96,96,120,0.55)";
export const MISS_STROKE = "rgba(96,96,120,0.8)";
export const OWN_GOAL_COL = "#F4516C";

export const isOwnGoal = (s: Shot) => s.is_own_goal === true;

export type Outcome = "goal" | "own" | "saved" | "post" | "missed";

export function outcomeOf(s: Shot): Outcome {
  if (s.result === "Goal") return isOwnGoal(s) ? "own" : "goal";
  if (s.result === "SavedShot") return "saved";
  if (s.result === "ShotOnPost") return "post";
  return "missed";
}

export function outcomeFill(o: Outcome, accent: string): string {
  if (o === "goal") return accent;
  if (o === "own") return OWN_GOAL_COL;
  if (o === "saved") return SAVED_COL + "55";
  if (o === "post") return POST_COL + "55";
  return MISS_FILL;
}

export function outcomeStroke(o: Outcome): string {
  if (o === "goal") return "#ffd5ce";
  if (o === "own") return OWN_GOAL_COL;
  if (o === "saved") return SAVED_COL;
  if (o === "post") return POST_COL;
  return MISS_STROKE;
}

/**
 * Radius used when dot size is switched off as an encoding. Roughly the
 * xG-scaled size of a ~0.06 xG chance, so a uniform map reads at about the
 * same visual density as the graduated one.
 */
export const UNIFORM_R = 10;

export type ShotFilter = "ALL" | "GOALS" | "ON TARGET" | "BIG CHANCES";
export const FILTERS: ShotFilter[] = ["ALL", "GOALS", "ON TARGET", "BIG CHANCES"];
/** Opta's big-chance threshold. Applied to xG since we have no flag for it. */
export const BIG_CHANCE_XG = 0.2;

/* ─── Season derivation ─────────────────────────────────────
   European seasons straddle the new year, so the season a match
   belongs to is its year when played in July or later, and the
   previous year otherwise. Derived from match_date because
   get_player_shots does not return a season column.
   ─────────────────────────────────────────────────────────── */
export function seasonStartYear(matchDate: string): number {
  const d = new Date(matchDate + "T00:00:00");
  return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
}

export function seasonLabel(startYear: number): string {
  return `${startYear}/${String(startYear + 1).slice(2)}`;
}
