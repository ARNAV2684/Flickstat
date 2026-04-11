import type { Shot } from "@/types/feed";

/* ─── Result → colour mapping ─── */
export const COL = {
  Goal: "#00E676",
  SavedShot: "#FF9F43",
  ShotOnPost: "#FF6B6B",
  Miss: "rgba(150,150,160,0.30)",
};

export function resultColour(result: string): string {
  if (result === "Goal") return COL.Goal;
  if (result === "SavedShot") return COL.SavedShot;
  if (result === "ShotOnPost") return COL.ShotOnPost;
  return COL.Miss;
}

export function resultLabel(result: string): string {
  switch (result) {
    case "Goal": return "Goal";
    case "SavedShot": return "Saved";
    case "ShotOnPost": return "Post";
    case "BlockedShot": return "Blocked";
    case "MissedShots": return "Missed";
    default: return result;
  }
}

/* ─── Zone classification (Understat coords 0-1) ─── */
export function classifyZone(x: number, y: number): string {
  const pitchX = x * 105;
  const pitchY = y * 68;
  const distFromGoalLine = 105 - pitchX;
  const distFromCentre = Math.abs(pitchY - 34);

  if (distFromGoalLine <= 5.5 && distFromCentre <= 9.16) return "6-Yard Box";
  if (distFromGoalLine <= 16.5 && distFromCentre <= 20.16) {
    if (pitchY < 34 - 7) return "Box (Left)";
    if (pitchY > 34 + 7) return "Box (Right)";
    return "Box (Central)";
  }
  if (distFromGoalLine <= 24) return "Edge of Box";
  return "Outside Box";
}

/* ─── Coordinate mappers (Understat → SVG, attacking half, goal on right) ─── */

/** Understat x (0.5–1.0) → SVG x */
export function toSvgX(ux: number, padX: number, pitchW: number): number {
  const mapped = (ux - 0.5) * 2;
  return padX + mapped * pitchW;
}

/** Understat y (0–1, top→bottom) → SVG y */
export function toSvgY(uy: number, padY: number, pitchH: number): number {
  return padY + uy * pitchH;
}

/* ─── Layer helpers ─── */
export function splitLayers(shots: Shot[]) {
  return {
    missedBlocked: shots.filter(
      (s) => s.result === "MissedShots" || s.result === "BlockedShot",
    ),
    saved: shots.filter((s) => s.result === "SavedShot"),
    posts: shots.filter((s) => s.result === "ShotOnPost"),
    goalShots: shots.filter((s) => s.result === "Goal"),
  };
}

/* ─── Situation / Body part labels ─── */
export const SITUATION_LABELS: Record<string, string> = {
  OpenPlay: "Open Play",
  FromCorner: "Corner",
  SetPiece: "Set Piece",
  DirectFreekick: "Free Kick",
  Penalty: "Penalty",
};

export const BODY_LABELS: Record<string, string> = {
  RightFoot: "Right",
  LeftFoot: "Left",
  Head: "Head",
  OtherBodyPart: "Other",
};
