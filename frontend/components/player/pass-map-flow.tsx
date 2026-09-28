"use client";

import { useMemo, useState } from "react";
import type { PassEvent, PassFilter } from "@/types/player";
import {
  extractMatches,
  type MatchOption,
  type MatchSelection,
  type TeamBadge,
} from "./match-filter-strip";

/** Same composite key `extractMatches` builds, so a pass can find its fixture. */
const matchKeyOf = (p: PassEvent) =>
  `${p.home_team}|${p.away_team}|${p.match_date}`;

/* ═══════════════════════════════════════════════════════════
   PASS MAP — "flow first" (design 1a)

   The old map drew every pass at equal weight, so the eye hit noise
   before it hit a pattern. This one summarises first: the pitch is split
   into 24 zones and each zone gets ONE arrow — direction = where passes
   from there usually go, thickness = how many, opacity = how accurate.
   Individual passes only appear once you open a zone (or when the active
   layer is small enough to read raw, e.g. key passes / corners).

   Selecting never covers the pitch: details land in the right rail.

   Desktop only for now — narrow widths get a sane stacked fallback
   rather than the full mobile (1c) bottom-sheet flow.
   ═══════════════════════════════════════════════════════════ */

/* ─── SVG geometry ───
 * Pitch is modelled in real-world-ish units (105 × 68) and scaled by UNIT
 * into the viewBox, which is how the design lays out every constant.
 *   105 * 6.4 + 2*4 = 680   ·   68 * 6.4 + 2*4 = 443.2
 */
const UNIT = 6.4;
const PAD = 4;
const PITCH_X = 105;
const PITCH_Y = 68;
const VB_W = 680;
const VB_H = 443;

/* Zone grid — 6 columns × 4 rows = 24 cells */
const COLS = 6;
const ROWS = 4;
const CELL_X = PITCH_X / COLS; // 17.5
const CELL_Y = PITCH_Y / ROWS; // 17

/* ─── Palette ───
 * KEY / FAIL are fixed: coral is the brand accent (--color-accent) and
 * grey reads as "didn't come off" against any team colour. The completed-
 * pass colour is the team's, falling back to the design's blue.
 */
const KEY_COL = "#FF4F38";
const FAIL_COL = "#8a8aa3";
const DEFAULT_ACCENT = "#5b9be6";

/* Minimum corners before the Corners chip appears — a coordinate
 * heuristic on a non-taker produces a handful of false positives, and a
 * chip for them is worse than no chip. */
const CORNER_CHIP_THRESHOLD = 5;

/* Below this many passes in the active layer, skip the zone summary and
 * draw them individually — key passes and corners are already readable. */
const RAW_LAYER_MAX = 30;

/* ─── Corner detection — coordinate heuristic ───
 * Corners are kicked from the attacking corner flag in WhoScored coords:
 *   x ≈ 100 AND (y ≈ 0 OR y ≈ 100). Tolerance of 1 absorbs jitter.
 */
function isCorner(p: PassEvent): boolean {
  return p.x >= 99 && (p.y <= 1 || p.y >= 99);
}

/* ─── Coordinate conversion ───
 * WhoScored x: 0 = own goal → 100 = opponent goal.
 * WhoScored y: 0 = right touchline → 100 = left touchline (INVERTED),
 * so pitch-space y (top-down) is (100 - wsY).
 */
const toPitchX = (wsX: number) => (wsX / 100) * PITCH_X;
const toPitchY = (wsY: number) => ((100 - wsY) / 100) * PITCH_Y;

/** Pitch-space (105 × 68) → SVG user units */
const svgX = (px: number) => PAD + px * UNIT;
const svgY = (py: number) => PAD + py * UNIT;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Right-hand penalty box in pitch space */
const inBox = (x: number, y: number) => x > 88.5 && y > 13.84 && y < 54.16;

/** Coarse zone label — deliberately few buckets so "mostly to" aggregates */
function zoneName(x: number, y: number): string {
  if (inBox(x, y)) return "Penalty box";
  const third = x < 35 ? "Own third" : x < 70 ? "Middle third" : "Final third";
  const lane = y < 22.7 ? "left" : y < 45.3 ? "centre" : "right";
  return `${third} · ${lane}`;
}

function cellOf(x: number, y: number): number {
  const c = Math.min(COLS - 1, Math.floor(x / CELL_X));
  const r = Math.min(ROWS - 1, Math.floor(y / CELL_Y));
  return c + COLS * r;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "").trim();
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n) || full.length !== 6) return hexToRgb(DEFAULT_ACCENT);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Team colour at an arbitrary alpha. Module-level (rather than a closure
 *  over `accent`) so the memo hooks below can list honest dependencies —
 *  the React Compiler rejects a hook whose real dep is a fresh closure. */
function withAlpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Key passes are always brand coral, misplaced ones grey, the rest team. */
function colourOf(p: Shaped, accent: string): string {
  return p.keyP ? KEY_COL : p.ok ? accent : FAIL_COL;
}

/** Tapered quad from `a` (half-width w0) to `b` (half-width w1).
 *  Direction reads from the taper, so no arrowheads are needed. */
function wedge(
  a: [number, number],
  b: [number, number],
  w0: number,
  w1: number,
): string {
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

/** Stable empty list, so flow mode doesn't hand the memos a fresh array. */
const NO_PASSES: Shaped[] = [];

/* ─── Shaped pass — pitch-space geometry precomputed once ─── */
interface Shaped {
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

function shape(passes: PassEvent[]): Shaped[] {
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

/* ═══════════════════════════════════════════════════════════
   COMPONENT
   ═══════════════════════════════════════════════════════════ */
interface PassMapFlowProps {
  passes: PassEvent[];
  playerName: string;
  teamColour: string | null;
  teamName: string | null;
  teams?: TeamBadge[];
  /** No-match-selected subtitle (default EPL). */
  competitionLabel?: string;
  /** Hide the (H)/(A) venue tag — neutral single-leg fixtures. */
  neutralVenue?: boolean;
}

export function PassMapFlow({
  passes,
  playerName,
  teamColour,
  teamName,
  teams = [],
  competitionLabel = "2025/26 · Premier League",
  neutralVenue = false,
}: PassMapFlowProps) {
  const [filter, setFilter] = useState<PassFilter>("all");
  const [matchSel, setMatchSel] = useState<MatchSelection>("all");
  const [zone, setZone] = useState<number | null>(null);
  const [hoverZone, setHoverZone] = useState<number | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [zoneOutcome, setZoneOutcome] = useState<"all" | "ok" | "fail">("all");
  const [zonesOn, setZonesOn] = useState(true);

  const accent = teamColour || DEFAULT_ACCENT;
  const rgba = (a: number) => withAlpha(accent, a);
  const colOf = (p: Shaped) => colourOf(p, accent);

  /* ─── Source data ─── */
  const all = useMemo(() => shape(passes), [passes]);
  const matchOptions = useMemo(
    () => extractMatches(passes, teamName, teams),
    [passes, teamName, teams],
  );
  const matchFiltered = useMemo(
    () =>
      matchSel === "all"
        ? all
        : all.filter((s) => matchKeyOf(s.raw) === matchSel),
    [all, matchSel],
  );

  /* Corners are partitioned out of open play: a corner is a set-piece, and
   * mixing them into "all passes" skews both the flow arrows and the
   * accuracy line. They get their own layer instead. */
  const { openPlay, corners } = useMemo(() => {
    const op: Shaped[] = [];
    const co: Shaped[] = [];
    for (const p of matchFiltered) (p.corner ? co : op).push(p);
    return { openPlay: op, corners: co };
  }, [matchFiltered]);

  const seasonCorners = useMemo(
    () => all.reduce((n, p) => (p.corner ? n + 1 : n), 0),
    [all],
  );
  const showCornerChip = seasonCorners >= CORNER_CHIP_THRESHOLD;

  /* ─── Active layer ─── */
  const layer = useMemo(() => {
    if (filter === "corner") return corners;
    if (filter === "progressive") return openPlay.filter((p) => p.prog);
    if (filter === "key") return openPlay.filter((p) => p.keyP);
    return openPlay;
  }, [filter, openPlay, corners]);

  /* ─── Header stats — stable across layers ───
   * The chips carry per-layer counts, so the header stays the player's
   * overall open-play line and doesn't jump as you switch filters. */
  const stats = useMemo(() => {
    const n = openPlay.length;
    const ok = openPlay.filter((p) => p.ok).length;
    return [
      { k: "passes", v: String(n) },
      { k: "accuracy", v: `${n ? Math.round((ok / n) * 100) : 0}%` },
      { k: "prog.", v: String(openPlay.filter((p) => p.prog).length) },
      { k: "key", v: String(openPlay.filter((p) => p.keyP).length) },
    ];
  }, [openPlay]);

  /* ─── Mode ─── */
  const inZone = zonesOn && zone !== null;
  const mode: "flow" | "zone" | "passes" = !zonesOn
    ? "passes"
    : inZone
      ? "zone"
      : layer.length <= RAW_LAYER_MAX
        ? "passes"
        : "flow";

  /* ─── Zone drill-down ─── */
  const zoneAll = useMemo(
    () =>
      inZone
        ? layer
            .filter((p) => p.cell === zone)
            .sort((a, b) => a.raw.minute - b.raw.minute)
        : [],
    [inZone, layer, zone],
  );
  const zoneRows = useMemo(
    () =>
      zoneAll.filter((p) =>
        zoneOutcome === "all" ? true : zoneOutcome === "ok" ? p.ok : !p.ok,
      ),
    [zoneAll, zoneOutcome],
  );

  /* Passes drawn individually. Empty in flow mode — that's the whole point:
   * the zone arrows stand in for them until you open a zone. */
  const shown = useMemo(
    () => (mode === "zone" ? zoneRows : mode === "passes" ? layer : NO_PASSES),
    [mode, zoneRows, layer],
  );

  /* ─── Zone cells + flow arrows ─── */
  const { rects, arrows } = useMemo(() => {
    const groups: Shaped[][] = Array.from({ length: COLS * ROWS }, () => []);
    for (const p of layer) groups[p.cell].push(p);
    const max = Math.max(1, ...groups.map((g) => g.length));

    const rs = groups.map((g, i) => {
      const c = i % COLS;
      const r = Math.floor(i / COLS);
      const t = g.length / max;
      const on = zone === i;
      const hov = hoverZone === i;
      const dim = zone !== null && !on;
      return {
        i,
        n: g.length,
        x: svgX(c * CELL_X),
        y: svgY(r * CELL_Y),
        w: CELL_X * UNIT,
        h: CELL_Y * UNIT,
        fill: on
          ? withAlpha(accent, 0.12)
          : dim
            ? "rgba(0,0,0,0)"
            : hov
              ? "rgba(255,255,255,0.05)"
              : g.length
                ? withAlpha(accent, Number((0.03 + 0.2 * t).toFixed(3)))
                : "rgba(0,0,0,0)",
        stroke: on ? withAlpha(accent, 0.7) : "rgba(255,255,255,0.035)",
        sw: on ? 1.5 : 1,
      };
    });

    const as: {
      i: number;
      pts: string;
      ex: number;
      ey: number;
      er: number;
      op: number;
    }[] = [];
    groups.forEach((g, i) => {
      if (g.length < 3) return;
      const c = i % COLS;
      const r = Math.floor(i / COLS);
      let mx = 0;
      let my = 0;
      let ml = 0;
      for (const p of g) {
        mx += p.ex - p.sx;
        my += p.ey - p.sy;
        ml += p.dist;
      }
      const len = Math.hypot(mx, my) || 1;
      const ux = mx / len;
      const uy = my / len;
      // Arrow length tracks the zone's mean pass length, capped so a long
      // -ball zone doesn't spear across three neighbours.
      const armLen = clamp((ml / g.length) * 0.5, 6, 13);
      const cx = c * CELL_X + CELL_X / 2;
      const cy = r * CELL_Y + CELL_Y / 2;
      const a: [number, number] = [
        svgX(cx - (ux * armLen) / 2),
        svgY(cy - (uy * armLen) / 2),
      ];
      const b: [number, number] = [
        svgX(cx + (ux * armLen) / 2),
        svgY(cy + (uy * armLen) / 2),
      ];
      const acc = g.filter((p) => p.ok).length / g.length;
      const w1 = 2 + 7 * Math.sqrt(g.length / max);
      as.push({
        i,
        pts: wedge(a, b, 1, w1),
        ex: b[0],
        ey: b[1],
        er: w1 * 0.9,
        // Accuracy maps 60%→100% onto the visible opacity range; below 60%
        // everything bottoms out at 0.28 rather than vanishing.
        op: Number((0.28 + 0.72 * clamp((acc - 0.6) / 0.35, 0, 1)).toFixed(2)),
      });
    });

    return { rects: rs, arrows: as };
  }, [layer, zone, hoverZone, accent]);

  /* ─── Individual pass shapes ─── */
  const passShapes = useMemo(() => {
    const fade = !zonesOn && sel === null && shown.length > 60;
    return shown.map((p) => {
      const isSel = sel === p.id;
      let op = p.ok ? 0.9 : 0.55;
      if (sel !== null && !isSel) op = Math.min(op, 0.14);
      if (fade && sel === null) op *= 0.5;
      const w1 = isSel ? 3.2 : p.keyP ? 2 : 1.4;
      const a: [number, number] = [svgX(p.sx), svgY(p.sy)];
      const b: [number, number] = [svgX(p.ex), svgY(p.ey)];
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
  }, [shown, sel, zonesOn, accent]);

  /* ─── Selection ─── */
  const selected = sel === null ? null : shown.find((p) => p.id === sel) ?? null;
  const navIndex = selected ? shown.findIndex((p) => p.id === selected.id) : -1;
  const step = (d: number) => {
    if (!shown.length) return;
    const next = shown[(Math.max(navIndex, 0) + d + shown.length) % shown.length];
    setSel(next.id);
  };

  /* Destination ring + label on the selected pass */
  const ring = useMemo(() => {
    if (!selected) return null;
    const b: [number, number] = [svgX(selected.ex), svgY(selected.ey)];
    const right = b[0] < VB_W - 130;
    return {
      x1: svgX(selected.sx),
      y1: svgY(selected.sy),
      x2: b[0],
      y2: b[1],
      col: colourOf(selected, accent),
      tx: right ? b[0] + 18 : b[0] - 18,
      ty: b[1] + 4,
      anchor: (right ? "start" : "end") as "start" | "end",
      label: selected.ok ? selected.to : "Lost",
    };
  }, [selected, accent]);

  /* ─── Rail: zone panel ─── */
  const zoneInfo = useMemo(() => {
    if (!inZone || zone === null) return null;
    const c = zone % COLS;
    const r = Math.floor(zone / COLS);
    const name = zoneName(c * CELL_X + CELL_X / 2, r * CELL_Y + CELL_Y / 2);
    const ok = zoneAll.filter((p) => p.ok).length;
    const dest: Record<string, number> = {};
    for (const p of zoneRows) dest[p.to] = (dest[p.to] || 0) + 1;
    return {
      name,
      summary: `${zoneAll.length} passes · ${
        zoneAll.length ? Math.round((ok / zoneAll.length) * 100) : 0
      }%`,
      chips: (
        [
          ["all", "All", zoneAll.length, "rgba(255,255,255,0.4)"],
          ["ok", "Completed", zoneAll.filter((p) => p.ok).length, accent],
          ["fail", "Unsuccessful", zoneAll.filter((p) => !p.ok).length, FAIL_COL],
        ] as const
      ).filter(([k, , n]) => k === "all" || n > 0),
      dest: Object.entries(dest)
        .sort((x, y) => y[1] - x[1])
        .slice(0, 2)
        .map(([n, v]) => ({
          name: n,
          pct: `${Math.round((v / (zoneRows.length || 1)) * 100)}%`,
        })),
    };
  }, [inZone, zone, zoneAll, zoneRows, accent]);

  /* ─── Rail: direction split ─── */
  const dirSplit = useMemo(() => {
    let f = 0;
    let s = 0;
    let b = 0;
    for (const p of layer) {
      const dx = p.ex - p.sx;
      const dy = Math.abs(p.ey - p.sy);
      if (dx > 2 && dx > dy * 0.5) f++;
      else if (dx < -2 && -dx > dy * 0.5) b++;
      else s++;
    }
    const n = layer.length || 1;
    return [
      { k: "Forward", raw: f, bar: accent },
      { k: "Sideways", raw: s, bar: withAlpha(accent, 0.5) },
      { k: "Backward", raw: b, bar: "rgba(255,255,255,0.25)" },
    ].map((d) => ({ ...d, v: `${Math.round((d.raw / n) * 100)}%` }));
  }, [layer, accent]);

  if (passes.length === 0) return null;

  /* ─── Reset helpers ─── */
  const pickFilter = (k: PassFilter) => {
    setFilter(k);
    setZone(null);
    setSel(null);
    setZoneOutcome("all");
  };
  const pickMatch = (k: MatchSelection) => {
    setMatchSel(k);
    setZone(null);
    setSel(null);
    setZoneOutcome("all");
  };
  const pickZone = (i: number, n: number) => {
    if (!n) return;
    setZone(zone === i ? null : i);
    setSel(null);
    setHoverZone(null);
    setZoneOutcome("all");
  };

  const chips: { key: PassFilter; label: string; n: number }[] = [
    { key: "all", label: "All passes", n: openPlay.length },
    { key: "progressive", label: "Progressive", n: openPlay.filter((p) => p.prog).length },
    { key: "key", label: "Key passes", n: openPlay.filter((p) => p.keyP).length },
    ...(showCornerChip
      ? [{ key: "corner" as PassFilter, label: "Corners", n: corners.length }]
      : []),
  ];

  const activeMatch: MatchOption | undefined =
    matchSel === "all" ? undefined : matchOptions.find((m) => m.key === matchSel);
  const meta = activeMatch
    ? `${competitionLabel} · vs ${activeMatch.opponentShort}${
        neutralVenue ? "" : ` (${activeMatch.venue})`
      }`
    : `${competitionLabel} · ${matchOptions.length} ${
        matchOptions.length === 1 ? "match" : "matches"
      }`;

  const modeLabel = !zonesOn
    ? `All ${layer.length} passes · click one`
    : mode === "flow"
      ? `Flow · ${layer.length} passes in 24 zones · click a zone`
      : mode === "zone"
        ? `${zoneRows.length} passes from this zone · click one`
        : `${layer.length} passes · click one`;

  const selTitle = selected
    ? selected.corner
      ? "Corner"
      : selected.keyP
        ? "Key pass"
        : selected.prog
          ? "Progressive pass"
          : "Pass"
    : mode === "flow"
      ? "Pick a zone"
      : "Pick a pass";
  const selPrompt =
    mode === "flow"
      ? "Click any zone on the pitch to open its passes."
      : "Click any stroke — details land here, nothing covers the pitch.";

  /* "vs Arsenal (H) · 19 Sept" for the selected pass's fixture */
  const selFixture = (() => {
    if (!selected) return "";
    const m = matchOptions.find((o) => o.key === matchKeyOf(selected.raw));
    if (!m) return "";
    const venue = neutralVenue ? "" : ` (${m.venue})`;
    return `vs ${m.opponentShort}${venue} · ${m.dateLabel}`;
  })();

  const outfit = { fontFamily: "var(--font-outfit)" };

  return (
    <div
      className="w-full overflow-hidden rounded-[12px] border border-white/[0.04] relative"
      style={{
        background: "rgba(255,255,255,0.018)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05)",
      }}
    >
      {/* ── Header ── */}
      <div className="px-[18px] pt-4 pb-3.5 border-b border-white/[0.05] flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="flex flex-col gap-[3px] min-w-0">
          <span
            className="text-[17px] font-extrabold leading-[1.1] text-white/[0.92] truncate"
            style={outfit}
          >
            {playerName}
          </span>
          <span className="text-[11px] leading-none text-white/35" style={outfit}>
            Pass map · {meta}
          </span>
        </div>
        <div className="flex-1" />
        <div className="flex gap-5 justify-between">
          {stats.map((h) => (
            <div key={h.k} className="flex flex-col items-end gap-[3px]">
              <span className="font-mono font-black text-[19px] leading-none text-white/[0.88] tabular-nums">
                {h.v}
              </span>
              <span className="font-mono text-[8.5px] tracking-[1.2px] uppercase text-white/30">
                {h.k}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Filter + match chips ── */}
      <div className="px-[18px] py-[11px] border-b border-white/[0.05] flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <div className="flex gap-1.5 max-w-full overflow-x-auto hide-scrollbar">
          {chips.map((f) => {
            const on = filter === f.key;
            return (
              <button
                key={f.key}
                onClick={() => pickFilter(f.key)}
                className="flex-none flex items-center gap-[7px] px-[11px] py-1.5 rounded-full border transition-all duration-300"
                style={{
                  background: on ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.015)",
                  borderColor: on ? KEY_COL : "rgba(255,255,255,0.05)",
                  boxShadow: on ? "0 0 20px rgba(255,79,56,0.13)" : "none",
                }}
              >
                <span
                  className="text-[11px] font-semibold leading-none whitespace-nowrap"
                  style={{ ...outfit, color: on ? "#fff" : "rgba(255,255,255,0.4)" }}
                >
                  {f.label}
                </span>
                <span
                  className="font-mono text-[9.5px] font-extrabold"
                  style={{ color: on ? KEY_COL : "rgba(255,255,255,0.25)" }}
                >
                  {f.n}
                </span>
              </button>
            );
          })}
        </div>

        {matchOptions.length > 1 && (
          <>
            <div className="hidden lg:block w-px h-[22px] bg-white/[0.07]" />
            <div
              className="flex-1 basis-[260px] min-w-0 flex gap-[5px] overflow-x-auto hide-scrollbar pr-6"
              style={{
                maskImage: "linear-gradient(90deg,#000 calc(100% - 36px),transparent)",
                WebkitMaskImage: "linear-gradient(90deg,#000 calc(100% - 36px),transparent)",
              }}
            >
              {[
                {
                  key: "all" as MatchSelection,
                  label: "All matches",
                  sub: String(matchOptions.length),
                  badge: null as string | null,
                  initial: "",
                },
                ...matchOptions.map((m) => ({
                  key: m.key as MatchSelection,
                  label: neutralVenue
                    ? m.opponentShort
                    : `${m.opponentShort} (${m.venue})`,
                  sub: m.dateLabel,
                  badge: m.badgeUrl,
                  initial: m.opponent.charAt(0),
                })),
              ].map((m) => {
                const on = matchSel === m.key;
                return (
                  <button
                    key={String(m.key)}
                    onClick={() => pickMatch(on && m.key !== "all" ? "all" : m.key)}
                    className="flex-none flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border transition-all duration-[250ms]"
                    style={{
                      background: on ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.02)",
                      borderColor: on ? KEY_COL : "rgba(255,255,255,0.05)",
                    }}
                  >
                    {m.badge ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.badge}
                        alt=""
                        width={13}
                        height={13}
                        // crossOrigin so html-to-image can serialize these
                        // badges into the shared PNG — without it the canvas
                        // is tainted and every crest drops out of the export.
                        crossOrigin="anonymous"
                        className="w-[13px] h-[13px] object-contain shrink-0"
                      />
                    ) : (
                      <span className="w-3 h-3 rounded-full shrink-0 bg-white/[0.15] flex items-center justify-center text-[7px] text-white/40">
                        {m.initial}
                      </span>
                    )}
                    <span
                      className="text-[10.5px] font-semibold leading-none whitespace-nowrap"
                      style={{ ...outfit, color: on ? "#fff" : "rgba(255,255,255,0.6)" }}
                    >
                      {m.label}
                    </span>
                    <span
                      className="font-mono text-[9px] whitespace-nowrap"
                      style={{ color: on ? KEY_COL : "rgba(255,255,255,0.3)" }}
                    >
                      {m.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* ── Pitch + rail ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* ─── Pitch ─── */}
        <div className="flex flex-col gap-2.5 p-3 lg:pt-3.5 lg:pl-3.5 lg:pr-2 lg:pb-11">
          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            className="w-full block rounded-[10px]"
            style={{ background: "#0a0a0a" }}
          >
            {/* Zone cells — the click targets when zones are on */}
            {rects.map((c) => (
              <rect
                key={c.i}
                x={c.x}
                y={c.y}
                width={c.w}
                height={c.h}
                fill={zonesOn ? c.fill : "rgba(0,0,0,0)"}
                stroke={zonesOn ? c.stroke : "rgba(0,0,0,0)"}
                strokeWidth={c.sw}
                style={{
                  cursor: zonesOn && c.n ? "pointer" : "default",
                  transition: "fill 250ms ease",
                  pointerEvents: zonesOn ? "auto" : "none",
                }}
                onClick={zonesOn ? () => pickZone(c.i, c.n) : undefined}
                onMouseEnter={zonesOn ? () => setHoverZone(c.i) : undefined}
                onMouseLeave={zonesOn ? () => setHoverZone(null) : undefined}
              />
            ))}

            {/* Pitch markings */}
            <g style={{ pointerEvents: "none" }}>
              <rect
                x="4"
                y="4"
                width="672"
                height="435.2"
                fill="none"
                stroke="rgba(255,255,255,0.10)"
                strokeWidth="1.5"
              />
              <line x1="340" y1="4" x2="340" y2="439.2" stroke="rgba(255,255,255,0.08)" />
              <circle
                cx="340"
                cy="221.6"
                r="58.6"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
              />
              <rect
                x="4"
                y="92.6"
                width="105.6"
                height="258"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
              />
              <rect
                x="4"
                y="163"
                width="35.2"
                height="117.2"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
              />
              <rect
                x="570.4"
                y="92.6"
                width="105.6"
                height="258"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
              />
              <rect
                x="640.8"
                y="163"
                width="35.2"
                height="117.2"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
              />
            </g>

            {/* Flow arrows — one per zone, summary mode only */}
            {mode === "flow" && (
              <g style={{ pointerEvents: "none" }}>
                {arrows.map((w) => (
                  <g key={w.i}>
                    <polygon points={w.pts} fill={accent} opacity={w.op} />
                    <circle cx={w.ex} cy={w.ey} r={w.er} fill={accent} opacity={w.op} />
                  </g>
                ))}
              </g>
            )}

            {/* Individual passes */}
            {passShapes.map((p) => (
              <g
                key={p.id}
                style={{ cursor: "pointer" }}
                onClick={() => setSel(sel === p.id ? null : p.id)}
              >
                {/* Fat invisible stroke — a 1.4-unit wedge is far too thin to hit */}
                <line
                  x1={p.x1}
                  y1={p.y1}
                  x2={p.x2}
                  y2={p.y2}
                  stroke="rgba(0,0,0,0)"
                  strokeWidth={12}
                  style={{ pointerEvents: "stroke" }}
                />
                <polygon
                  points={p.pts}
                  fill={p.fill}
                  opacity={p.op}
                  style={{ pointerEvents: "none", transition: "opacity 250ms ease" }}
                />
                <circle
                  cx={p.x2}
                  cy={p.y2}
                  r={p.er}
                  fill={p.fill}
                  opacity={p.op}
                  style={{ pointerEvents: "none" }}
                />
              </g>
            ))}

            {/* Selection ring + destination label */}
            {ring && (
              <g style={{ pointerEvents: "none" }}>
                <circle
                  cx={ring.x1}
                  cy={ring.y1}
                  r="5"
                  fill="none"
                  stroke="rgba(255,255,255,0.7)"
                  strokeWidth="1.5"
                />
                <circle
                  cx={ring.x2}
                  cy={ring.y2}
                  r="11"
                  fill="none"
                  stroke={ring.col}
                  strokeWidth="2"
                />
                <text
                  x={ring.tx}
                  y={ring.ty}
                  textAnchor={ring.anchor}
                  fill="rgba(255,255,255,0.9)"
                  style={{ ...outfit, font: "700 12px var(--font-outfit), sans-serif" }}
                >
                  {ring.label}
                </text>
              </g>
            )}
          </svg>

          {/* ── Mode bar ── */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
            <span className="font-mono text-[9px] tracking-[1.2px] uppercase text-white/35 flex-1 basis-[200px] min-w-0">
              {modeLabel}
            </span>

            <button
              role="switch"
              aria-checked={zonesOn}
              onClick={() => {
                setZonesOn(!zonesOn);
                setZone(null);
                setSel(null);
                setHoverZone(null);
                setZoneOutcome("all");
              }}
              className="flex-none flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.07] hover:border-white/[0.14] transition-colors duration-300"
            >
              <span
                className="w-7 h-4 rounded-full relative transition-colors duration-300"
                style={{ background: zonesOn ? KEY_COL : "rgba(255,255,255,0.14)" }}
              >
                <span
                  className="absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all duration-300"
                  style={{ left: zonesOn ? "14px" : "2px" }}
                />
              </span>
              <span
                className="font-mono text-[9px] font-bold tracking-[1.2px] uppercase whitespace-nowrap"
                style={{ color: zonesOn ? "rgba(255,255,255,0.8)" : "rgba(255,255,255,0.4)" }}
              >
                Zones {zonesOn ? "on" : "off"}
              </span>
            </button>

            {inZone && (
              <button
                onClick={() => {
                  setZone(null);
                  setSel(null);
                  setZoneOutcome("all");
                }}
                className="flex-none flex items-center gap-1.5 px-2.5 py-[5px] rounded-full"
                style={{
                  background: "rgba(255,79,56,0.1)",
                  border: "1px solid rgba(255,79,56,0.3)",
                }}
              >
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={KEY_COL}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
                <span
                  className="text-[10.5px] font-semibold leading-none text-white whitespace-nowrap"
                  style={outfit}
                >
                  Back to flow
                </span>
              </button>
            )}

            <span className="font-mono text-[8.5px] tracking-[1.2px] uppercase text-white/25 whitespace-nowrap">
              Attack ▸
            </span>
          </div>
        </div>

        {/* ─── Rail ─── */}
        <div className="border-t lg:border-t-0 lg:border-l border-white/[0.05] px-4 py-3.5 pb-14 flex flex-col gap-3.5">
          {/* Selection card */}
          <div
            className="rounded-[10px] border px-[13px] py-3 flex flex-col gap-[9px] min-h-[170px]"
            style={{
              borderColor: selected
                ? selected.keyP
                  ? "rgba(255,79,56,0.3)"
                  : selected.ok
                    ? rgba(0.28)
                    : "rgba(255,255,255,0.08)"
                : "rgba(255,255,255,0.05)",
              background: selected
                ? selected.keyP
                  ? "rgba(255,79,56,0.05)"
                  : selected.ok
                    ? rgba(0.07)
                    : "rgba(255,255,255,0.015)"
                : "rgba(255,255,255,0.012)",
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  background: selected ? colOf(selected) : "rgba(255,255,255,0.15)",
                }}
              />
              <span
                className="text-[13px] font-extrabold leading-none text-white/90"
                style={outfit}
              >
                {selTitle}
              </span>
              <div className="flex-1" />
              {selected && (
                <span className="font-mono text-[10px] text-white/40">
                  {selected.raw.minute}&apos;
                </span>
              )}
            </div>

            <span className="text-[11px] leading-[1.4] text-white/40" style={outfit}>
              {selected ? selFixture : selPrompt}
            </span>

            {selected && (
              <>
                <div
                  className="flex items-center gap-2 px-2.5 py-2 rounded-lg"
                  style={{ background: "rgba(0,0,0,0.25)" }}
                >
                  <span
                    className="text-[11px] font-semibold leading-[1.2] text-white/75"
                    style={outfit}
                  >
                    {selected.from}
                  </span>
                  <span className="font-mono text-[11px]" style={{ color: colOf(selected) }}>
                    →
                  </span>
                  <span
                    className="text-[11px] font-semibold leading-[1.2] text-white/75"
                    style={outfit}
                  >
                    {selected.to}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-3.5 gap-y-2">
                  {[
                    {
                      k: "Outcome",
                      v: selected.ok ? "Completed" : "Unsuccessful",
                      fg: selected.ok ? "#4CAF50" : "#F4675C",
                    },
                    {
                      k: "Distance",
                      v: `${Math.round(selected.dist)} m`,
                      fg: "rgba(255,255,255,0.82)",
                    },
                    ...(selected.prog && !(selTitle === "Progressive pass")
                      ? [{ k: "Progressive", v: "Yes", fg: accent }]
                      : []),
                    ...(selected.keyP && selTitle !== "Key pass"
                      ? [{ k: "Key pass", v: "Yes", fg: KEY_COL }]
                      : []),
                  ].map((r) => (
                    <div
                      key={r.k}
                      className="flex items-baseline justify-between gap-2"
                    >
                      <span className="font-mono text-[8.5px] tracking-[1px] uppercase text-white/[0.28]">
                        {r.k}
                      </span>
                      <span
                        className="text-[11.5px] font-semibold leading-none"
                        style={{ ...outfit, color: r.fg }}
                      >
                        {r.v}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    onClick={() => step(-1)}
                    aria-label="Previous pass"
                    className="w-7 h-7 rounded-full flex items-center justify-center bg-black/40 border border-white/[0.07] hover:border-white/[0.18] transition-colors"
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="rgba(255,255,255,0.7)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                  </button>
                  <span className="font-mono text-[10px] text-white/40 min-w-[44px] text-center">
                    {navIndex + 1} / {shown.length}
                  </span>
                  <button
                    onClick={() => step(1)}
                    aria-label="Next pass"
                    className="w-7 h-7 rounded-full flex items-center justify-center bg-black/40 border border-white/[0.07] hover:border-white/[0.18] transition-colors"
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="rgba(255,255,255,0.7)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Zone panel */}
          {inZone && zoneInfo && (
            <div className="flex flex-col gap-3 min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[9.5px] font-bold tracking-[2px] uppercase text-white/30">
                  From {zoneInfo.name}
                </span>
                <span className="font-mono text-[10px] text-white/45 whitespace-nowrap">
                  {zoneInfo.summary}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {zoneInfo.chips.map(([k, label, n, col]) => {
                  const on = zoneOutcome === k;
                  return (
                    <button
                      key={k}
                      onClick={() => {
                        setZoneOutcome(k as "all" | "ok" | "fail");
                        setSel(null);
                      }}
                      className="flex flex-col gap-1.5 px-[11px] py-2.5 rounded-lg border text-left transition-all duration-[250ms]"
                      style={{
                        background: on ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.015)",
                        borderColor: on ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.05)",
                      }}
                    >
                      <span
                        className="text-[20px] font-extrabold leading-none"
                        style={{
                          ...outfit,
                          color: on ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.28)",
                        }}
                      >
                        {n}
                      </span>
                      <span className="flex items-center gap-[5px] min-w-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full flex-none"
                          style={{ background: col }}
                        />
                        <span
                          className="text-[10px] font-semibold leading-none truncate"
                          style={{
                            ...outfit,
                            color: on ? "#fff" : "rgba(255,255,255,0.5)",
                          }}
                        >
                          {label}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {zoneInfo.dest.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-3 border-t border-white/[0.05]">
                  <span className="font-mono text-[9.5px] font-bold tracking-[2px] uppercase text-white/30">
                    Mostly to
                  </span>
                  {zoneInfo.dest.map((d) => (
                    <div
                      key={d.name}
                      className="flex items-baseline justify-between gap-2.5"
                    >
                      <span
                        className="text-[11.5px] font-semibold leading-[1.3] text-white/80"
                        style={outfit}
                      >
                        {d.name}
                      </span>
                      <span
                        className="font-mono text-[10.5px] font-bold"
                        style={{ color: accent }}
                      >
                        {d.pct}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Direction split + legend */}
          {!inZone && (
            <>
              <div className="flex flex-col gap-2.5">
                <span className="font-mono text-[9.5px] font-bold tracking-[2px] uppercase text-white/30">
                  Pass direction
                </span>
                <div className="flex h-2 rounded-lg overflow-hidden gap-0.5">
                  {dirSplit.map((d) => (
                    <div
                      key={d.k}
                      className="h-full transition-all duration-500"
                      style={{ flex: `${d.raw} ${d.raw} 0%`, background: d.bar }}
                    />
                  ))}
                </div>
                <div className="flex justify-between gap-2">
                  {dirSplit.map((d) => (
                    <div key={d.k} className="flex flex-col gap-[3px]">
                      <span className="font-mono font-extrabold text-[13px] text-white/85 tabular-nums">
                        {d.v}
                      </span>
                      <span className="font-mono text-[8.5px] tracking-[1px] uppercase text-white/30">
                        {d.k}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-[9px] pt-3 border-t border-white/[0.05]">
                <span className="font-mono text-[9.5px] font-bold tracking-[2px] uppercase text-white/30">
                  Reading the flow
                </span>
                <div className="flex items-center gap-2.5">
                  <svg width="34" height="14" viewBox="0 0 34 14" className="flex-none">
                    <polygon points="2,6.5 28,3 28,11 2,7.5" fill={accent} />
                  </svg>
                  <span className="text-[11px] leading-[1.3] text-white/50" style={outfit}>
                    Direction of passes from that zone
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <svg width="34" height="14" viewBox="0 0 34 14" className="flex-none">
                    <polygon points="2,6.5 16,5.5 16,8.5 2,7.5" fill={accent} />
                    <polygon points="18,6.5 32,1 32,13 18,7.5" fill={accent} />
                  </svg>
                  <span className="text-[11px] leading-[1.3] text-white/50" style={outfit}>
                    Thicker = more passes
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <svg width="34" height="14" viewBox="0 0 34 14" className="flex-none">
                    <polygon points="2,6.5 16,3.5 16,10.5 2,7.5" fill={accent} opacity="0.35" />
                    <polygon points="18,6.5 32,3.5 32,10.5 18,7.5" fill={accent} />
                  </svg>
                  <span className="text-[11px] leading-[1.3] text-white/50" style={outfit}>
                    Fainter = less accurate
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Accent hairline — team colour, closes the card */}
      <div
        className="h-0.5"
        style={{
          background: `linear-gradient(90deg,transparent,${rgba(0.7)},transparent)`,
        }}
      />
    </div>
  );
}
