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

/**
 * Position-bucket short/long form converters.
 *
 * The codebase has two parallel forms for buckets:
 *   - Long form (RadarData.position_category, STAT_GROUPS keys, the
 *     PositionCategory type): "Forward" | "Midfielder" | "Defender"
 *     | "Goalkeeper"
 *   - Short form (SeasonScatterPlayer.position_cat): "GK" | "DEF"
 *     | "MID" | "FWD"
 *
 * The compare flow uses both — long form to pick the right stat
 * groups, short form to filter the search modal candidate list
 * (which reuses getSeasonScatter's short-form rows).
 */

export type PositionCategoryShort = "GK" | "DEF" | "MID" | "FWD";

const SHORT_TO_LONG: Record<PositionCategoryShort, PositionCategory> = {
  GK: "Goalkeeper",
  DEF: "Defender",
  MID: "Midfielder",
  FWD: "Forward",
};

const LONG_TO_SHORT: Record<PositionCategory, PositionCategoryShort> = {
  Goalkeeper: "GK",
  Defender: "DEF",
  Midfielder: "MID",
  Forward: "FWD",
};

export function shortToLong(s: PositionCategoryShort): PositionCategory {
  return SHORT_TO_LONG[s];
}

export function longToShort(l: PositionCategory): PositionCategoryShort {
  return LONG_TO_SHORT[l];
}
