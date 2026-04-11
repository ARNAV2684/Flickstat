import type { PositionCategory } from "@/types/player";

/**
 * Classify a player into one of four position categories.
 *
 * Uses the Transfermarkt `position` field as primary source (cleaner values
 * like "Right Winger", "Centre-Forward", "Attacking Midfield").
 * Falls back to WhoScored `positions_ws` only when `position` is null/empty.
 */
export function classifyPosition(
  positionsWs: string | null,
  position: string | null
): PositionCategory {
  // Primary: Transfermarkt position. Fallback: WhoScored positions_ws.
  const raw = (position ?? positionsWs ?? "").toLowerCase();

  // Forward: strikers, wingers
  if (
    raw.includes("centre-forward") ||
    raw.includes("winger") ||
    raw.includes("forward") ||
    raw.includes("f s") ||
    raw.includes("f m")
  ) {
    return "Forward";
  }

  // Goalkeeper (check before Defender — "goalkeeper" doesn't overlap)
  if (raw.includes("goalkeeper")) {
    return "Goalkeeper";
  }

  // Defender: centre-backs, full-backs
  if (
    raw.includes("centre-back") ||
    raw.includes("left-back") ||
    raw.includes("right-back") ||
    raw.includes("defender")
  ) {
    return "Defender";
  }

  // Midfielder: all midfield roles (central, defensive, attacking)
  if (
    raw.includes("midfield") ||
    raw.includes("midfielder") ||
    raw.includes("m s") ||
    raw.includes("d s")
  ) {
    return "Midfielder";
  }

  // Ultimate fallback
  return "Midfielder";
}
