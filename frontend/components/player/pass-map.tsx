"use client";

import { useState, useMemo } from "react";
import type { PassEvent, PassFilter } from "@/types/player";

/* ─── Filter config ───
 *
 * "all" / "progressive" / "key" → open-play only (corners excluded)
 * "corner" → corners only (pill only rendered when player has ≥ 5 corners)
 */
const BASE_FILTERS: { key: PassFilter; label: string }[] = [
  { key: "all", label: "All passes" },
  { key: "progressive", label: "Progressive" },
  { key: "key", label: "Key passes" },
];

/* ─── Corner detection — coordinate heuristic ───
 *
 * Corners are kicked from the exact attacking corner flag in WhoScored coords:
 *   x ≈ 100  AND  (y ≈ 0 OR y ≈ 100)
 *
 * Tolerance of 1 unit handles minor jitter. ~99%+ accurate and zero DB changes.
 * (Proper is_corner flag from WhoScored qualifiers is a future backend task.)
 */
function isCorner(p: PassEvent): boolean {
  return p.x >= 99 && (p.y <= 1 || p.y >= 99);
}

/* Visibility threshold — hide corner tab for non-takers (e.g. Haaland) */
const CORNER_TAB_THRESHOLD = 5;

/* ─── SVG coordinate system (horizontal pitch, 680×440 viewBox) ─── */
const PAD_X = 20;
const PAD_Y = 15;
const PITCH_W = 640;
const PITCH_H = 410;

/** WhoScored x (0=own goal, 100=opponent goal) → SVG x (left→right) */
function toSvgX(wsX: number) {
  return PAD_X + (wsX / 100) * PITCH_W;
}

/** WhoScored y (0=right side, 100=left side — INVERTED) → SVG y (top→bottom) */
function toSvgY(wsY: number) {
  return PAD_Y + ((100 - wsY) / 100) * PITCH_H;
}

/* ─── Zone labels for info bar ─── */
function classifyZone(x: number, y: number): string {
  const flippedY = 100 - y;
  const isLeft = flippedY < 33;
  const isRight = flippedY > 67;

  if (x >= 83) {
    if (y >= 30 && y <= 70) return "Box";
    return isLeft ? "Left wing" : "Right wing";
  }
  if (x >= 66) {
    if (isLeft) return "Left half-space";
    if (isRight) return "Right half-space";
    return "AMC";
  }
  if (x >= 50) {
    if (isLeft) return "Left midfield";
    if (isRight) return "Right midfield";
    return "Central midfield";
  }
  if (x >= 33) {
    if (isLeft) return "Left deep";
    if (isRight) return "Right deep";
    return "Defensive midfield";
  }
  if (x >= 17) {
    if (isLeft) return "Left CB zone";
    if (isRight) return "Right CB zone";
    return "Centre-back";
  }
  return "Goalkeeper zone";
}

/* ─── Arrow style per pass type and active filter ─── */
function getArrowStyle(
  type: "regular" | "progressive" | "key",
  filter: PassFilter,
) {
  if (filter === "all") {
    switch (type) {
      case "regular":
        return { opacity: 0.1, strokeWidth: 0.7, marker: "arrReg" };
      case "progressive":
        return { opacity: 0.3, strokeWidth: 1.0, marker: "arrProg" };
      case "key":
        return { opacity: 0.7, strokeWidth: 1.6, marker: "arrKey" };
    }
  }
  // Isolated filter — show at higher brightness
  switch (type) {
    case "progressive":
      return { opacity: 0.55, strokeWidth: 1.2, marker: "arrProg" };
    case "key":
      return { opacity: 0.8, strokeWidth: 1.8, marker: "arrKey" };
    default:
      return { opacity: 0.35, strokeWidth: 0.9, marker: "arrReg" };
  }
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */
interface PassMapProps {
  passes: PassEvent[];
  playerName: string;
  teamColour: string | null;
}

export function PassMap({ passes, playerName, teamColour }: PassMapProps) {
  const [activeFilter, setActiveFilter] = useState<PassFilter>("all");
  const [selectedPass, setSelectedPass] = useState<PassEvent | null>(null);

  const colour = teamColour || "#ffffff";

  /* ─── Partition corners from open play (memoised) ─── */
  const { corners, openPlay } = useMemo(() => {
    const c: PassEvent[] = [];
    const op: PassEvent[] = [];
    for (const p of passes) {
      if (isCorner(p)) c.push(p);
      else op.push(p);
    }
    return { corners: c, openPlay: op };
  }, [passes]);

  /* ─── Corner tab visibility — only for real corner-takers ─── */
  const showCornerTab = corners.length >= CORNER_TAB_THRESHOLD;
  const FILTERS = showCornerTab
    ? [...BASE_FILTERS, { key: "corner" as PassFilter, label: "Corners" }]
    : BASE_FILTERS;

  /* ─── Stats reflect the active view ─── */
  const isCornerView = activeFilter === "corner";
  const statsSource = isCornerView ? corners : openPlay;

  const totalPasses = statsSource.length;
  const successfulPasses = statsSource.filter((p) => p.outcome === "Successful").length;
  const accuracy = totalPasses > 0 ? Math.round((successfulPasses / totalPasses) * 100) : 0;
  const progressiveCount = openPlay.filter((p) => p.is_progressive).length;
  const keyPassCount = statsSource.filter((p) => p.is_key_pass).length;

  // Corners-only: "to box" = successful corners landing in the 18-yard box
  const toBoxCount = isCornerView
    ? corners.filter(
        (p) =>
          p.outcome === "Successful" &&
          p.end_x >= 83 &&
          p.end_y >= 30 &&
          p.end_y <= 70,
      ).length
    : 0;

  /* ─── Visible passes per filter ─── */
  const successful = statsSource.filter((p) => p.outcome === "Successful");

  let keyPasses: PassEvent[] = [];
  let progressivePasses: PassEvent[] = [];
  let regularPasses: PassEvent[] = [];

  if (activeFilter === "all") {
    keyPasses = successful.filter((p) => p.is_key_pass);
    progressivePasses = successful.filter((p) => p.is_progressive && !p.is_key_pass);
    regularPasses = successful.filter((p) => !p.is_key_pass && !p.is_progressive);
  } else if (activeFilter === "progressive") {
    progressivePasses = successful.filter((p) => p.is_progressive);
  } else if (activeFilter === "key") {
    keyPasses = successful.filter((p) => p.is_key_pass);
  } else {
    // corner view — key corners highlighted on top of regular corners
    keyPasses = successful.filter((p) => p.is_key_pass);
    regularPasses = successful.filter((p) => !p.is_key_pass);
  }

  /* ─── Tap/click handler — find nearest pass ─── */
  function handleInteraction(
    e: React.MouseEvent<SVGSVGElement> | React.TouchEvent<SVGSVGElement>,
  ) {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();

    let clientX: number, clientY: number;
    if ("touches" in e) {
      if (e.touches.length === 0) return;
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    // Map screen → viewBox (680×440)
    const svgX = ((clientX - rect.left) / rect.width) * 680;
    const svgY = ((clientY - rect.top) / rect.height) * 440;

    // Convert SVG → WS coords
    const wsX = ((svgX - PAD_X) / PITCH_W) * 100;
    const wsY = 100 - ((svgY - PAD_Y) / PITCH_H) * 100;

    const pool = [...keyPasses, ...progressivePasses, ...regularPasses];

    let best: PassEvent | null = null;
    let bestDist = Infinity;
    for (const p of pool) {
      const dx = wsX - p.x;
      const dy = wsY - p.y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }

    if (best && bestDist < 225) {
      setSelectedPass(best);
    } else {
      setSelectedPass(null);
    }
  }

  if (passes.length === 0) return null;

  return (
    <div>
      <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
        Pass Map
      </h2>
      <div
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4"
        style={{ background: "#0a0a0a" }}
      >
        {/* ── Header ── */}
        <div className="flex justify-between items-start mb-3">
          <div>
            <p className="text-[#e8e8e8] text-[15px] font-medium">
              {playerName}
            </p>
            <p className="text-white/20 text-xs mt-0.5">
              2025/26 · Premier League
              {!isCornerView && showCornerTab && (
                <span className="text-white/15"> · excl. corners</span>
              )}
            </p>
          </div>
          <div className="flex gap-4">
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                {totalPasses}
              </p>
              <p className="text-white/25 text-[11px]">
                {isCornerView ? "corners" : "passes"}
              </p>
            </div>
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                {accuracy}%
              </p>
              <p className="text-white/25 text-[11px]">accuracy</p>
            </div>
            {isCornerView ? (
              <div className="text-center">
                <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                  {toBoxCount}
                </p>
                <p className="text-white/25 text-[11px]">to box</p>
              </div>
            ) : (
              <div className="text-center">
                <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                  {progressiveCount}
                </p>
                <p className="text-white/25 text-[11px]">prog.</p>
              </div>
            )}
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                {keyPassCount}
              </p>
              <p className="text-white/25 text-[11px]">key</p>
            </div>
          </div>
        </div>

        {/* ── Pitch container — glassmorphism ── */}
        <div
          className="relative w-full overflow-hidden rounded-lg"
          style={{
            aspectRatio: "105 / 68",
            background: "rgba(255,255,255,0.018)",
            border: "1px solid rgba(255,255,255,0.045)",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,0.03), 0 0 30px rgba(0,0,0,0.3)",
          }}
        >
          {/* Glass sheen — top-left highlight */}
          <div
            className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
            style={{
              background:
                "linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)",
              borderRadius: "8px 0 0 0",
            }}
          />

          {/* SVG — pitch lines + pass arrows */}
          <svg
            viewBox="0 0 680 440"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
            onClick={handleInteraction}
            onTouchStart={handleInteraction}
          >
            <defs>
              {/* Team-colour glass tint */}
              <linearGradient
                id="passGlassTint"
                x1="0.6"
                y1="0"
                x2="0.2"
                y2="1"
              >
                <stop offset="0%" stopColor={colour} stopOpacity="0.035" />
                <stop offset="100%" stopColor={colour} stopOpacity="0.008" />
              </linearGradient>

              {/* Arrow markers — team colour at different intensities */}
              <marker
                id="arrReg"
                viewBox="0 0 8 6"
                refX="7"
                refY="3"
                markerWidth="3.5"
                markerHeight="2.5"
                orient="auto"
              >
                <path d="M0,0.5 L7,3 L0,5.5Z" fill={colour} opacity="0.3" />
              </marker>
              <marker
                id="arrProg"
                viewBox="0 0 8 6"
                refX="7"
                refY="3"
                markerWidth="4"
                markerHeight="3"
                orient="auto"
              >
                <path d="M0,0.5 L7,3 L0,5.5Z" fill={colour} opacity="0.5" />
              </marker>
              <marker
                id="arrKey"
                viewBox="0 0 8 6"
                refX="7"
                refY="3"
                markerWidth="5.5"
                markerHeight="4"
                orient="auto"
              >
                <path
                  d="M0,0.3 L7.5,3 L0,5.7Z"
                  fill={colour}
                  opacity="0.85"
                />
              </marker>

              {/* Glow filter for key passes */}
              <filter
                id="kpGlow"
                x="-20%"
                y="-20%"
                width="140%"
                height="140%"
              >
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Glass tint overlay */}
            <rect
              x="0"
              y="0"
              width="680"
              height="440"
              fill="url(#passGlassTint)"
            />

            {/* ═══ PITCH MARKINGS — ultra-subtle white ═══ */}
            {/* Outline */}
            <rect
              x="20"
              y="15"
              width="640"
              height="410"
              rx="2"
              fill="none"
              stroke="rgba(255,255,255,0.045)"
              strokeWidth="1.2"
            />
            {/* Centre line */}
            <line
              x1="340"
              y1="15"
              x2="340"
              y2="425"
              stroke="rgba(255,255,255,0.035)"
              strokeWidth="1"
            />
            {/* Centre circle */}
            <circle
              cx="340"
              cy="220"
              r="56"
              fill="none"
              stroke="rgba(255,255,255,0.03)"
              strokeWidth="0.8"
            />
            <circle cx="340" cy="220" r="2" fill="rgba(255,255,255,0.05)" />

            {/* Left penalty area (defending) */}
            <rect
              x="20"
              y="130"
              width="88"
              height="180"
              fill="none"
              stroke="rgba(255,255,255,0.035)"
              strokeWidth="0.8"
            />
            {/* Left six-yard box */}
            <rect
              x="20"
              y="173"
              width="40"
              height="94"
              fill="none"
              stroke="rgba(255,255,255,0.03)"
              strokeWidth="0.8"
            />
            {/* Left penalty spot + arc */}
            <circle cx="108" cy="220" r="2" fill="rgba(255,255,255,0.04)" />
            <path
              d="M108 173 Q158 220 108 267"
              fill="none"
              stroke="rgba(255,255,255,0.025)"
              strokeWidth="0.8"
            />
            {/* Left goal */}
            <rect
              x="4"
              y="193"
              width="16"
              height="54"
              rx="1"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1.4"
            />
            <line
              x1="4"
              y1="193"
              x2="4"
              y2="247"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="20"
              y1="193"
              x2="20"
              y2="247"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />

            {/* Right penalty area (attacking) */}
            <rect
              x="572"
              y="130"
              width="88"
              height="180"
              fill="none"
              stroke="rgba(255,255,255,0.035)"
              strokeWidth="0.8"
            />
            {/* Right six-yard box */}
            <rect
              x="620"
              y="173"
              width="40"
              height="94"
              fill="none"
              stroke="rgba(255,255,255,0.03)"
              strokeWidth="0.8"
            />
            {/* Right penalty spot + arc */}
            <circle cx="572" cy="220" r="2" fill="rgba(255,255,255,0.04)" />
            <path
              d="M572 173 Q522 220 572 267"
              fill="none"
              stroke="rgba(255,255,255,0.025)"
              strokeWidth="0.8"
            />
            {/* Right goal */}
            <rect
              x="660"
              y="193"
              width="16"
              height="54"
              rx="1"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1.4"
            />
            <line
              x1="660"
              y1="193"
              x2="660"
              y2="247"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="676"
              y1="193"
              x2="676"
              y2="247"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />

            {/* ═══ PASS ARROWS — layered bottom-to-top ═══ */}

            {/* Layer 1: Regular passes (faintest) */}
            <g>
              {regularPasses.map((p, i) => {
                const s = getArrowStyle("regular", activeFilter);
                return (
                  <line
                    key={`r-${i}`}
                    x1={toSvgX(p.x)}
                    y1={toSvgY(p.y)}
                    x2={toSvgX(p.end_x)}
                    y2={toSvgY(p.end_y)}
                    stroke={colour}
                    strokeWidth={s.strokeWidth}
                    opacity={s.opacity}
                    markerEnd={`url(#${s.marker})`}
                  />
                );
              })}
            </g>

            {/* Layer 2: Progressive passes (medium) */}
            <g>
              {progressivePasses.map((p, i) => {
                const s = getArrowStyle("progressive", activeFilter);
                return (
                  <line
                    key={`p-${i}`}
                    x1={toSvgX(p.x)}
                    y1={toSvgY(p.y)}
                    x2={toSvgX(p.end_x)}
                    y2={toSvgY(p.end_y)}
                    stroke={colour}
                    strokeWidth={s.strokeWidth}
                    opacity={s.opacity}
                    markerEnd={`url(#${s.marker})`}
                  />
                );
              })}
            </g>

            {/* Layer 3: Key passes (brightest + glow) */}
            <g filter="url(#kpGlow)">
              {keyPasses.map((p, i) => {
                const s = getArrowStyle("key", activeFilter);
                return (
                  <line
                    key={`k-${i}`}
                    x1={toSvgX(p.x)}
                    y1={toSvgY(p.y)}
                    x2={toSvgX(p.end_x)}
                    y2={toSvgY(p.end_y)}
                    stroke={colour}
                    strokeWidth={s.strokeWidth}
                    opacity={s.opacity}
                    markerEnd={`url(#${s.marker})`}
                  />
                );
              })}
            </g>

            {/* Origin dots — only for progressive + key passes (not regular, too many) */}
            <g>
              {[...progressivePasses, ...keyPasses].map((p, i) => (
                <circle
                  key={`d-${i}`}
                  cx={toSvgX(p.x)}
                  cy={toSvgY(p.y)}
                  r={p.is_key_pass ? 2.5 : 2}
                  fill={colour}
                  opacity="0.35"
                />
              ))}
            </g>
          </svg>
        </div>

        {/* ── Filter pills ── */}
        <div className="flex gap-1.5 mt-3 overflow-x-auto hide-scrollbar pb-0.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => {
                setActiveFilter(f.key);
                setSelectedPass(null);
              }}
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

        {/* ── Info bar (on tap) ── */}
        {selectedPass && (
          <div className="mt-3 bg-white/[0.03] border border-white/[0.06] rounded-[10px] px-3.5 py-2.5">
            <p className="text-white/80 text-[13px] font-medium mb-1.5">
              {isCorner(selectedPass) ? "Corner" : "Pass"} · {selectedPass.minute}&apos;
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">From</span>
                <span className="text-white/60 text-xs font-medium">
                  {classifyZone(selectedPass.x, selectedPass.y)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">To</span>
                <span className="text-white/60 text-xs font-medium">
                  {classifyZone(selectedPass.end_x, selectedPass.end_y)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Outcome</span>
                <span className="text-white/60 text-xs font-medium">
                  {selectedPass.outcome}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Minute</span>
                <span className="text-white/60 text-xs font-medium">
                  {selectedPass.minute}&apos;
                </span>
              </div>
              {selectedPass.is_key_pass && (
                <div className="flex justify-between col-span-2">
                  <span className="text-white/25 text-xs">Key pass</span>
                  <span
                    style={{ color: colour }}
                    className="text-xs font-medium"
                  >
                    Yes
                  </span>
                </div>
              )}
              {selectedPass.is_progressive && (
                <div className="flex justify-between col-span-2">
                  <span className="text-white/25 text-xs">Progressive</span>
                  <span
                    style={{ color: colour }}
                    className="text-xs font-medium"
                  >
                    Yes
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Direction indicator ── */}
        <div className="flex items-center justify-end mt-3 gap-1.5 text-white/15 text-[11px]">
          <span>Attack</span>
          <div className="flex items-center gap-0.5">
            <div className="w-8 h-[1.5px] bg-white/15" />
            <div
              className="w-0 h-0"
              style={{
                borderTop: "4px solid transparent",
                borderBottom: "4px solid transparent",
                borderLeft: "6px solid rgba(255,255,255,0.15)",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
