import type { Chance, ChanceCreation } from "@/types/team";

/**
 * CHANCE CREATION — derived data.
 *
 * Same split as the other team cards: the arithmetic lives here, away from
 * the markup, because it is the part most likely to be wrong.
 */

export const COLS = 6;
export const ROWS = 5;

export type ChanceType = "all" | "open" | "set";
export type ChanceView = "zones" | "dots";

/**
 * Which band up the pitch a key pass was played from.
 *
 * THE BOTTOM BAND ABSORBS THE OWN HALF. The card draws the attacking half,
 * which is the right frame for chance creation, but 7% of key passes are
 * played from inside the club's own half and some from as deep as x = 3.3.
 * Clamping them into the bottom band keeps them counted and visible; letting
 * the map start at the halfway line would drop one chance in fourteen off the
 * bottom of the pitch without saying so.
 */
export function rowOf(chance: Chance): number {
  return Math.min(ROWS - 1, Math.max(0, Math.floor((chance.x - 50) / 10)));
}

export const ROW_LABEL = [
  "Halfway or deeper",
  "Middle third",
  "Final third",
  "Edge of the box",
  "In the box",
];

/**
 * Which channel, counting from the LEFT OF THE DRAWN PITCH.
 *
 * WhoScored's y = 0 is the RIGHT touchline, the convention this codebase
 * records in components/player/touch-heatmap.tsx. The pitch here is drawn
 * attacking upwards, so the right wing has to appear on the right of the
 * card: screen position runs on (100 - y), and this index follows it. That
 * way column 0 is the left wing both on screen and in the label, and the two
 * can never disagree.
 */
export function colOf(chance: Chance): number {
  return Math.min(COLS - 1, Math.max(0, Math.floor((100 - chance.y) / (100 / COLS))));
}

export const COL_LABEL = [
  "Left wing",
  "Left half-space",
  "Left centre",
  "Right centre",
  "Right half-space",
  "Right wing",
];

/** Three channels: left, centre, right. */
export function laneOf(chance: Chance): number {
  return Math.floor(colOf(chance) / 2);
}

export const LANE_LABEL = ["Left", "Centre", "Right"];

/** Where a chance sits on the drawn pitch, as percentages. */
export function plot(chance: Chance): { left: number; top: number } {
  return {
    left: ((100 - chance.y) / 100) * 100,
    // x = 50 at the bottom of the half-pitch, 100 at the goal line. Deeper
    // than halfway is pinned to the bottom edge rather than drawn off it.
    top: ((100 - Math.max(50, chance.x)) / 50) * 100,
  };
}

export function matchesType(chance: Chance, type: ChanceType): boolean {
  if (type === "all") return true;
  // A chance that did not bridge to Understat has no situation, so it is
  // counted in the totals and excluded from BOTH filters rather than guessed
  // into one of them.
  if (chance.situation === null) return false;
  const open = chance.situation === "OpenPlay";
  return type === "open" ? open : !open;
}

export interface Filters {
  type: ChanceType;
  lane: number | null;
  zone: string | null;
  creator: number | null;
}

export function zoneKey(chance: Chance): string {
  return `${rowOf(chance)}-${colOf(chance)}`;
}

export function applyFilters(all: Chance[], f: Filters): Chance[] {
  return all.filter((c) => {
    if (!matchesType(c, f.type)) return false;
    if (f.creator !== null && c.c !== f.creator) return false;
    if (f.lane !== null && laneOf(c) !== f.lane) return false;
    if (f.zone !== null && zoneKey(c) !== f.zone) return false;
    return true;
  });
}

/** Counts per grid cell, keyed "row-col". */
export function zoneCounts(chances: Chance[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of chances) {
    const k = zoneKey(c);
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

export interface Lane {
  index: number;
  label: string;
  count: number;
  pct: number;
}

/** The three channels, rounded so the percentages add up to 100. */
export function lanes(chances: Chance[]): Lane[] {
  const counts = [0, 0, 0];
  for (const c of chances) counts[laneOf(c)]++;
  const total = counts.reduce((a, b) => a + b, 0);

  const exact = counts.map((n) => (total > 0 ? (n / total) * 100 : 0));
  const pct = exact.map(Math.floor);
  const left = total > 0 ? 100 - pct.reduce((a, b) => a + b, 0) : 0;
  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < left; k++) pct[order[k % order.length].i]++;

  return counts.map((count, index) => ({
    index,
    label: LANE_LABEL[index],
    count,
    pct: pct[index],
  }));
}

export interface Summary {
  count: number;
  goals: number;
  onTarget: number;
  /** Null when no chance in the selection bridged to an xG figure. */
  xg: number | null;
}

export function summarise(chances: Chance[]): Summary {
  let goals = 0;
  let onTarget = 0;
  let xg = 0;
  let withXg = 0;

  for (const c of chances) {
    if (c.outcome === "goal") goals++;
    if (c.outcome === "goal" || c.outcome === "on") onTarget++;
    if (c.xg !== null) {
      xg += c.xg;
      withXg++;
    }
  }

  return { count: chances.length, goals, onTarget, xg: withXg > 0 ? xg : null };
}

export interface Creator {
  index: number;
  name: string;
  count: number;
}

/** Top creators in the current selection, most chances first. */
export function creators(
  chances: Chance[],
  names: string[],
  limit = 6,
): Creator[] {
  const counts = new Map<number, number>();
  for (const c of chances) {
    if (c.c === null) continue;
    counts.set(c.c, (counts.get(c.c) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([index, count]) => ({ index, name: names[index] ?? "Unknown", count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** The heading over the panel, naming whatever is currently filtered. */
export function selectionTitle(f: Filters, names: string[]): string {
  const parts: string[] = [];

  if (f.zone) {
    const [row, col] = f.zone.split("-").map(Number);
    parts.push(`${COL_LABEL[col]} · ${ROW_LABEL[row]}`);
  } else if (f.lane !== null) {
    parts.push(`${LANE_LABEL[f.lane]} channel`);
  } else {
    parts.push("All chances");
  }

  if (f.creator !== null && names[f.creator]) {
    return `${names[f.creator]} · ${parts[0]}`;
  }
  return parts[0];
}

export function isFiltered(f: Filters): boolean {
  return f.lane !== null || f.zone !== null || f.creator !== null;
}

export function matchLabel(data: ChanceCreation, chance: Chance): string {
  const m = data.matches[chance.m];
  if (!m) return "";
  return `${m.is_home ? "v" : "away to"} ${m.opponent}`;
}

export const OUTCOME_LABEL: Record<string, string> = {
  goal: "Goal",
  on: "On target",
  off: "Off target",
};

/** "Open play", or the set piece it came from, in readable form. */
export function situationLabel(situation: string | null): string {
  switch (situation) {
    case "OpenPlay": return "Open play";
    case "FromCorner": return "From a corner";
    case "SetPiece": return "Set piece";
    case "DirectFreekick": return "Free kick";
    case "Penalty": return "Penalty";
    default: return "Unknown origin";
  }
}
