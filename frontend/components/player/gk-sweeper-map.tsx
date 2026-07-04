"use client";

import { useState, useMemo } from "react";
import type { GoalkeeperEvent } from "@/types/player";
import { MatchFilterStrip, extractMatches, filterByMatch, type MatchSelection, type TeamBadge } from "./match-filter-strip";

/* ─── SVG dimensions — defensive third focus ─── */
const VB_W = 360;
const VB_H = 200;
const PAD = 8;
const PITCH_W = VB_W - PAD * 2;
const PITCH_H = VB_H - PAD * 2;

/** WhoScored x (0–100) → SVG x */
function toSvgX(wsX: number): number {
  return PAD + (wsX / 100) * PITCH_W;
}

/** WhoScored y (0=right, 100=left) → SVG y (flipped) */
function toSvgY(wsY: number): number {
  return PAD + ((100 - wsY) / 100) * PITCH_H;
}

/* ─── Zone classification ─── */
function classifySweeperZone(wsX: number): string {
  if (wsX <= 6) return "6-Yard Box";
  if (wsX <= 17) return "Penalty Area";
  if (wsX <= 33) return "Defensive Third";
  return "Beyond Third";
}

interface GkSweeperMapProps {
  sweepers: GoalkeeperEvent[];
  playerName: string;
  teamColour: string | null;
  /** Subtitle (default EPL). WC passes "World Cup 2026". */
  competitionLabel?: string;
  /** Needed for the per-match filter pills — omit (EPL) to skip the filter. */
  teamName?: string | null;
  teams?: TeamBadge[];
  /** WC fixtures are neutral single-legs — hide the (H)/(A) venue tag. */
  neutralVenue?: boolean;
}

export function GkSweeperMap({
  sweepers,
  playerName,
  teamColour,
  competitionLabel = "2025/26 · Premier League",
  teamName = null,
  teams = [],
  neutralVenue = false,
}: GkSweeperMapProps) {
  const [selectedSweeper, setSelectedSweeper] = useState<GoalkeeperEvent | null>(null);
  const [matchSelection, setMatchSelection] = useState<MatchSelection>("all");

  const colour = teamColour || "#ffffff";

  /* ─── Match filter options ─── */
  const matchOptions = useMemo(() => extractMatches(sweepers, teamName, teams), [sweepers, teamName, teams]);

  if (sweepers.length === 0) return null;

  /* ─── Apply match filter ─── */
  const filteredSweepers = filterByMatch(sweepers, matchSelection);

  /* Average position */
  let avgX = 0;
  let avgY = 0;
  for (const s of filteredSweepers) {
    avgX += s.x;
    avgY += s.y;
  }
  avgX /= filteredSweepers.length;
  avgY /= filteredSweepers.length;
  const avgCx = toSvgX(avgX);
  const avgCy = toSvgY(avgY);

  /* Pitch geometry */
  const L = "rgba(255,255,255,0.04)";
  const boxW = PITCH_W * 0.18;
  const boxH = PITCH_H * 0.62;
  const boxY = PAD + (PITCH_H - boxH) / 2;
  const sixW = PITCH_W * 0.06;
  const sixH = PITCH_H * 0.28;
  const sixY = PAD + (PITCH_H - sixH) / 2;
  const goalH = PITCH_H * 0.2;
  const goalY = PAD + (PITCH_H - goalH) / 2;
  const midX = PAD + PITCH_W / 2;
  const midY = PAD + PITCH_H / 2;
  const circleR = PITCH_H * 0.15;
  // GK zone shading
  const gkZoneW = PITCH_W * 0.2;

  /* Tap handler */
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

    const svgX = ((clientX - rect.left) / rect.width) * VB_W;
    const svgY = ((clientY - rect.top) / rect.height) * VB_H;
    const wsX = ((svgX - PAD) / PITCH_W) * 100;
    const wsY = 100 - ((svgY - PAD) / PITCH_H) * 100;

    let best: GoalkeeperEvent | null = null;
    let bestDist = Infinity;
    for (const s of filteredSweepers) {
      const dx = wsX - s.x;
      const dy = wsY - s.y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }

    if (best && bestDist < 64) {
      setSelectedSweeper(best);
    } else {
      setSelectedSweeper(null);
    }
  }

  return (
    <div>
      <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
        Sweeper Actions
      </h2>
      <div
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4"
        style={{ background: "#0a0a0a" }}
      >
        {/* Header */}
        <div className="flex justify-between items-start mb-3">
          <div>
            <p className="text-[#e8e8e8] text-[15px] font-medium">{playerName}</p>
            <p className="text-white/20 text-xs mt-0.5">
              {matchSelection !== "all" && (() => {
                const m = matchOptions.find((mo) => mo.key === matchSelection);
                return m ? `vs ${m.opponent}${neutralVenue ? "" : ` (${m.venue})`} · ${m.dateLabel}` : null;
              })() || competitionLabel}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">{filteredSweepers.length}</p>
            <p className="text-white/25 text-[12px]">sweeper actions</p>
          </div>
        </div>

        {/* Pitch — glassmorphism */}
        <div
          className="relative w-full overflow-hidden rounded-lg"
          style={{
            aspectRatio: `${VB_W} / ${VB_H}`,
            background: "rgba(255,255,255,0.018)",
            border: "1px solid rgba(255,255,255,0.045)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.03), 0 0 30px rgba(0,0,0,0.3)",
          }}
        >
          <div
            className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
            style={{
              background: "linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)",
              borderRadius: "8px 0 0 0",
            }}
          />

          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
            onClick={handleInteraction}
            onTouchStart={handleInteraction}
          >
            <defs>
              <linearGradient id="sweeperTint" x1="0" y1="0" x2="0.3" y2="0">
                <stop offset="0%" stopColor={colour} stopOpacity="0.03" />
                <stop offset="100%" stopColor={colour} stopOpacity="0" />
              </linearGradient>
              <filter id="sweeperGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="2" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#sweeperTint)" />

            {/* Pitch markings */}
            <rect x={PAD} y={PAD} width={PITCH_W} height={PITCH_H} rx="3" fill="none" stroke={L} strokeWidth="0.6" />
            <line x1={midX} y1={PAD} x2={midX} y2={PAD + PITCH_H} stroke={L} strokeWidth="0.5" />
            <circle cx={midX} cy={midY} r={circleR} fill="none" stroke={L} strokeWidth="0.5" />

            {/* Left penalty area */}
            <rect x={PAD} y={boxY} width={boxW} height={boxH} fill="none" stroke={L} strokeWidth="0.5" />
            <rect x={PAD} y={sixY} width={sixW} height={sixH} fill="none" stroke={L} strokeWidth="0.4" />
            <rect x={PAD - 8} y={goalY} width={8} height={goalH} rx="1" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="0.5" />

            {/* Right penalty area */}
            <rect x={PAD + PITCH_W - boxW} y={boxY} width={boxW} height={boxH} fill="none" stroke={L} strokeWidth="0.5" />

            {/* GK zone shading */}
            <rect x={PAD} y={PAD} width={gkZoneW} height={PITCH_H} rx="2" fill="rgba(255,255,255,0.015)" />
            <text
              x={PAD + gkZoneW / 2} y={PAD + PITCH_H - 6}
              textAnchor="middle" fontSize="7"
              fontFamily="monospace" fill="rgba(255,255,255,0.07)" letterSpacing="2"
            >
              GK ZONE
            </text>

            {/* Sweeper dots — team colour */}
            {filteredSweepers.map((s, i) => {
              const cx = toSvgX(s.x);
              const cy = toSvgY(s.y);
              const dist = Math.sqrt((s.x - avgX) ** 2 + (s.y - avgY) ** 2);
              const r = Math.max(4, Math.min(8, 9 - dist * 0.15));
              return (
                <g key={i}>
                  <circle cx={cx} cy={cy} r={r + 3} fill={colour} opacity="0.04" />
                  <circle
                    cx={cx} cy={cy} r={r}
                    fill={colour} fillOpacity="0.18"
                    stroke={colour} strokeWidth="0.8" opacity="0.7"
                  />
                </g>
              );
            })}

            {/* Average position marker */}
            <circle cx={avgCx} cy={avgCy} r="12" fill={colour} opacity="0.06" />
            <circle cx={avgCx} cy={avgCy} r="6" fill="none" stroke={colour} strokeWidth="1.2" opacity="0.5" />
            <circle cx={avgCx} cy={avgCy} r="2" fill={colour} opacity="0.7" />
            <text
              x={avgCx + 10} y={avgCy + 3}
              fontSize="7" fontFamily="monospace"
              fill="rgba(255,255,255,0.15)" letterSpacing="0.5"
            >
              avg pos
            </text>

            {/* Attack direction */}
            <text
              x={PAD + PITCH_W - 6} y={PAD + PITCH_H - 6}
              textAnchor="end" fontSize="7"
              fontFamily="monospace" fill="rgba(255,255,255,0.08)" letterSpacing="1"
            >
              Attack →
            </text>
          </svg>
        </div>

        {/* Info bar (on tap) */}
        {selectedSweeper && (
          <div className="mt-3 bg-white/[0.03] border border-white/[0.06] rounded-[10px] px-3.5 py-2.5">
            <p className="text-white/80 text-[13px] font-medium mb-1.5">
              Sweeper · {selectedSweeper.minute}&apos;
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Zone</span>
                <span className="text-white/60 text-xs font-medium">
                  {classifySweeperZone(selectedSweeper.x)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Outcome</span>
                <span className={`text-xs font-medium ${selectedSweeper.outcome === "Successful" ? "text-emerald-400/70" : "text-red-400/60"}`}>
                  {selectedSweeper.outcome === "Successful" ? "Won" : "Lost"}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Match filter */}
        <MatchFilterStrip
          matches={matchOptions}
          selected={matchSelection}
          neutralVenue={neutralVenue}
          onChange={(next) => { setMatchSelection(next); setSelectedSweeper(null); }}
        />
      </div>
    </div>
  );
}
