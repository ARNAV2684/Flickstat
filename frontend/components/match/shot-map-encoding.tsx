import type { MatchShot } from "@/types/match";
import { OWN_GOAL_COL } from "@/lib/utils/shot-map-view";

/**
 * The match shot map's visual encoding, shared by the map (shot-map.tsx) and
 * its detail panel (shot-details.tsx) so a dot, its legend chip, its list row
 * and its panel glyph can never disagree.
 *
 * The player-profile map encodes outcome by colour; a match needs colour for
 * the team, so outcome moves to the fill: solid = goal, tinted = saved, faint
 * ring = missed (wide, blocked or woodwork). Own goals keep their red and add
 * a cross, so they never read as a red team's goal.
 */

export type Side = "h" | "a";
export type Kind = "goal" | "own" | "on" | "off";

/** One shot, resolved for display. `id` is its index in the input array. */
export interface Entry {
  id: number;
  s: MatchShot;
  kind: Kind;
  xg: number;
  colour: string;
  team: string;
}

/** Understat's raw result for an own goal is "OwnGoal" (EPL); BSD sends
 *  "Goal" + `is_own_goal` (WC). Both must land on "own" — falling through
 *  would draw a goal as a faint miss. */
export const kindOf = (s: MatchShot): Kind =>
  s.is_own_goal || s.result === "OwnGoal"
    ? "own"
    : s.result === "Goal"
      ? "goal"
      : s.result === "SavedShot"
        ? "on"
        : "off";

/** Themed ink — SVG presentation attributes don't resolve var(), so anything
 *  built from this goes through `style`, never a bare attribute. */
export const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;

/** Team colour at a given strength. color-mix rather than a hex alpha suffix,
 *  so it holds for whatever colour format the caller passes. */
export const tint = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

export function dotPaint(kind: Kind, colour: string) {
  if (kind === "goal") return { fill: colour, stroke: ink(0.9) };
  if (kind === "own") return { fill: OWN_GOAL_COL, stroke: ink(0.9) };
  if (kind === "on") return { fill: tint(colour, 45), stroke: colour };
  return { fill: tint(colour, 6), stroke: colour };
}

/** What happened to the shot, in words. `gk` names the keeper on a save. */
export function outcomeText(e: Entry, gk: string | null = null): string {
  if (e.kind === "goal") return "Goal";
  if (e.kind === "own") return "Own goal";
  if (e.kind === "on") return gk ? `Saved by ${gk}` : "Saved";
  if (e.s.result === "ShotOnPost") return "Hit the woodwork";
  if (e.s.result === "BlockedShot") return "Blocked";
  return "Off target";
}

/** Long-range efforts clamp to halfway so they stay on the drawn pitch. */
export function clampX(x: number) {
  return Math.max(0.5, Math.min(1, x));
}
export function clampY(y: number) {
  return Math.max(0, Math.min(1, y));
}

/* ─── A 12px sample of a dot's encoding. Two colours split it down the
       middle (the legend); one colour is a single team's dot (list, panel). ─── */
export function Glyph({ kind, colours }: { kind: Kind; colours: string[] }) {
  const strokeWidth = kind === "goal" || kind === "own" ? 1.75 : 1.5;
  const [a, b = a] = colours;
  const pa = dotPaint(kind, a);
  const pb = dotPaint(kind, b);
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" className="shrink-0" aria-hidden>
      {a === b ? (
        <circle cx="6" cy="6" r="4.75" strokeWidth={strokeWidth} style={{ fill: pa.fill, stroke: pa.stroke }} />
      ) : (
        <>
          <path d="M6 1.25 A4.75 4.75 0 0 0 6 10.75 Z" style={{ fill: pa.fill }} />
          <path d="M6 1.25 A4.75 4.75 0 0 1 6 10.75 Z" style={{ fill: pb.fill }} />
          <path d="M6 1.25 A4.75 4.75 0 0 0 6 10.75" strokeWidth={strokeWidth} style={{ fill: "none", stroke: pa.stroke }} />
          <path d="M6 1.25 A4.75 4.75 0 0 1 6 10.75" strokeWidth={strokeWidth} style={{ fill: "none", stroke: pb.stroke }} />
        </>
      )}
      {kind === "own" && (
        <path d="M4 4 L8 8 M8 4 L4 8" strokeWidth={1.25} strokeLinecap="round" style={{ fill: "none", stroke: "#fff" }} />
      )}
    </svg>
  );
}
