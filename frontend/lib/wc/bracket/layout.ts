/**
 * World Cup 2026 — semantic-zoom bracket: pure layout math + per-zoom config.
 * --------------------------------------------------------------------------
 * No React, no DOM — just numbers, so the canvas and the SVG connector layer
 * read positions from the SAME source of truth (no measuring/refs needed).
 *
 * The knockout tree is laid out deterministically: each round is a column of
 * fixed width; node `i` of a round with `n` nodes is vertically centred at
 * `H·(i+0.5)/n` (classic bracket alignment — a node sits at the midpoint of
 * its two feeders in the previous round). Driving everything off a single
 * `zoomLevel` lets the three density states (Â§7) cross-fade by interpolating
 * these constants rather than unmounting anything.
 */

import type { RoundKey } from "./types";

export type ZoomLevel = 1 | 2 | 3;

/** How much detail each density level renders + the sizing it implies. */
export interface ZoomConfig {
  /** Knockout node width (px). */
  nodeWidth: number;
  /** Vertical slot per R32 node (px) — sets total tree height H = rowHeight·16. */
  rowHeight: number;
  /** Rendered node height (px); < rowHeight so slots have breathing room. */
  nodeHeight: number;
  /** Horizontal gap between round columns (px) — room for connector elbows. */
  colGap: number;
  /** Width of the leftmost groups block (px). */
  groupsWidth: number;
  /** Knockout label density. */
  knockoutLabel: "full" | "short" | "code";
  /** Group standings density. */
  groupDetail: "full" | "pts" | "code";
  /** Show fixture date headers on knockout nodes. */
  showDates: boolean;
  /** Body font size for node/standings text (px). */
  fontPx: number;
  /** Team badge size (px). */
  badgePx: number;
}

/** R32 has 16 nodes — the tallest round, so it sets the tree height. */
export const R32_COUNT = 16;

/** Knockout rounds left→right (third-place is handled separately, beside F). */
export const ROUND_SEQ: { key: Exclude<RoundKey, "3P">; count: number }[] = [
  { key: "R32", count: 16 },
  { key: "R16", count: 8 },
  { key: "QF", count: 4 },
  { key: "SF", count: 2 },
  { key: "F", count: 1 },
];

/** Round tab labels for the scrubber (timeline order, including Groups). */
export const ROUND_TABS: { key: RoundKey | "GS"; short: string; full: string }[] =
  [
    { key: "GS", short: "GS", full: "Group Stage" },
    { key: "R32", short: "R32", full: "Round of 32" },
    { key: "R16", short: "R16", full: "Round of 16" },
    { key: "QF", short: "QF", full: "Quarter-finals" },
    { key: "SF", short: "SF", full: "Semi-finals" },
    { key: "F", short: "F", full: "Final" },
  ];

/** The three density presets (L2 is the default landing state). */
export const ZOOM: Record<ZoomLevel, ZoomConfig> = {
  1: {
    nodeWidth: 216,
    rowHeight: 86,
    nodeHeight: 60,
    colGap: 56,
    groupsWidth: 300,
    knockoutLabel: "full",
    groupDetail: "full",
    showDates: true,
    fontPx: 13,
    badgePx: 20,
  },
  2: {
    nodeWidth: 168,
    rowHeight: 62,
    nodeHeight: 48,
    colGap: 40,
    groupsWidth: 248,
    knockoutLabel: "short",
    groupDetail: "pts",
    showDates: true,
    fontPx: 12.5,
    badgePx: 18,
  },
  3: {
    nodeWidth: 116,
    rowHeight: 44,
    nodeHeight: 36,
    colGap: 26,
    groupsWidth: 156,
    knockoutLabel: "code",
    groupDetail: "code",
    showDates: false,
    fontPx: 11,
    badgePx: 14,
  },
};

/** Total knockout-tree height for a level (the R32 column defines it). */
export function knockoutHeight(cfg: ZoomConfig): number {
  return cfg.rowHeight * R32_COUNT;
}

/** Left/right x of a knockout round column (0-based round index in ROUND_SEQ).
 *  The groups block occupies [0, groupsWidth]; rounds start after one colGap. */
export function roundX(
  cfg: ZoomConfig,
  roundIndex: number,
): { left: number; right: number } {
  const left =
    cfg.groupsWidth + cfg.colGap + roundIndex * (cfg.nodeWidth + cfg.colGap);
  return { left, right: left + cfg.nodeWidth };
}

/** Vertical centre of node `i` within a round of `n` nodes (height H). */
export function nodeCenterY(H: number, n: number, i: number): number {
  return (H * (i + 0.5)) / n;
}

/** Full canvas width: groups block + all five knockout columns. */
export function canvasWidth(cfg: ZoomConfig): number {
  const last = roundX(cfg, ROUND_SEQ.length - 1);
  return last.right + cfg.colGap;
}

/** Horizontal centre (content coords) of a scrubber tab's column — used to
 *  smooth-scroll a round into focus. "GS" maps to the groups block centre. */
export function tabCenterX(cfg: ZoomConfig, key: RoundKey | "GS"): number {
  if (key === "GS") return cfg.groupsWidth / 2;
  const idx = ROUND_SEQ.findIndex((r) => r.key === key);
  if (idx < 0) return 0;
  const { left, right } = roundX(cfg, idx);
  return (left + right) / 2;
}

/**
 * Shorten a seed/slot label for the current density. Full text should be kept
 * in a `title`/tooltip by the caller. Patterns (Â§7):
 *   "Winner Group E"        â short "W Â· E"        code "WE"
 *   "Runner-up Group A"     â short "RU Â· A"       code "RUA"
 *   "3rd Group A/B/C/D/F"   â short "3rd A/B/C/D/F" code "3rd"
 *   "Winner Match 74"       â short "W74"          code "W74"
 *   "Loser Match 101"       â short "L101"         code "L101"
 */
export function shortenSeed(
  label: string,
  density: ZoomConfig["knockoutLabel"],
): string {
  if (density === "full") return label;

  let m: RegExpMatchArray | null;

  if ((m = label.match(/^Winner Group (\w+)$/i)))
    return density === "code" ? `W${m[1]}` : `W · ${m[1]}`;

  if ((m = label.match(/^Runner-up Group (\w+)$/i)))
    return density === "code" ? `RU${m[1]}` : `RU · ${m[1]}`;

  if ((m = label.match(/^(\d+)(st|nd|rd|th) Group (.+)$/i)))
    return density === "code" ? `${m[1]}${m[2]}` : `${m[1]}${m[2]} ${m[3]}`;

  if ((m = label.match(/^Winner Match (\d+)$/i))) return `W${m[1]}`;

  if ((m = label.match(/^Loser Match (\d+)$/i))) return `L${m[1]}`;

  return label;
}

/**
 * Format a knockout kickoff for the node date header. Knockout `kickoff_utc`
 * is date-level (00:00 UTC, exact time TBD), so we render the DATE only and
 * read it in UTC to avoid a timezone day-shift (e.g. "Sat, Jul 4").
 */
export function formatKnockoutDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(d);
}
