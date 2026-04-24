"use client";

import { useRef, useEffect, useState, useCallback, useMemo } from "react";
import type { HeatmapCell, TouchEvent, HeatmapFilter } from "@/types/player";

/* ─── Filter config ─── */
const FILTERS: { key: HeatmapFilter; label: string }[] = [
  { key: "all", label: "All touches" },
  { key: "pass", label: "Passes" },
  { key: "carry", label: "Carries" },
  { key: "shot", label: "Shots" },
  { key: "dribble", label: "Dribbles" },
  { key: "defensive", label: "Defensive" },
];

/* ─── Event type → filter category mapping ─── */
function eventToFilter(eventType: string): HeatmapFilter {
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
interface ZoneInfo {
  full: string;
  abbr: string;
}

function classifyZone(x: number, y: number): ZoneInfo {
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

/* ─── Hot colour ramp (red/orange/yellow) ─── */
const HEAT_STOPS: [number, [number, number, number, number]][] = [
  [0.00, [0, 0, 0, 0]],         // transparent
  [0.08, [30, 60, 20, 60]],     // very faint olive edge
  [0.22, [80, 140, 30, 130]],   // dark yellow-green
  [0.40, [170, 200, 40, 175]],  // yellow-green
  [0.55, [235, 220, 55, 210]],  // yellow
  [0.72, [245, 170, 45, 225]],  // orange
  [0.86, [235, 90, 35, 240]],   // red-orange
  [1.00, [195, 25, 25, 255]],   // deep red
];

function heatColour(t: number): [number, number, number, number] {
  let lo = HEAT_STOPS[0];
  let hi = HEAT_STOPS[HEAT_STOPS.length - 1];
  for (let i = 0; i < HEAT_STOPS.length - 1; i++) {
    if (t >= HEAT_STOPS[i][0] && t <= HEAT_STOPS[i + 1][0]) {
      lo = HEAT_STOPS[i];
      hi = HEAT_STOPS[i + 1];
      break;
    }
  }
  const span = hi[0] - lo[0];
  const f = span === 0 ? 0 : (t - lo[0]) / span;
  return [
    Math.round(lo[1][0] + (hi[1][0] - lo[1][0]) * f),
    Math.round(lo[1][1] + (hi[1][1] - lo[1][1]) * f),
    Math.round(lo[1][2] + (hi[1][2] - lo[1][2]) * f),
    Math.round(lo[1][3] + (hi[1][3] - lo[1][3]) * f),
  ];
}

/* ─── Paint heatmap: per-touch rendering with stamp + additive blending ─── */
function paintTouches(
  canvas: HTMLCanvasElement,
  touches: TouchEvent[],
) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, W, H);
  if (touches.length === 0) return;

  // Pitch boundary padding — match SVG viewBox (680×440) pitch rect at (20,15)
  const padX = W * (20 / 680);
  const padY = H * (15 / 440);
  const pitchW = W - padX * 2;
  const pitchH = H - padY * 2;

  // Safety cap for pathologically large touch sets (EPL full-season DMs etc.)
  // Visually indistinguishable since every touch in such sets is already in
  // a dense cluster. Keeps worst-case render under ~25 ms.
  let toDraw = touches;
  if (toDraw.length > 5000) {
    const step = Math.ceil(toDraw.length / 5000);
    toDraw = toDraw.filter((_, i) => i % step === 0);
  }

  // ─── Pre-render disc stamp (drawn once, reused for every touch) ───
  // Using drawImage of a cached stamp is 5-10× faster than creating
  // a fresh radial gradient for every touch.
  const STAMP_RADIUS = 22;
  const STAMP_SIZE = STAMP_RADIUS * 2;
  const STAMP_INTENSITY = 0.15;

  const stamp = document.createElement("canvas");
  stamp.width = STAMP_SIZE;
  stamp.height = STAMP_SIZE;
  const sctx = stamp.getContext("2d");
  if (!sctx) return;
  const sgrad = sctx.createRadialGradient(
    STAMP_RADIUS, STAMP_RADIUS, 0,
    STAMP_RADIUS, STAMP_RADIUS, STAMP_RADIUS,
  );
  sgrad.addColorStop(0, `rgba(0,0,0,${STAMP_INTENSITY})`);
  sgrad.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, STAMP_SIZE, STAMP_SIZE);

  // ─── Pass 1: additively stamp each touch onto offscreen canvas ───
  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  const octx = off.getContext("2d", { willReadFrequently: true });
  if (!octx) return;

  octx.clearRect(0, 0, W, H);
  octx.globalCompositeOperation = "lighter";

  for (const t of toDraw) {
    // WS coords (0-100) → canvas pixels
    // x: 0 = own goal (left of screen), 100 = opponent goal (right of screen)
    // y: 0 = right side of pitch (bottom of screen), 100 = left side (top of screen)
    const cx = padX + (t.x / 100) * pitchW;
    const cy = padY + ((100 - t.y) / 100) * pitchH;
    octx.drawImage(stamp, cx - STAMP_RADIUS, cy - STAMP_RADIUS);
  }

  octx.globalCompositeOperation = "source-over";

  // ─── Pass 2: Gaussian blur smoothing pass ───
  // Individual stamps can read as speckled dots for medium-density
  // clusters. A short (~5 px) blur smooths neighbouring stamps into
  // continuous yellow/orange zones without washing out isolated
  // touches or melting tight hotspots. Native canvas filter is
  // GPU-accelerated, so the cost is ~5–10 ms even on a full season.
  const blurred = document.createElement("canvas");
  blurred.width = W;
  blurred.height = H;
  const bctx = blurred.getContext("2d", { willReadFrequently: true });
  if (!bctx) return;
  bctx.clearRect(0, 0, W, H);
  bctx.filter = "blur(5px)";
  bctx.drawImage(off, 0, 0);
  bctx.filter = "none";

  // ─── Pass 3: map accumulated alpha through colour ramp ───
  const imgData = bctx.getImageData(0, 0, W, H);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const alpha = d[i + 3];
    if (alpha < 5) {
      d[i + 3] = 0;
      continue;
    }
    const t = Math.min(alpha / 255, 1);
    const [r, g, b, a] = heatColour(t);
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = a;
  }
  bctx.putImageData(imgData, 0, 0);

  // ─── Composite onto main canvas, clipped to pitch area ───
  ctx.save();
  ctx.beginPath();
  ctx.rect(padX, padY, pitchW, pitchH);
  ctx.clip();
  ctx.drawImage(blurred, 0, 0);
  ctx.restore();
}

/* ─── Compute header stats ─── */
function computeStats(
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

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */
interface TouchHeatmapProps {
  /** @deprecated No longer used — rendering is now per-touch, not grid-based. Kept for prop compatibility. */
  initialCells?: HeatmapCell[];
  touchEvents: TouchEvent[];
  playerName: string;
  /** @deprecated No longer used — filtering is now client-side. Kept for prop compatibility. */
  lensPlayerId?: string;
  /** When true, keep the "GK" zone as-is. For outfield players we re-attribute
   *  deep own-box touches (x < 17) to the nearest CB zone so the "main zone"
   *  label reflects genuine defensive work instead of mislabelling Tarkowski
   *  as a goalkeeper. */
  isGoalkeeper?: boolean;
}

export function TouchHeatmap({
  touchEvents,
  playerName,
  isGoalkeeper = false,
}: TouchHeatmapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const [activeFilter, setActiveFilter] = useState<HeatmapFilter>("all");
  const [selectedTouch, setSelectedTouch] = useState<TouchEvent | null>(null);

  // Filter touches client-side — instant, no round-trip
  const filteredTouches = useMemo(() => {
    return activeFilter === "all"
      ? touchEvents
      : touchEvents.filter((t) => eventToFilter(t.event_type) === activeFilter);
  }, [touchEvents, activeFilter]);

  const stats = computeStats(touchEvents, activeFilter, isGoalkeeper);

  // Fixed canvas resolution
  const CANVAS_W = 840;
  const CANVAS_H = 544;

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;

    paintTouches(canvas, filteredTouches);
  }, [filteredTouches]);

  useEffect(() => {
    paint();
  }, [paint]);

  function handleFilterChange(filter: HeatmapFilter) {
    if (filter === activeFilter) return;
    setActiveFilter(filter);
    setSelectedTouch(null);
  }

  // Handle tap/click on pitch — find nearest touch
  function handlePitchTap(e: React.MouseEvent | React.TouchEvent) {
    const outer = outerRef.current;
    if (!outer) return;

    const rect = outer.getBoundingClientRect();
    let clientX: number, clientY: number;

    if ("touches" in e) {
      if (e.touches.length === 0) return;
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    // Convert pixel position to WS coordinates (0-100)
    const wsX = ((clientX - rect.left) / rect.width) * 100;
    const wsY = 100 - ((clientY - rect.top) / rect.height) * 100;

    // Find nearest touch in the current filter pool
    let best: TouchEvent | null = null;
    let bestDist = Infinity;
    for (const t of filteredTouches) {
      const dx = wsX - t.x;
      const dy = wsY - t.y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }

    if (best && bestDist < 225) {
      setSelectedTouch(best);
    } else {
      setSelectedTouch(null);
    }
  }

  if (touchEvents.length === 0) return null;

  return (
    <div>
      <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
        Heatmap
      </h2>
      <div
        // pb-12 reserves a 48px strip at the bottom for the Shareable share
        // button (right) and the capture-only watermark (left) so they
        // don't overlap the low→high gradient legend on the left or the
        // "Attack →" indicator on the right of the last row.
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4 pb-12 relative overflow-hidden"
        style={{
          background: "#0a0a0a",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
        }}
      >
        {/* Glass sheen */}
        <div
          className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none"
          style={{
            background: "linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)",
            borderRadius: "var(--radius-card) 0 0 0",
          }}
        />

        {/* Header */}
        <div className="relative flex justify-between items-start mb-3">
          <div>
            <p className="text-[#e8e8e8] text-[15px] font-medium">
              {playerName}
            </p>
            <p className="text-white/25 text-xs mt-0.5">
              2025/26 · Premier League
            </p>
          </div>
          <div className="flex gap-4">
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                {stats.total}
              </p>
              <p className="text-white/25 text-[11px]">touches</p>
            </div>
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium">
                {stats.mainZone}
              </p>
              <p className="text-white/25 text-[11px]">main zone</p>
            </div>
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                {stats.attPct}%
              </p>
              <p className="text-white/25 text-[11px]">att. half</p>
            </div>
          </div>
        </div>

        {/* Pitch container — dark green turf, glassmorphism border */}
        <div
          ref={outerRef}
          className="relative w-full overflow-hidden rounded-lg"
          style={{
            aspectRatio: "105 / 68",
            background:
              "linear-gradient(180deg, #16372a 0%, #123024 50%, #16372a 100%)",
            border: "1px solid rgba(255,255,255,0.06)",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,0.05), inset 0 0 40px rgba(0,0,0,0.35), 0 0 30px rgba(0,0,0,0.3)",
          }}
          onClick={handlePitchTap}
          onTouchStart={handlePitchTap}
        >
          {/* Subtle inner glass sheen */}
          <div
            className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-[1]"
            style={{
              background: "linear-gradient(135deg, rgba(255,255,255,0.035) 0%, transparent 60%)",
              borderRadius: "8px 0 0 0",
            }}
          />

          {/* Canvas layer (heatmap) */}
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full z-[2]"
          />

          {/* SVG pitch markings overlay */}
          <svg
            viewBox="0 0 680 440"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none z-[3]"
          >
            {/* Pitch outline */}
            <rect x="20" y="15" width="640" height="410" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.4" />
            {/* Centre line (dashed) */}
            <line x1="340" y1="15" x2="340" y2="425" stroke="rgba(255,255,255,0.18)" strokeWidth="1" strokeDasharray="6 4" />
            {/* Centre circle */}
            <circle cx="340" cy="220" r="56" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
            <circle cx="340" cy="220" r="3" fill="rgba(255,255,255,0.28)" />
            {/* Left penalty area */}
            <rect x="20" y="130" width="88" height="180" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
            <rect x="20" y="173" width="40" height="94" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="0.9" />
            <circle cx="108" cy="220" r="3" fill="rgba(255,255,255,0.28)" />
            <path d="M108 173 Q158 220 108 267" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="0.9" />
            {/* Right penalty area */}
            <rect x="572" y="130" width="88" height="180" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
            <rect x="620" y="173" width="40" height="94" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="0.9" />
            <circle cx="572" cy="220" r="3" fill="rgba(255,255,255,0.28)" />
            <path d="M572 173 Q522 220 572 267" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="0.9" />
            {/* Goals */}
            <rect x="4" y="193" width="16" height="54" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1.6" />
            <rect x="660" y="193" width="16" height="54" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1.6" />
          </svg>
        </div>

        {/* Filter pills — glass style */}
        <div className="relative flex gap-1.5 mt-3 overflow-x-auto hide-scrollbar pb-0.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => handleFilterChange(f.key)}
              className={`shrink-0 px-3 py-1 rounded-full text-[11px] border transition-all ${
                activeFilter === f.key
                  ? "bg-white/[0.07] border-white/20 text-white/70"
                  : "bg-transparent border-white/[0.08] text-white/25"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Info bar — glass style, shows on tap */}
        {selectedTouch && (
          <div className="relative mt-3 bg-white/[0.03] border border-white/[0.06] rounded-[10px] px-3.5 py-2.5">
            <p className="text-white/80 text-[13px] font-medium mb-1.5">
              {selectedTouch.event_type} · {selectedTouch.minute}&apos;
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Action</span>
                <span className="text-white/60 text-xs font-medium">
                  {selectedTouch.event_type}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Minute</span>
                <span className="text-white/60 text-xs font-medium">
                  {selectedTouch.minute}&apos;
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Zone</span>
                <span className="text-white/60 text-xs font-medium">
                  {classifyZone(selectedTouch.x, selectedTouch.y).full}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Outcome</span>
                <span className="text-white/60 text-xs font-medium">
                  {selectedTouch.outcome ?? "—"}
                </span>
              </div>
              {selectedTouch.is_key_pass && (
                <div className="flex justify-between col-span-2">
                  <span className="text-white/25 text-xs">Key pass</span>
                  <span className="text-[#f5a93c] text-xs font-medium">Yes</span>
                </div>
              )}
              {selectedTouch.is_progressive && (
                <div className="flex justify-between col-span-2">
                  <span className="text-white/25 text-xs">Progressive</span>
                  <span className="text-[#f5a93c] text-xs font-medium">Yes</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer: legend + direction */}
        <div className="relative flex items-center justify-between mt-3 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="text-white/30 text-[11px]">Low</span>
            <div
              className="w-[100px] h-2.5 rounded-full border border-white/[0.08]"
              style={{
                background:
                  "linear-gradient(to right, rgba(30,60,20,0.4), rgba(170,200,40,0.7), rgba(235,220,55,0.85), rgba(245,170,45,0.9), rgba(235,90,35,0.95), rgb(195,25,25))",
              }}
            />
            <span className="text-white/30 text-[11px]">High</span>
          </div>
          <div className="flex items-center gap-1.5 text-white/25 text-[11px]">
            <span>Attack</span>
            <div className="flex items-center gap-0.5">
              <div className="w-8 h-[1.5px] bg-white/20" />
              <div
                className="w-0 h-0"
                style={{
                  borderTop: "4px solid transparent",
                  borderBottom: "4px solid transparent",
                  borderLeft: "6px solid rgba(255,255,255,0.20)",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
