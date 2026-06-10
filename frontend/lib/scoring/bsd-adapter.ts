import type { ShotDotPrediction, ShotMapPayload } from "@/types/prediction";

/**
 * BSD shot → canonical MatchShot space (x 0.5–1 attacking half, y 0–1).
 * Derived + confirmed from event 206693 (Morocco–Norway). See spec §3.1:
 *  - pos.x = distance from attacked goal (0 at goal) → x = 1 - pos.x/100
 *  - pos.y = lateral (50 = centre), high = LEFT wing
 *  - both teams attack toward x=0, so no per-team mirroring
 *
 * FLIP_Y: our shot-map.tsx attacks right (component top = left wing), so the
 * left-high-y BSD value must invert to land on the correct side. This is the
 * one value to confirm with a visual diff against BSD's own shot cards before
 * launch; flip it here if the overlay renders mirrored. Scoring is internally
 * consistent either way, but the overlay-vs-reality match depends on it.
 */
export const FLIP_Y = true;

export type BsdShotType = "goal" | "save" | "miss" | "block";

export interface BsdShot {
  pos: { x: number; y: number; z?: number };
  home: boolean;
  type: BsdShotType;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function bsdShotToDot(s: BsdShot): ShotDotPrediction {
  const x = clamp(1 - s.pos.x / 100, 0.5, 1);
  const yRaw = s.pos.y / 100;
  const y = clamp(FLIP_Y ? 1 - yRaw : yRaw, 0, 1);
  return { x, y, isGoal: s.type === "goal" };
}

/** Convert a BSD shotmap array into our canonical home/away actual payload. */
export function bsdShotmapToActual(shots: BsdShot[]): ShotMapPayload {
  const home: ShotDotPrediction[] = [];
  const away: ShotDotPrediction[] = [];
  for (const s of shots) (s.home ? home : away).push(bsdShotToDot(s));
  return { home, away };
}
