"use client";

import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import type { WcScatterPlayer } from "@/types/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { WC_THEME } from "@/lib/constants/wc";

interface Props {
  players: WcScatterPlayer[];
}

/* ══════════════════════════════════════════════════════════════════════
   Stat axis options
   ══════════════════════════════════════════════════════════════════════ */
type StatKey =
  | "goals"
  | "npxg"
  | "assists"
  | "xa"
  | "key_passes"
  | "total_passes"
  | "accurate_passes"
  | "pass_accuracy"
  | "prog_passes"
  | "duels_won"
  | "duels_attempted"
  | "take_ons_completed"
  | "take_ons_attempted"
  | "high_press_actions"
  | "minutes";

const STAT_OPTIONS: { value: StatKey; label: string; per90: boolean }[] = [
  { value: "goals", label: "Goals", per90: true },
  { value: "npxg", label: "Expected Goals", per90: true },
  { value: "assists", label: "Assists", per90: true },
  { value: "xa", label: "Expected Assists", per90: true },
  { value: "key_passes", label: "Key Passes", per90: true },
  { value: "total_passes", label: "Passes", per90: true },
  { value: "accurate_passes", label: "Accurate Passes", per90: true },
  { value: "pass_accuracy", label: "Pass Accuracy %", per90: false },
  { value: "prog_passes", label: "Line-Breaking Passes", per90: true },
  { value: "duels_won", label: "Duels Won", per90: true },
  { value: "duels_attempted", label: "Duels Contested", per90: true },
  { value: "take_ons_completed", label: "Take-Ons Completed", per90: true },
  { value: "take_ons_attempted", label: "Take-Ons Attempted", per90: true },
  { value: "high_press_actions", label: "High Press Actions", per90: true },
  { value: "minutes", label: "Minutes", per90: false },
];

const LABELS: Record<StatKey, string> = {
  goals: "Goals",
  npxg: "xG",
  assists: "Assists",
  xa: "xA",
  key_passes: "Key Passes",
  total_passes: "Passes",
  accurate_passes: "Accurate Passes",
  pass_accuracy: "Pass Accuracy",
  prog_passes: "Line-Breaking Passes",
  duels_won: "Duels Won",
  duels_attempted: "Duels Contested",
  take_ons_completed: "Take-Ons Completed",
  take_ons_attempted: "Take-Ons Attempted",
  high_press_actions: "High Press Actions",
  minutes: "Minutes",
};

/** Extract the raw numeric value (tournament total, not per-90) for a player + stat */
function rawValue(p: WcScatterPlayer, k: StatKey): number {
  switch (k) {
    case "goals": return p.goals;
    case "npxg": return p.npxg;
    case "assists": return p.assists;
    case "xa": return p.xa;
    case "key_passes": return p.key_passes;
    case "total_passes": return p.total_passes;
    case "accurate_passes": return p.accurate_passes;
    case "pass_accuracy": return p.pass_accuracy;
    case "prog_passes": return p.prog_passes;
    case "duels_won": return p.duels_won;
    case "duels_attempted": return p.duels_attempted;
    case "take_ons_completed": return p.take_ons_completed;
    case "take_ons_attempted": return p.take_ons_attempted;
    case "high_press_actions": return p.high_press_actions;
    case "minutes": return p.minutes;
  }
}

/** Per-90 or total, depending on toggle and stat type */
function statValue(p: WcScatterPlayer, k: StatKey, per90: boolean): number {
  const raw = rawValue(p, k);
  const opt = STAT_OPTIONS.find((o) => o.value === k);
  if (!per90 || !opt?.per90) return raw;
  const mins = p.minutes ?? 0;
  if (mins <= 0) return 0;
  return (raw / mins) * 90;
}

/** Format the value for display */
function fmtValue(v: number, k: StatKey, per90: boolean): string {
  if (k === "pass_accuracy") return `${v.toFixed(1)}%`;
  if (k === "minutes") return Math.round(v).toString();
  const opt = STAT_OPTIONS.find((o) => o.value === k);
  if (per90 && opt?.per90) return v.toFixed(2);
  if (k === "npxg" || k === "xa") return v.toFixed(2);
  return Math.round(v).toString();
}

/* ══════════════════════════════════════════════════════════════════════
   Story presets — the 6 requested categories
   ══════════════════════════════════════════════════════════════════════ */
type PositionFilter = "ALL" | "Outfield" | "Goalkeeper" | "Defender" | "Midfielder" | "Forward";

interface StoryPreset {
  label: string;
  x: StatKey;
  y: StatKey;
  per90: boolean;
  position?: PositionFilter;
  quadrants: [string, string, string, string]; // [TR, TL, BR, BL]
}

const PRESETS: StoryPreset[] = [
  {
    label: "Most Clinical",
    x: "npxg",
    y: "goals",
    per90: false,
    quadrants: ["Elite Scorer", "Overachievers", "Wasteful", "Low Threat"],
  },
  {
    label: "Line-Breakers",
    x: "accurate_passes",
    y: "prog_passes",
    per90: false,
    // Goalkeepers excluded — a long goal kick reads as "progressive" by
    // distance alone, which isn't the same skill this preset measures and
    // otherwise makes GKs show up as false outliers at the top of the chart.
    position: "Outfield",
    quadrants: ["Elite Progressor", "Incisive Specialist", "Safe Circulator", "Limited Passer"],
  },
  {
    label: "Duel Winners",
    x: "duels_attempted",
    y: "duels_won",
    per90: false,
    position: "Defender",
    quadrants: ["Duel Dominant", "Efficient", "High Volume Loser", "Passive"],
  },
  {
    label: "Ball-Playing Defenders",
    x: "total_passes",
    y: "pass_accuracy",
    per90: false,
    position: "Defender",
    quadrants: ["Elite Distributor", "Accurate but Quiet", "High Risk", "Limited"],
  },
  {
    label: "Best Dribblers",
    x: "take_ons_attempted",
    y: "take_ons_completed",
    per90: false,
    quadrants: ["Elite Dribbler", "Efficient", "High Volume, Low Success", "Rarely Dribbles"],
  },
  {
    label: "Best Passers",
    x: "key_passes",
    y: "xa",
    per90: false,
    quadrants: ["Elite Creator", "Quality Over Quantity", "Volume Passer", "Low Impact"],
  },
  {
    // "High Press Actions" = successful Tackle/Interception/BallRecovery won
    // in the attacking third — an honest proxy for pressing volume, not a
    // true "pressure" count (WhoScored/Opta has no event for a press
    // attempt that doesn't end in a won duel). Framed as such everywhere
    // this appears.
    label: "Pressing Leaderboard",
    x: "duels_won",
    y: "high_press_actions",
    per90: false,
    position: "Outfield",
    quadrants: ["Elite Presser", "High Press Specialist", "Deep Duel Winner", "Passive"],
  },
];

// Stat keys that are genuine percentages (0-100) — their axis max should
// never be padded past 100.
const PERCENT_KEYS: StatKey[] = ["pass_accuracy"];

const POSITION_OPTIONS: { value: PositionFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "Outfield", label: "Outfield" },
  { value: "Forward", label: "FWD" },
  { value: "Midfielder", label: "MID" },
  { value: "Defender", label: "DEF" },
  { value: "Goalkeeper", label: "GK" },
];

/* ══════════════════════════════════════════════════════════════════════
   Trend line — hand-rolled least-squares linear regression (no charting/
   stats library exists in this repo). Fit only within the data's own X
   range, not extrapolated to the axis origin.
   ══════════════════════════════════════════════════════════════════════ */
function linearRegression(
  points: { x: number; y: number }[],
): { m: number; b: number; r2: number; xMin: number; xMax: number } | null {
  const n = points.length;
  if (n < 2) return null;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumX2 = points.reduce((s, p) => s + p.x * p.x, 0);
  const meanX = sumX / n;
  const meanY = sumY / n;
  const denom = sumX2 - n * meanX * meanX;
  if (denom === 0) return null;
  const m = (sumXY - n * meanX * meanY) / denom;
  const b = meanY - m * meanX;
  const yPred = points.map((p) => m * p.x + b);
  const ssRes = points.reduce((s, p, i) => s + (p.y - yPred[i]) ** 2, 0);
  const ssTot = points.reduce((s, p) => s + (p.y - meanY) ** 2, 0);
  const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot;
  const xs = points.map((p) => p.x);
  return { m, b, r2, xMin: Math.min(...xs), xMax: Math.max(...xs) };
}

/* ══════════════════════════════════════════════════════════════════════
   SVG layout
   ══════════════════════════════════════════════════════════════════════ */
const CW = 420;
const CH = 340;
const ML = 46;
const MR = 18;
const MT = 14;
const MB = 38;
const PW = CW - ML - MR;
const PH = CH - MT - MB;

// Every node renders as the player's nation badge inside a ring, sized
// uniformly by minutes played — outliers are NOT enlarged (an enlarged
// node would hide the smaller ones stacked behind it). Only the label
// callout distinguishes standout players, not node size.
const NODE_R_MIN = 3;
const NODE_R_MAX = 8;
const LABEL_OFFSET = NODE_R_MAX + 8;
const LABEL_MIN_GAP = 10;

// Max simultaneous name callouts — showing every player that clears the
// outlier threshold turns into an unreadable pile when a preset has many
// qualifying standouts at once; only the most extreme few get labelled.
const MAX_STANDOUTS = 4;

const SELECT_ARROW = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='rgba(var(--fs-ink-rgb),0.15)' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E")`;

/* ══════════════════════════════════════════════════════════════════════
   Component
   ══════════════════════════════════════════════════════════════════════ */
export function WcPlayerScatter({ players }: Props) {
  const [xKey, setXKey] = useState<StatKey>("npxg");
  const [yKey, setYKey] = useState<StatKey>("goals");
  const [per90, setPer90] = useState<boolean>(false);
  const [positionFilter, setPositionFilter] = useState<PositionFilter>("ALL");
  const [teamFilter, setTeamFilter] = useState<string | null>(null); // country_name, null = all
  const [minMinutes, setMinMinutes] = useState<number>(180);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [tipPos, setTipPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const [activePreset, setActivePreset] = useState<string | null>("Most Clinical");
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [pinned, setPinned] = useState<string[]>([]); // lens_wc_player_ids, max 2
  const [zoom, setZoom] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const isDraggingRef = useRef<boolean>(false);

  /* ── Zoom levels and handlers ── */
  const ZOOM_LEVELS = [1, 1.5, 2, 3, 4, 6];
  const canZoomIn = zoom < ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
  const canZoomOut = zoom > ZOOM_LEVELS[0];
  const zoomIn = useCallback(() => {
    setZoom((z) => ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, ZOOM_LEVELS.indexOf(z) + 1)]);
  }, [ZOOM_LEVELS]);
  const zoomOut = useCallback(() => {
    setZoom((z) => ZOOM_LEVELS[Math.max(0, ZOOM_LEVELS.indexOf(z) - 1)]);
  }, [ZOOM_LEVELS]);

  /* ── Reset zoom + pan whenever the plotted data fundamentally changes ── */
  useEffect(() => {
    setZoom(1);
    setPanOffset({ dx: 0, dy: 0 });
  }, [xKey, yKey, per90, positionFilter, teamFilter, minMinutes, activePreset]);

  /* ── Reset pan when zoom goes back to 1× ── */
  useEffect(() => {
    if (zoom === 1) setPanOffset({ dx: 0, dy: 0 });
  }, [zoom]);

  /* ── Nation list (derived from full player pool, not filtered set) ── */
  const teamOptions = useMemo(() => {
    const seen = new Map<string, { name: string; badge_url: string | null; colour_primary: string | null }>();
    for (const p of players) {
      if (!p.country_name) continue;
      if (!seen.has(p.country_name)) {
        seen.set(p.country_name, {
          name: p.country_name,
          badge_url: p.nation_badge,
          colour_primary: p.nation_colour,
        });
      }
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [players]);

  /* ── Filtering (position + team + minutes + relevance) ──
     "Relevance" excludes anyone with a flat zero on BOTH the current x and
     y stat — e.g. a goalkeeper or centre-back on the "Most Clinical" plot
     (0 shots -> 0 xG and 0 goals): they didn't engage in the thing being
     measured at all, which is different from engaging and doing poorly at
     it. This is a real exclusion (drops the "n of m" denominator too), not
     just a decluttering nudge — a player with a non-zero value on EITHER
     axis still belongs on the plot even if the other axis is genuinely 0.
     Generalises cleanly across every preset without per-preset special-
     casing (it's exactly as strict as it needs to be for goalkeepers on a
     shooting plot, defenders on a dribbling plot, etc).
  */
  const filtered = useMemo(() => {
    return players.filter((p) => {
      if (p.minutes < minMinutes) return false;
      if (positionFilter === "Outfield" && p.pos_cat === "Goalkeeper") return false;
      else if (positionFilter !== "ALL" && positionFilter !== "Outfield" && p.pos_cat !== positionFilter) return false;
      if (teamFilter !== null && p.country_name !== teamFilter) return false;
      if (rawValue(p, xKey) === 0 && rawValue(p, yKey) === 0) return false;
      return true;
    });
  }, [players, positionFilter, teamFilter, minMinutes, xKey, yKey]);

  /* ── Axis scales — computed from filtered set.
     pass_accuracy is a genuine percentage (0-100) — the usual 1.12x
     headroom padding pushed its axis max past 100% (e.g. "108.9%"),
     which is meaningless for a percentage. Clamp any percentage-type
     stat's axis max at 100.
  */
  const xMax = useMemo(() => {
    const vals = filtered.map((p) => statValue(p, xKey, per90));
    const padded = Math.max(0.1, ...vals) * 1.12;
    return PERCENT_KEYS.includes(xKey) ? Math.min(100, padded) : padded;
  }, [filtered, xKey, per90]);

  const yMax = useMemo(() => {
    const vals = filtered.map((p) => statValue(p, yKey, per90));
    const padded = Math.max(0.1, ...vals) * 1.12;
    return PERCENT_KEYS.includes(yKey) ? Math.min(100, padded) : padded;
  }, [filtered, yKey, per90]);

  const sx = useCallback((v: number) => ML + (v / xMax) * PW, [xMax]);
  const sy = useCallback((v: number) => MT + PH - (v / yMax) * PH, [yMax]);

  /* ── Zoom transform — scales around the plot centre ── */
  const ZOOM_CX = ML + PW / 2;
  const ZOOM_CY = MT + PH / 2;

  const zx = useCallback(
    (cx: number) => (cx - ZOOM_CX) * zoom + ZOOM_CX + panOffset.dx,
    [zoom, ZOOM_CX, panOffset.dx],
  );
  const zy = useCallback(
    (cy: number) => (cy - ZOOM_CY) * zoom + ZOOM_CY + panOffset.dy,
    [zoom, ZOOM_CY, panOffset.dy],
  );

  const xMean = useMemo(
    () => (filtered.length ? filtered.reduce((s, p) => s + statValue(p, xKey, per90), 0) / filtered.length : 0),
    [filtered, xKey, per90],
  );
  const yMean = useMemo(
    () => (filtered.length ? filtered.reduce((s, p) => s + statValue(p, yKey, per90), 0) / filtered.length : 0),
    [filtered, yKey, per90],
  );

  /* ── Trend line + R² — recomputed on every filter/preset change ── */
  const regression = useMemo(() => {
    const pts = filtered.map((p) => ({ x: statValue(p, xKey, per90), y: statValue(p, yKey, per90) }));
    return linearRegression(pts);
  }, [filtered, xKey, yKey, per90]);

  /* ── Outlier threshold — same players get BOTH the photo-ring treatment
     AND a name callout (mirrors the reference design: a mass of small plain
     dots, with a handful of standouts rendered as photos with labels). ── */
  const xThresh = useMemo(() => {
    const raw = Math.max(0.1, ...filtered.map((p) => statValue(p, xKey, per90)));
    return raw * 0.9;
  }, [filtered, xKey, per90]);
  const yThresh = useMemo(() => {
    const raw = Math.max(0.1, ...filtered.map((p) => statValue(p, yKey, per90)));
    return raw * 0.9;
  }, [filtered, yKey, per90]);

  const maxMinutes = useMemo(
    () => Math.max(1, ...filtered.map((p) => p.minutes)),
    [filtered],
  );

  /* ── Declump — many players legitimately share the exact same stat
     value (e.g. 0 npxg / 0 goals for every non-attacking player), which
     puts them on the exact same pixel: only the last-drawn node is
     visible and the rest are genuinely hidden underneath it, not missing
     from the data. Bucket players whose (pre-zoom) plot position rounds
     to the same few pixels and arrange each bucket in a small grid around
     their shared point, so every player stays visible and clickable. This
     offset is purely a rendering nudge — tooltips/values stay accurate.
  */
  const declumpOffsets = useMemo(() => {
    const groups = new Map<string, string[]>();
    filtered.forEach((p) => {
      const x = sx(statValue(p, xKey, per90));
      const y = sy(statValue(p, yKey, per90));
      const key = `${Math.round(x / 3)}:${Math.round(y / 3)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(p.lens_wc_player_id);
    });
    const offsets = new Map<string, { dx: number; dy: number }>();
    for (const ids of groups.values()) {
      if (ids.length === 1) {
        offsets.set(ids[0], { dx: 0, dy: 0 });
        continue;
      }
      const cols = Math.ceil(Math.sqrt(ids.length));
      const rows = Math.ceil(ids.length / cols);
      const spacing = 6.5;
      ids.forEach((id, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        offsets.set(id, {
          dx: (col - (cols - 1) / 2) * spacing,
          dy: (row - (rows - 1) / 2) * spacing,
        });
      });
    }
    return offsets;
  }, [filtered, sx, sy, xKey, yKey, per90]);

  /** Final on-screen position for a player — data position + declump offset, then zoom/pan. */
  const plotPos = useCallback(
    (p: WcScatterPlayer) => {
      const off = declumpOffsets.get(p.lens_wc_player_id) ?? { dx: 0, dy: 0 };
      const rawX = sx(statValue(p, xKey, per90)) + off.dx;
      const rawY = sy(statValue(p, yKey, per90)) + off.dy;
      return { cx: zx(rawX), cy: zy(rawY) };
    },
    [declumpOffsets, sx, sy, zx, zy, xKey, yKey, per90],
  );

  /* ── Layout standout name-badges with collision avoidance ──
     Capped to a small fixed count (MAX_STANDOUTS), ranked by how extreme
     each player is — showing every single player that clears the outlier
     threshold turns into an unreadable pile when a preset has many
     qualifying outliers at once (e.g. 9+ badges stacked on top of each
     other). Every player is still visible/hoverable as a plain badge
     regardless of whether they get a name callout.

     The two-pass vertical sweep now checks each label's REAL half-width
     (from its own text length) for horizontal overlap, not a fixed-pixel
     guess — two badges only get pushed apart if their actual boxes would
     intersect.
  */
  const labelPositions = useMemo(() => {
    type Pos = { id: string; cx: number; cy: number; labelY: number; halfW: number };
    const plotTop = MT + NODE_R_MAX + 6;
    const plotBottom = MT + PH - 4;

    const candidates = filtered
      .map((p) => {
        const xv = statValue(p, xKey, per90);
        const yv = statValue(p, yKey, per90);
        return { p, xv, yv, score: Math.max(xv / xThresh, yv / yThresh) };
      })
      .filter((c) => c.xv >= xThresh || c.yv >= yThresh)
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_STANDOUTS);

    const out: Pos[] = [];
    candidates.forEach(({ p }) => {
      const { cx, cy } = plotPos(p);
      if (cx < ML || cx > ML + PW || cy < MT || cy > MT + PH) return;
      const halfW = Math.min(100, p.full_name.length * 4.2 + 4) / 2;
      out.push({ id: p.lens_wc_player_id, cx, cy, labelY: cy - LABEL_OFFSET, halfW });
    });

    out.sort((a, b) => a.cy - b.cy);
    const overlapsX = (a: Pos, b: Pos) => Math.abs(a.cx - b.cx) < a.halfW + b.halfW + 4;
    for (let i = 1; i < out.length; i++) {
      const prev = out[i - 1];
      const cur = out[i];
      if (overlapsX(prev, cur) && cur.labelY - prev.labelY < LABEL_MIN_GAP) {
        cur.labelY = prev.labelY + LABEL_MIN_GAP;
      }
    }
    for (let i = out.length - 1; i >= 0; i--) {
      if (out[i].labelY > plotBottom) out[i].labelY = plotBottom;
      if (i > 0) {
        const prev = out[i - 1];
        const cur = out[i];
        if (overlapsX(prev, cur) && cur.labelY - prev.labelY < LABEL_MIN_GAP) {
          prev.labelY = cur.labelY - LABEL_MIN_GAP;
        }
      }
    }
    for (let i = 0; i < out.length; i++) {
      if (out[i].labelY < plotTop) out[i].labelY = plotTop;
    }
    return new Map(out.map((p) => [p.id, p.labelY]));
  }, [filtered, plotPos, xKey, yKey, per90, xThresh, yThresh]);

  const standoutIds = useMemo(() => new Set(labelPositions.keys()), [labelPositions]);

  /* ── Hit-target ordering: higher-minutes players claim overlapping taps ── */
  const hitOrder = useMemo(() => {
    return [...filtered]
      .map((p, i) => ({ p, i }))
      .sort((a, b) => a.p.minutes - b.p.minutes)
      .map((entry) => entry.p.lens_wc_player_id);
  }, [filtered]);

  /* ── Render order: selected + pinned on top ── */
  const renderOrder = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const aSel = a.lens_wc_player_id === selected ? 2 : pinned.includes(a.lens_wc_player_id) ? 1 : 0;
      const bSel = b.lens_wc_player_id === selected ? 2 : pinned.includes(b.lens_wc_player_id) ? 1 : 0;
      return aSel - bSel;
    });
  }, [filtered, selected, pinned]);

  const currentPreset = PRESETS.find(
    (p) => p.label === activePreset && p.x === xKey && p.y === yKey && p.per90 === per90,
  );

  /* ── Handlers ── */
  const handleHover = useCallback(
    (id: string) => {
      setHovered(id);
      const wrap = wrapRef.current;
      const svgEl = svgRef.current;
      if (!wrap || !svgEl) return;

      const wrapR = wrap.getBoundingClientRect();
      const svgR = svgEl.getBoundingClientRect();
      const scX = svgR.width / CW;
      const scY = svgR.height / CH;
      const p = filtered.find((pl) => pl.lens_wc_player_id === id);
      if (!p) return;
      const { cx, cy } = plotPos(p);

      const TOOLTIP_W = 210;
      let left = (svgR.left - wrapR.left) + cx * scX + 16;
      const top = (svgR.top - wrapR.top) + cy * scY - 20;
      if (left > wrapR.width - TOOLTIP_W - 10) left = (svgR.left - wrapR.left) + cx * scX - TOOLTIP_W - 16;
      // Defensive clamp — a tooltip flipped to the left of a node near the
      // plot's own left edge could otherwise render partly off-screen.
      left = Math.max(4, Math.min(left, wrapR.width - TOOLTIP_W - 4));

      setTipPos({ left, top });
    },
    [filtered, plotPos],
  );

  const handleDotClick = (id: string) => {
    if (isDraggingRef.current) return;
    if (compareMode) {
      setPinned((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id);
        if (prev.length >= 2) return [prev[1], id];
        return [...prev, id];
      });
      return;
    }
    setSelected(selected === id ? null : id);
  };

  /* ── Pan via drag (active only when zoomed in) ── */
  const DRAG_THRESHOLD = 4;
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (zoom <= 1) return;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: panOffset.dx,
      panY: panOffset.dy,
    };
    isDraggingRef.current = false;
  }, [zoom, panOffset]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    const start = dragStartRef.current;
    if (!start) return;
    const pxDx = e.clientX - start.x;
    const pxDy = e.clientY - start.y;
    if (!isDraggingRef.current) {
      if (pxDx * pxDx + pxDy * pxDy < DRAG_THRESHOLD * DRAG_THRESHOLD) return;
      isDraggingRef.current = true;
    }
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const scaleX = CW / rect.width;
    const scaleY = CH / rect.height;
    setPanOffset({ dx: start.panX + pxDx * scaleX, dy: start.panY + pxDy * scaleY });
  }, []);

  const endDrag = useCallback(() => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    if (isDraggingRef.current) {
      requestAnimationFrame(() => {
        isDraggingRef.current = false;
      });
    }
  }, []);

  const handlePreset = (preset: StoryPreset) => {
    setXKey(preset.x);
    setYKey(preset.y);
    setPer90(preset.per90);
    setActivePreset(preset.label);
    setSelected(null);
    setPositionFilter(preset.position ?? "ALL");
  };

  const handleAxisChange = (axis: "x" | "y", val: StatKey) => {
    if (axis === "x") setXKey(val);
    else setYKey(val);
    setActivePreset(null);
    setSelected(null);
  };

  const toggleCompareMode = () => {
    setCompareMode((m) => {
      if (m) setPinned([]);
      return !m;
    });
    setSelected(null);
  };

  const handleTeamSelect = (team: string | null) => {
    setTeamFilter(team);
    setSelected(null);
    if (team !== null) {
      setPinned((prev) => prev.filter((id) => players.find((p) => p.lens_wc_player_id === id)?.country_name === team));
    }
    setActivePreset(null);
  };

  const selectedPlayer = useMemo(
    () => (selected ? filtered.find((p) => p.lens_wc_player_id === selected) : null),
    [filtered, selected],
  );
  const hoveredPlayer = useMemo(
    () => (hovered ? filtered.find((p) => p.lens_wc_player_id === hovered) : null),
    [filtered, hovered],
  );
  const pinnedPlayers = useMemo(
    () => pinned.map((id) => filtered.find((p) => p.lens_wc_player_id === id)).filter(Boolean) as WcScatterPlayer[],
    [filtered, pinned],
  );

  const insightPlayer = selectedPlayer ?? (pinnedPlayers.length === 1 ? pinnedPlayers[0] : null);

  if (!players.length) return null;

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative">
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      {/* ── Header ── */}
      <div className="px-5 pt-5 relative z-[1]">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35 mb-3.5">
          Player Comparison &middot; FIFA World Cup 2026
        </p>
        <p className="text-[12.5px] text-text-primary/55 font-medium leading-snug mb-1">
          Compare tournament players on any two metrics. Tap a story preset to jump to a narrative, or pick your own axes.
        </p>
        <p className="font-mono text-[10px] text-text-primary/25 font-medium tracking-[1px] mb-2">
          {filtered.length} of {players.length} players &middot; min {minMinutes}&apos;
          {teamFilter ? ` · ${teamFilter} only` : ""}
          {positionFilter !== "ALL" ? ` · ${positionFilter}` : ""}
        </p>
      </div>

      {/* ── Preset pills ── */}
      <div className="flex gap-1.5 px-5 pb-2.5 pt-1 relative z-10 flex-wrap">
        {PRESETS.map((preset) => {
          const isActive =
            activePreset === preset.label && xKey === preset.x && yKey === preset.y && per90 === preset.per90;
          return (
            <button
              key={preset.label}
              onClick={() => handlePreset(preset)}
              className="px-2.5 py-1.5 rounded-full text-[9.5px] font-bold uppercase tracking-[1px] border transition-all"
              style={{
                background: isActive ? "rgba(var(--fs-ink-rgb),0.08)" : "rgba(var(--fs-ink-rgb),0.02)",
                borderColor: isActive ? "rgba(var(--fs-ink-rgb),0.16)" : "rgba(var(--fs-ink-rgb),0.06)",
                color: isActive ? "rgba(var(--fs-ink-rgb),0.85)" : "rgba(var(--fs-ink-rgb),0.5)",
              }}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* ── Axis selectors ── */}
      <div className="flex gap-2 px-5 pb-2.5 relative z-10">
        <div className="flex-1 flex flex-col gap-1">
          <span className="font-mono text-[10px] font-bold tracking-[1.5px] text-text-primary/45 uppercase">X Axis</span>
          <select
            value={xKey}
            onChange={(e) => handleAxisChange("x", e.target.value as StatKey)}
            className="w-full px-2.5 py-2 rounded-[10px] bg-text-primary/[0.025] border border-text-primary/[0.05] text-text-primary/75 text-[10.5px] font-semibold appearance-none cursor-pointer focus:outline-none focus:border-text-primary/[0.1] transition-all"
            style={{ backgroundImage: SELECT_ARROW, backgroundRepeat: "no-repeat", backgroundPosition: "right 8px center" }}
          >
            {STAT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value} className="bg-[#141418] text-white/70">{o.label}</option>
            ))}
          </select>
        </div>
        <div className="flex-1 flex flex-col gap-1">
          <span className="font-mono text-[10px] font-bold tracking-[1.5px] text-text-primary/45 uppercase">Y Axis</span>
          <select
            value={yKey}
            onChange={(e) => handleAxisChange("y", e.target.value as StatKey)}
            className="w-full px-2.5 py-2 rounded-[10px] bg-text-primary/[0.025] border border-text-primary/[0.05] text-text-primary/75 text-[10.5px] font-semibold appearance-none cursor-pointer focus:outline-none focus:border-text-primary/[0.1] transition-all"
            style={{ backgroundImage: SELECT_ARROW, backgroundRepeat: "no-repeat", backgroundPosition: "right 8px center" }}
          >
            {STAT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value} className="bg-[#141418] text-white/70">{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Per-90 toggle + Compare toggle ── */}
      <div className="flex gap-2 px-5 pb-2.5 relative z-10">
        <button
          onClick={() => { setPer90((p) => !p); setActivePreset(null); }}
          className="flex-1 px-2.5 py-1.5 rounded-[8px] text-[10px] font-bold border transition-all"
          style={{
            background: per90 ? "rgba(var(--fs-ink-rgb),0.08)" : "rgba(var(--fs-ink-rgb),0.02)",
            borderColor: per90 ? "rgba(var(--fs-ink-rgb),0.16)" : "rgba(var(--fs-ink-rgb),0.05)",
            color: per90 ? "rgba(var(--fs-ink-rgb),0.85)" : "rgba(var(--fs-ink-rgb),0.5)",
          }}
        >
          {per90 ? "PER 90 ON" : "TOTALS"}
        </button>
        <button
          onClick={toggleCompareMode}
          className="flex-1 px-2.5 py-1.5 rounded-[8px] text-[10px] font-bold border transition-all"
          style={{
            background: compareMode ? "rgba(var(--fs-ink-rgb),0.08)" : "rgba(var(--fs-ink-rgb),0.02)",
            borderColor: compareMode ? "rgba(var(--fs-ink-rgb),0.18)" : "rgba(var(--fs-ink-rgb),0.05)",
            color: compareMode ? "rgba(var(--fs-ink-rgb),0.9)" : "rgba(var(--fs-ink-rgb),0.5)",
          }}
        >
          {compareMode ? `COMPARE · ${pinned.length}/2` : "COMPARE"}
        </button>
      </div>

      {/* ── Position filter pills ── */}
      <div className="flex gap-1 px-5 pb-2.5 relative z-10">
        {POSITION_OPTIONS.map((opt) => {
          const isActive = positionFilter === opt.value;
          return (
            <button
              key={opt.value}
              onClick={() => { setPositionFilter(opt.value); setSelected(null); }}
              className="flex-1 py-1.5 rounded-[7px] text-[10px] font-bold border transition-all"
              style={{
                background: isActive ? "rgba(var(--fs-ink-rgb),0.07)" : "rgba(var(--fs-ink-rgb),0.02)",
                borderColor: isActive ? "rgba(var(--fs-ink-rgb),0.14)" : "rgba(var(--fs-ink-rgb),0.05)",
                color: isActive ? "rgba(var(--fs-ink-rgb),0.85)" : "rgba(var(--fs-ink-rgb),0.45)",
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* ── Nation filter rail (horizontally scrollable) ── */}
      <div className="pb-2.5 relative z-10">
        <div className="flex items-center justify-between px-5 mb-1.5">
          <span className="font-mono text-[10px] font-bold tracking-[1.5px] text-text-primary/45 uppercase">Nation</span>
          {teamFilter && (
            <button
              onClick={() => handleTeamSelect(null)}
              className="font-mono text-[10px] font-bold tracking-[1px] text-text-primary/55 hover:text-text-primary/85 transition-colors uppercase"
            >
              clear
            </button>
          )}
        </div>
        <div
          className="flex gap-1.5 overflow-x-auto pl-5 pr-5 pb-1 [&::-webkit-scrollbar]:hidden"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          <button
            onClick={() => handleTeamSelect(null)}
            className="shrink-0 h-9 px-3 rounded-[9px] border text-[10px] font-bold uppercase tracking-[1px] transition-all flex items-center justify-center"
            style={{
              background: teamFilter === null ? "rgba(var(--fs-ink-rgb),0.07)" : "rgba(var(--fs-ink-rgb),0.02)",
              borderColor: teamFilter === null ? "rgba(var(--fs-ink-rgb),0.16)" : "rgba(var(--fs-ink-rgb),0.05)",
              color: teamFilter === null ? "rgba(var(--fs-ink-rgb),0.9)" : "rgba(var(--fs-ink-rgb),0.5)",
            }}
          >
            All
          </button>
          {teamOptions.map((t) => {
            const isActive = teamFilter === t.name;
            const col = lightenIfVisible(t.colour_primary ?? WC_THEME.neutralAccent);
            return (
              <button
                key={t.name}
                onClick={() => handleTeamSelect(t.name)}
                title={t.name}
                className="shrink-0 h-9 w-9 rounded-[9px] border transition-all flex items-center justify-center relative"
                style={{
                  background: isActive ? `${col}22` : "rgba(var(--fs-ink-rgb),0.02)",
                  borderColor: isActive ? col : "rgba(var(--fs-ink-rgb),0.05)",
                  boxShadow: isActive ? `0 0 0 1px ${col}55, 0 4px 14px ${col}33` : "none",
                }}
              >
                {t.badge_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={t.badge_url}
                    alt={t.name}
                    crossOrigin="anonymous"
                    className="w-6 h-6 object-contain"
                    style={{ opacity: isActive ? 1 : 0.72, filter: isActive ? "none" : "saturate(0.85)" }}
                  />
                ) : (
                  <span className="font-mono text-[10px] font-extrabold text-text-primary/70">
                    {t.name.slice(0, 3).toUpperCase()}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Min minutes slider — WC-scaled (0-900, ~10 matches for a finalist) ── */}
      <div className="px-5 pb-3.5 relative z-10">
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-mono text-[10px] font-bold tracking-[1.5px] text-text-primary/45 uppercase">Min Minutes</span>
          <span className="font-mono text-[10px] font-extrabold text-text-primary/70">{minMinutes}&apos;</span>
        </div>
        <input
          type="range"
          min={0}
          max={900}
          step={90}
          value={minMinutes}
          onChange={(e) => { setMinMinutes(Number(e.target.value)); setSelected(null); }}
          className="w-full h-1 rounded-full appearance-none cursor-pointer accent-text-primary/70"
          style={{ background: "rgba(var(--fs-ink-rgb),0.08)" }}
        />
      </div>

      {/* ── Zoom controls — outside the SVG entirely, not floating inside
          the plot. A fixed in-plot corner control was recurringly colliding
          with standout labels/badges near the top-right (exactly where
          the best players tend to cluster for most presets); moving it
          out removes that whole class of overlap instead of dodging it. */}
      <div className="flex items-center justify-end gap-1.5 mx-3 sm:mx-2.5 mb-2 sm:mb-1.5">
        <span className="font-mono text-[10px] font-bold text-text-primary/45 mr-1">{zoom}×</span>
        <button
          onClick={zoomOut}
          disabled={!canZoomOut}
          className="w-8 h-8 rounded-[6px] border flex items-center justify-center text-text-primary/70 disabled:opacity-30 disabled:cursor-default"
          style={{ background: "rgba(var(--fs-ink-rgb),0.04)", borderColor: "rgba(var(--fs-ink-rgb),0.1)" }}
        >
          <svg width="10" height="2" viewBox="0 0 10 2"><rect width="10" height="2" rx="1" fill="currentColor" /></svg>
        </button>
        <button
          onClick={zoomIn}
          disabled={!canZoomIn}
          className="w-8 h-8 rounded-[6px] border flex items-center justify-center text-text-primary/70 disabled:opacity-30 disabled:cursor-default"
          style={{ background: "rgba(var(--fs-ink-rgb),0.04)", borderColor: "rgba(var(--fs-ink-rgb),0.1)" }}
        >
          <svg width="10" height="10" viewBox="0 0 10 10"><rect y="4" width="10" height="2" rx="1" fill="currentColor" /><rect x="4" width="2" height="10" rx="1" fill="currentColor" /></svg>
        </button>
      </div>

      {/* ── Chart ── */}
      <div
        ref={wrapRef}
        className={`mx-3 sm:mx-2.5 rounded-xl overflow-visible relative bg-text-primary/[0.012] border border-text-primary/[0.04] p-3 sm:p-1.5 ${zoom > 1 ? "cursor-grab active:cursor-grabbing select-none" : ""}`}
        style={{
          boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.015)",
          touchAction: zoom > 1 ? "none" : "auto",
          WebkitUserSelect: zoom > 1 ? "none" : "auto",
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
      >
        <div className="absolute -top-px -left-px right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent rounded-tl-xl pointer-events-none" />

        <svg ref={svgRef} viewBox={`0 0 ${CW} ${CH}`} className="w-full block relative z-[1]" style={{ overflow: "visible" }}>
          <defs>
            <filter id="wcDotGlow">
              <feGaussianBlur stdDeviation="4" />
            </filter>
            <clipPath id="wcPlotClip">
              <rect x={ML} y={MT} width={PW} height={PH} />
            </clipPath>
          </defs>

          {/* Grid */}
          {Array.from({ length: 6 }, (_, i) => {
            const v = (yMax / 5) * i;
            const y = sy(v);
            return (
              <g key={`yg-${i}`}>
                <line x1={ML} y1={y} x2={ML + PW} y2={y} stroke="rgba(var(--fs-ink-rgb),0.04)" strokeWidth="0.5" />
                <text x={ML - 6} y={y + 3} textAnchor="end" fontFamily="monospace" fontSize="10.5" fontWeight="600" fill="rgba(var(--fs-ink-rgb),0.45)">
                  {fmtValue(v, yKey, per90)}
                </text>
              </g>
            );
          })}
          {Array.from({ length: 6 }, (_, i) => {
            const v = (xMax / 5) * i;
            const x = sx(v);
            return (
              <g key={`xg-${i}`}>
                <line x1={x} y1={MT} x2={x} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.04)" strokeWidth="0.5" />
                <text x={x} y={MT + PH + 14} textAnchor="middle" fontFamily="monospace" fontSize="10.5" fontWeight="600" fill="rgba(var(--fs-ink-rgb),0.45)">
                  {fmtValue(v, xKey, per90)}
                </text>
              </g>
            );
          })}

          {/* Axis lines */}
          <line x1={ML} y1={MT} x2={ML} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.12)" strokeWidth="0.7" />
          <line x1={ML} y1={MT + PH} x2={ML + PW} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.12)" strokeWidth="0.7" />

          {/* Axis labels */}
          <text x={ML + PW / 2} y={CH - 4} textAnchor="middle" fontFamily="monospace" fontSize="11" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.55)" letterSpacing="1.2">
            {LABELS[xKey].toUpperCase()}{per90 && STAT_OPTIONS.find((o) => o.value === xKey)?.per90 ? " / 90" : ""}
          </text>
          <text
            x="10" y={MT + PH / 2} textAnchor="middle" fontFamily="monospace" fontSize="11" fontWeight="700"
            fill="rgba(var(--fs-ink-rgb),0.55)" letterSpacing="1.2" transform={`rotate(-90 10 ${MT + PH / 2})`}
          >
            {LABELS[yKey].toUpperCase()}{per90 && STAT_OPTIONS.find((o) => o.value === yKey)?.per90 ? " / 90" : ""}
          </text>

          {/* Mean crosshair */}
          <line x1={sx(xMean)} y1={MT} x2={sx(xMean)} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth="0.8" strokeDasharray="3 3" />
          <line x1={ML} y1={sy(yMean)} x2={ML + PW} y2={sy(yMean)} stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth="0.8" strokeDasharray="3 3" />
          <text x={sx(xMean) + 4} y={MT + 11} fontFamily="monospace" fontSize="10" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.45)">avg</text>
          <text x={ML + PW - 3} y={sy(yMean) - 4} textAnchor="end" fontFamily="monospace" fontSize="10" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.45)">avg</text>

          {/* R² label — top-left, below the "avg" crosshair label (which can
              sit right on top of it when the mean is near the left edge)
              and given its own backing rect so it stays legible over
              whatever badges/dots are underneath. */}
          {regression && (
            <g>
              <rect x={ML + 2} y={MT + 15} width={84} height={16} rx={3} fill="rgba(10,10,14,0.7)" />
              <text x={ML + 6} y={MT + 26} fontFamily="monospace" fontSize="10.5" fontWeight="700" fill="rgba(255,255,255,0.55)">
                R&sup2; = {regression.r2.toFixed(3)}
              </text>
            </g>
          )}

          {/* Quadrant labels */}
          {currentPreset && (
            <>
              <text x={sx(xMean) + (ML + PW - sx(xMean)) / 2} y={MT + (sy(yMean) - MT) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="10.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.32)" letterSpacing="0.5">
                {currentPreset.quadrants[0]}
              </text>
              <text x={ML + (sx(xMean) - ML) / 2} y={MT + (sy(yMean) - MT) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="10.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.32)" letterSpacing="0.5">
                {currentPreset.quadrants[1]}
              </text>
              <text x={sx(xMean) + (ML + PW - sx(xMean)) / 2} y={sy(yMean) + (MT + PH - sy(yMean)) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="10.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.32)" letterSpacing="0.5">
                {currentPreset.quadrants[2]}
              </text>
              <text x={ML + (sx(xMean) - ML) / 2} y={sy(yMean) + (MT + PH - sy(yMean)) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="10.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.32)" letterSpacing="0.5">
                {currentPreset.quadrants[3]}
              </text>
            </>
          )}

          {/* Zoomed content — trend line, dots/photos, hit areas, compare connector. */}
          <g clipPath="url(#wcPlotClip)">
            {/* Trend line */}
            {regression && (
              <line
                x1={zx(sx(regression.xMin))}
                y1={zy(sy(regression.m * regression.xMin + regression.b))}
                x2={zx(sx(regression.xMax))}
                y2={zy(sy(regression.m * regression.xMax + regression.b))}
                stroke="rgba(255,255,255,0.35)"
                strokeWidth="1"
              />
            )}

            {/* Compare mode connector */}
            {compareMode && pinnedPlayers.length === 2 && (() => {
              const a = plotPos(pinnedPlayers[0]);
              const b = plotPos(pinnedPlayers[1]);
              return (
                <line x1={a.cx} y1={a.cy} x2={b.cx} y2={b.cy} stroke="rgba(var(--fs-ink-rgb),0.35)" strokeWidth="1.2" strokeDasharray="3 3" />
              );
            })()}

            {/* Player nodes — every player renders as their nation's badge in
                a ring, sized uniformly by minutes (not enlarged for
                outliers, so standouts don't hide the players behind them).
                Standout players additionally get a name-callout badge. */}
            {renderOrder.map((p) => {
              const id = p.lens_wc_player_id;
              const { cx, cy } = plotPos(p);
              const col = lightenIfVisible(p.nation_colour ?? WC_THEME.neutralAccent);
              const isSel = id === selected;
              const isPin = pinned.includes(id);
              const isStandout = standoutIds.has(id);

              const minNorm = p.minutes / maxMinutes;
              const baseR = NODE_R_MIN + minNorm * (NODE_R_MAX - NODE_R_MIN);
              const r = isSel || isPin ? baseR + 3 : baseR;
              const labelY = labelPositions.get(id);
              // Ring border only for standouts/selected/pinned — a ring on
              // every single node was too visually heavy against the sheer
              // number of players plotted at once.
              const ringed = isSel || isPin || isStandout;

              return (
                <g key={id}>
                  {(isSel || isPin) && (
                    <circle cx={cx} cy={cy} r={r + 8} fill={col} opacity={0.08} filter="url(#wcDotGlow)" />
                  )}
                  <foreignObject x={cx - r} y={cy - r} width={r * 2} height={r * 2} style={{ overflow: "visible" }}>
                    <div
                      style={{
                        width: r * 2,
                        height: r * 2,
                        borderRadius: "50%",
                        overflow: "hidden",
                        border: ringed ? `${isSel || isPin ? 2 : 1}px solid ${col}` : "none",
                        boxShadow: isSel || isPin ? `0 0 10px ${col}88` : "none",
                        background: ringed ? "rgba(16,16,20,0.92)" : "transparent",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {p.nation_badge && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.nation_badge}
                          alt=""
                          crossOrigin="anonymous"
                          style={{ width: "82%", height: "82%", objectFit: "contain" }}
                        />
                      )}
                    </div>
                  </foreignObject>
                  {(isSel || isPin) && (
                    <text x={cx} y={cy - r - 8} textAnchor="middle" fontSize="12.5" fontWeight="800" fill="rgba(var(--fs-ink-rgb),0.92)">
                      {p.full_name}
                    </text>
                  )}
                  {/* Minimal label for standouts — plain text, no filled
                      pill. A dark stroke rendered behind the fill (via
                      paint-order) keeps it legible over a busy cluster of
                      badges without the visual weight of a background box. */}
                  {!isSel && !isPin && isStandout && labelY !== undefined && (
                    <text
                      x={cx} y={labelY} textAnchor="middle" fontSize="8" fontWeight="700"
                      fill="rgba(255,255,255,0.92)" stroke="rgba(0,0,0,0.75)" strokeWidth="2.5"
                      paintOrder="stroke fill" strokeLinejoin="round"
                    >
                      {p.full_name}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Hit areas */}
            {hitOrder.map((id) => {
              const p = filtered.find((pl) => pl.lens_wc_player_id === id);
              if (!p) return null;
              const { cx, cy } = plotPos(p);
              return (
                <circle
                  key={`hit-${id}`}
                  cx={cx} cy={cy} r={5} fill="transparent" className="cursor-pointer"
                  onClick={() => handleDotClick(id)}
                  onMouseEnter={() => handleHover(id)}
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}
          </g>

        </svg>

        {/* Tooltip — no whitespace-nowrap: long stat labels (e.g.
            "Line-Breaking Passes") need to be able to wrap onto a second
            line within max-w instead of spilling out past the box edge. */}
        {hoveredPlayer && hovered && (
          <div
            className="absolute pointer-events-none z-50 px-3.5 py-2.5 rounded-[11px] border border-text-primary/[0.07] w-[210px]"
            style={{ left: tipPos.left, top: tipPos.top, background: "rgba(8,8,12,0.94)", backdropFilter: "blur(14px)", boxShadow: "0 8px 28px rgba(0,0,0,0.6)" }}
          >
            <p className="text-[12px] font-extrabold text-text-primary/90 mb-0.5 truncate">{hoveredPlayer.full_name}</p>
            <div className="flex items-center gap-1.5 mb-1.5">
              <span className="font-mono text-[9.5px] font-bold" style={{ color: lightenIfVisible(hoveredPlayer.nation_colour ?? WC_THEME.neutralAccent) + "ee" }}>
                {hoveredPlayer.country_name ?? ""}
              </span>
              <span className="font-mono text-[10px] font-semibold text-text-primary/45">
                {hoveredPlayer.pos_cat} &middot; {hoveredPlayer.minutes}&apos;
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="text-center">
                <p className="font-mono text-[13px] font-extrabold text-text-primary/85">
                  {fmtValue(statValue(hoveredPlayer, xKey, per90), xKey, per90)}
                </p>
                <p className="text-[10px] font-semibold text-text-primary/55 uppercase tracking-wide mt-0.5">
                  {LABELS[xKey]}{per90 && STAT_OPTIONS.find((o) => o.value === xKey)?.per90 ? " /90" : ""}
                </p>
              </div>
              <div className="text-center">
                <p className="font-mono text-[13px] font-extrabold text-text-primary/85">
                  {fmtValue(statValue(hoveredPlayer, yKey, per90), yKey, per90)}
                </p>
                <p className="text-[10px] font-semibold text-text-primary/55 uppercase tracking-wide mt-0.5">
                  {LABELS[yKey]}{per90 && STAT_OPTIONS.find((o) => o.value === yKey)?.per90 ? " /90" : ""}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Compare strip ── */}
      {compareMode && pinnedPlayers.length === 2 && (() => {
        const [a, b] = pinnedPlayers;
        const ax = statValue(a, xKey, per90);
        const bx = statValue(b, xKey, per90);
        const ay = statValue(a, yKey, per90);
        const by = statValue(b, yKey, per90);
        const xWinner = ax > bx ? "a" : ax < bx ? "b" : null;
        const yWinner = ay > by ? "a" : ay < by ? "b" : null;
        return (
          <div className="mx-5 mt-3.5 mb-1 rounded-[12px] border border-text-primary/[0.07] bg-text-primary/[0.03] p-3 relative z-[1]">
            <div className="grid grid-cols-2 gap-3">
              {[a, b].map((p, idx) => {
                const key = idx === 0 ? "a" : "b";
                const xW = xWinner === key;
                const yW = yWinner === key;
                return (
                  <div key={p.lens_wc_player_id} className="flex flex-col">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <div className="w-2 h-2 rounded-full shrink-0" style={{ background: lightenIfVisible(p.nation_colour ?? WC_THEME.neutralAccent) }} />
                      <p className="text-[11px] font-extrabold text-text-primary/90 truncate">{p.full_name}</p>
                    </div>
                    <p className="font-mono text-[8.5px] font-semibold text-text-primary/40 mb-1.5 truncate">
                      {p.country_name} &middot; {p.pos_cat}
                    </p>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <p className="text-[10px] uppercase tracking-wide font-semibold text-text-primary/45 mb-0.5">
                          {LABELS[xKey]}{per90 && STAT_OPTIONS.find((o) => o.value === xKey)?.per90 ? " /90" : ""}
                        </p>
                        <p className={`font-mono text-[13px] font-extrabold ${xW ? "text-text-primary/95" : "text-text-primary/50"}`}>
                          {xW && "▲ "}{fmtValue(idx === 0 ? ax : bx, xKey, per90)}
                        </p>
                      </div>
                      <div className="flex-1">
                        <p className="text-[10px] uppercase tracking-wide font-semibold text-text-primary/45 mb-0.5">
                          {LABELS[yKey]}{per90 && STAT_OPTIONS.find((o) => o.value === yKey)?.per90 ? " /90" : ""}
                        </p>
                        <p className={`font-mono text-[13px] font-extrabold ${yW ? "text-text-primary/95" : "text-text-primary/50"}`}>
                          {yW && "▲ "}{fmtValue(idx === 0 ? ay : by, yKey, per90)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {compareMode && pinnedPlayers.length < 2 && (
        <div className="mx-5 mt-3 mb-1 rounded-[10px] border border-dashed border-text-primary/[0.08] bg-text-primary/[0.015] px-3 py-2 text-[10px] font-medium text-text-primary/45 text-center relative z-[1]">
          {pinnedPlayers.length === 0
            ? "Tap any two players to compare them head-to-head."
            : `1 player pinned — pick one more to compare (currently: ${pinnedPlayers[0].full_name}).`}
        </div>
      )}

      {/* ── Legend ── */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 items-center px-5 pt-3 pb-1.5 relative z-[1]">
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-text-primary/60">
          <div className="w-2.5 h-2.5 rounded-full bg-text-primary/50" />
          Player (nation badge)
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-text-primary/60">
          <svg width="22" height="12"><circle cx="6" cy="6" r="2.5" fill="rgba(var(--fs-ink-rgb),0.5)" /><circle cx="16" cy="6" r="5" fill="rgba(var(--fs-ink-rgb),0.5)" /></svg>
          Size = Minutes
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-text-primary/60">
          <div className="w-3 h-3 rounded-full border border-white/40" />
          Name tag = Standout
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-text-primary/60">
          <svg width="16" height="8"><line x1="0" y1="7" x2="16" y2="1" stroke="rgba(255,255,255,0.4)" strokeWidth="1" /></svg>
          Trend line (R&sup2;)
        </div>
      </div>

      {/* ── Insight bar ── */}
      <div className="mx-5 mb-14 px-3 py-2.5 rounded-[9px] bg-text-primary/[0.025] border border-text-primary/[0.05] text-[10px] font-medium text-text-primary/60 leading-relaxed relative z-[1]">
        {insightPlayer ? (
          <span>
            <strong className="text-text-primary/85 font-extrabold">{insightPlayer.full_name}</strong>
            {" "}
            ({insightPlayer.country_name ?? ""}, {insightPlayer.minutes}&apos;) &mdash;{" "}
            <span className="font-mono font-bold text-[10.5px] text-text-primary/85">
              {fmtValue(statValue(insightPlayer, xKey, per90), xKey, per90)}
            </span>{" "}
            {LABELS[xKey]}
            {per90 && STAT_OPTIONS.find((o) => o.value === xKey)?.per90 ? "/90" : ""}
            ,{" "}
            <span className="font-mono font-bold text-[10.5px] text-text-primary/85">
              {fmtValue(statValue(insightPlayer, yKey, per90), yKey, per90)}
            </span>{" "}
            {LABELS[yKey]}
            {per90 && STAT_OPTIONS.find((o) => o.value === yKey)?.per90 ? "/90" : ""}
            .
          </span>
        ) : compareMode ? (
          "Compare Mode — pin two players to see their stats head-to-head."
        ) : (
          "Pick a story preset, or choose your own X/Y metrics. Toggle Per 90 for rate stats. Filter by position, nation or minutes."
        )}
      </div>

      <div className="h-[2px] bg-gradient-to-r from-transparent via-text-primary/[0.04] to-transparent" />
    </div>
  );
}
