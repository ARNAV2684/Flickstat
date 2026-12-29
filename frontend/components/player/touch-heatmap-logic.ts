/**
 * The touch heatmap's pure helpers: corner filter, event categories, zone
 * names and the header stats. They live outside the "use client" component
 * so server code (the viz API in lib/viz) counts touches exactly as the card
 * does. touch-heatmap.tsx re-exports them, so existing imports still work.
 */
import type { TouchEvent, HeatmapFilter } from "@/types/player";

/**
 * Filter out corner-flag touches.
 *
 * Corner kicks are taken from the four pitch corners — (0,0), (0,100),
 * (100,0), (100,100) in WhoScored's 0-100 normalised coords. A
 * corner-taker (Bruno, Trent, Foden) racks up dozens of touches at
 * those exact points over a season, which renders as a hot red blob
 * sitting on top of the corner flag in the heatmap. That's misleading
 * — those aren't operating-zone touches, they're set-piece deliveries.
 *
 * The 3-unit threshold catches corner kicks (which land within 1-2
 * units of the flag) while leaving open-play touches alone:
 *
 *   - Throw-ins (sideline, mid-pitch) — y near edge but x mid-pitch,
 *     so AND condition fails. Survive.
 *   - Goal kicks (endline, mid-goal) — x near edge but y mid-pitch,
 *     so AND condition fails. Survive.
 *   - Wing runs to the corner during open play — possible but
 *     numerically negligible vs corner-kick volume.
 *
 * Filter applies to BOTH the heatmap render path AND the header
 * stats (touch count, main zone, att-half %) so the visual and the
 * numbers stay internally consistent. Header subtitle calls this out
 * explicitly with "excl. corners".
 */
export function isLikelyCornerKick(t: { x: number; y: number }): boolean {
  const NEAR_CORNER = 3;
  return (
    (t.x <= NEAR_CORNER || t.x >= 100 - NEAR_CORNER) &&
    (t.y <= NEAR_CORNER || t.y >= 100 - NEAR_CORNER)
  );
}

/* ─── Event type → filter category mapping ─── */
export function eventToFilter(eventType: string): HeatmapFilter {
  switch (eventType) {
    case "Pass":
      return "pass";
    case "BallTouch":
    case "BallRecovery":
      return "carry";
    case "SavedShot":
    case "MissedShots":
    case "Goal":
    case "ShotOnPost":
      return "shot";
    case "TakeOn":
      return "dribble";
    case "Tackle":
    case "Interception":
    case "Clearance":
    case "Aerial":
    case "Challenge":
      return "defensive";
    default:
      return "all";
  }
}

/* ─── Zone classification from WS coords (0-100) ─── */
export interface ZoneInfo {
  full: string;
  abbr: string;
}

export function classifyZone(x: number, y: number): ZoneInfo {
  // x: 0 = own goal, 100 = opponent goal
  // WS y-axis: 0 = right side of pitch, 100 = left side (inverted)
  const flippedY = 100 - y;
  const isLeft = flippedY < 33;
  const isRight = flippedY > 67;

  if (x >= 83) {
    if (y >= 30 && y <= 70) return { full: "Box", abbr: "Box" };
    return isLeft ? { full: "Left wing (final third)", abbr: "LW" } : { full: "Right wing (final third)", abbr: "RW" };
  }
  if (x >= 66) {
    if (isLeft) return { full: "Left half-space", abbr: "LHS" };
    if (isRight) return { full: "Right half-space", abbr: "RHS" };
    return { full: "AMC", abbr: "AMC" };
  }
  if (x >= 50) {
    if (isLeft) return { full: "Left midfield", abbr: "LM" };
    if (isRight) return { full: "Right midfield", abbr: "RM" };
    return { full: "Central midfield", abbr: "CM" };
  }
  if (x >= 33) {
    if (isLeft) return { full: "Left deep", abbr: "LD" };
    if (isRight) return { full: "Right deep", abbr: "RD" };
    return { full: "Defensive midfield", abbr: "DM" };
  }
  if (x >= 17) {
    if (isLeft) return { full: "Left CB zone", abbr: "LCB" };
    if (isRight) return { full: "Right CB zone", abbr: "RCB" };
    return { full: "Centre-back", abbr: "CB" };
  }
  return { full: "Goalkeeper zone", abbr: "GK" };
}

/* ─── Compute header stats ─── */
export function computeStats(
  touches: TouchEvent[],
  filter: HeatmapFilter,
  isGoalkeeper: boolean,
) {
  const filtered =
    filter === "all"
      ? touches
      : touches.filter((t) => eventToFilter(t.event_type) === filter);

  const total = filtered.length;
  const attHalf = filtered.filter((t) => t.x >= 50).length;
  const attPct = total > 0 ? Math.round((attHalf / total) * 100) : 0;

  // Dominant zone — track by abbreviation.
  // For outfield players, deep-defending touches (classifyZone → "GK") are
  // re-attributed to the nearest CB band so the label reads as real
  // defensive work (e.g. Tarkowski's own-box clearances show as "CB", not
  // "GK").
  const zoneCounts: Record<string, number> = {};
  for (const t of filtered) {
    let z = classifyZone(t.x, t.y);
    if (!isGoalkeeper && z.abbr === "GK") {
      const flippedY = 100 - t.y;
      if (flippedY < 33) z = { full: "Left CB zone", abbr: "LCB" };
      else if (flippedY > 67) z = { full: "Right CB zone", abbr: "RCB" };
      else z = { full: "Centre-back", abbr: "CB" };
    }
    zoneCounts[z.abbr] = (zoneCounts[z.abbr] || 0) + 1;
  }
  const mainZone =
    Object.entries(zoneCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";

  return { total, attPct, mainZone };
}
