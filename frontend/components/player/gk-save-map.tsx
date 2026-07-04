"use client";

import { useState, useMemo } from "react";
import type { GoalkeeperEvent } from "@/types/player";
import { MatchFilterStrip, extractMatches, filterByMatch, type MatchSelection, type TeamBadge } from "./match-filter-strip";

/* ─── SVG dimensions — goal mouth, attacker's view ─── */
const VB_W = 320;
const VB_H = 140;
const PAD = 20;
const GOAL_W = VB_W - PAD * 2;
const GOAL_H = VB_H - PAD * 2 - 10;
const GOAL_X = PAD;
const GOAL_Y = 10;

/* WhoScored save coords: y ~42–58 across goal width, x ~0–6 near goal line */
/* Attacker's view: high y = keeper's left = attacker's right → flip horizontally */

function toGoalX(wsY: number): number {
  // Clamp to the goal width — a wide save (wsY outside ~42–58) must pin to the
  // frame edge, not render outside the goal box.
  const norm = Math.max(0, Math.min(1, (wsY - 42) / 16)); // 0→1 across goal
  return GOAL_X + (1 - norm) * GOAL_W; // flip for attacker view
}

/* ─── Zone classification ─── */
function classifySaveZone(wsY: number): string {
  const norm = (wsY - 42) / 16;
  if (norm < 0.33) return "Right";
  if (norm > 0.67) return "Left";
  return "Centre";
}


interface GkSaveMapProps {
  saves: GoalkeeperEvent[];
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

export function GkSaveMap({
  saves,
  playerName,
  teamColour,
  competitionLabel = "2025/26 · Premier League",
  teamName = null,
  teams = [],
  neutralVenue = false,
}: GkSaveMapProps) {
  const [selectedSave, setSelectedSave] = useState<GoalkeeperEvent | null>(null);
  const [matchSelection, setMatchSelection] = useState<MatchSelection>("all");

  const colour = teamColour || "#ffffff";

  /* ─── Match filter options ─── */
  const matchOptions = useMemo(() => extractMatches(saves, teamName, teams), [saves, teamName, teams]);

  if (saves.length === 0) return null;

  /* ─── Apply match filter ─── */
  const filteredSaves = filterByMatch(saves, matchSelection);



  /* ─── Tap handler ─── */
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

    let best: GoalkeeperEvent | null = null;
    let bestDist = Infinity;
    for (const s of filteredSaves) {
      const cx = toGoalX(s.y);
      // Use seeded scatter for cy (same as render)
      const idx = filteredSaves.indexOf(s);
      const seed = Math.sin(idx * 73.17) * 0.5 + 0.5;
      const cy = Math.round((GOAL_Y + 8 + seed * (GOAL_H - 16)) * 100) / 100;
      const dx = svgX - cx;
      const dy = svgY - cy;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }

    if (best && bestDist < 400) {
      setSelectedSave(best);
    } else {
      setSelectedSave(null);
    }
  }

  return (
    <div>
      <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
        Save Locations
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
            <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">{filteredSaves.length}</p>
            <p className="text-white/25 text-[12px]">saves</p>
          </div>
        </div>

        {/* Goal mouth — glassmorphism */}
        <div
          className="relative w-full overflow-hidden rounded-lg"
          style={{
            aspectRatio: `${VB_W} / ${VB_H}`,
            background: "rgba(255,255,255,0.015)",
            border: "1px solid rgba(255,255,255,0.045)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.03), 0 0 20px rgba(0,0,0,0.2)",
          }}
        >
          <div
            className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
            style={{
              background: "linear-gradient(135deg, rgba(255,255,255,0.02) 0%, transparent 60%)",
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
              <linearGradient id="saveTint" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colour} stopOpacity="0.015" />
                <stop offset="100%" stopColor={colour} stopOpacity="0.005" />
              </linearGradient>
              <filter id="saveGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="2" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#saveTint)" />

            {/* Goal frame */}
            <rect
              x={GOAL_X} y={GOAL_Y} width={GOAL_W} height={GOAL_H} rx="2"
              fill="rgba(255,255,255,0.012)" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5"
            />
            {/* Crossbar */}
            <line
              x1={GOAL_X} y1={GOAL_Y} x2={GOAL_X + GOAL_W} y2={GOAL_Y}
              stroke="rgba(255,255,255,0.15)" strokeWidth="2.5" strokeLinecap="round"
            />
            {/* Posts */}
            <line
              x1={GOAL_X} y1={GOAL_Y} x2={GOAL_X} y2={GOAL_Y + GOAL_H}
              stroke="rgba(255,255,255,0.12)" strokeWidth="2" strokeLinecap="round"
            />
            <line
              x1={GOAL_X + GOAL_W} y1={GOAL_Y} x2={GOAL_X + GOAL_W} y2={GOAL_Y + GOAL_H}
              stroke="rgba(255,255,255,0.12)" strokeWidth="2" strokeLinecap="round"
            />

            {/* Net mesh */}
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <line
                key={`nv-${i}`}
                x1={GOAL_X + (i * GOAL_W) / 8} y1={GOAL_Y}
                x2={GOAL_X + (i * GOAL_W) / 8} y2={GOAL_Y + GOAL_H}
                stroke="rgba(255,255,255,0.02)" strokeWidth="0.4"
              />
            ))}
            {[1, 2, 3, 4].map((i) => (
              <line
                key={`nh-${i}`}
                x1={GOAL_X} y1={GOAL_Y + (i * GOAL_H) / 5}
                x2={GOAL_X + GOAL_W} y2={GOAL_Y + (i * GOAL_H) / 5}
                stroke="rgba(255,255,255,0.02)" strokeWidth="0.4"
              />
            ))}

            {/* Zone dividers — thirds */}
            <line
              x1={GOAL_X + GOAL_W / 3} y1={GOAL_Y}
              x2={GOAL_X + GOAL_W / 3} y2={GOAL_Y + GOAL_H}
              stroke="rgba(255,255,255,0.04)" strokeWidth="0.5" strokeDasharray="3 3"
            />
            <line
              x1={GOAL_X + (2 * GOAL_W) / 3} y1={GOAL_Y}
              x2={GOAL_X + (2 * GOAL_W) / 3} y2={GOAL_Y + GOAL_H}
              stroke="rgba(255,255,255,0.04)" strokeWidth="0.5" strokeDasharray="3 3"
            />

            {/* Save dots — team colour */}
            {filteredSaves.map((s, i) => {
              const cx = toGoalX(s.y);
              const seed = Math.sin(i * 73.17) * 0.5 + 0.5;
              const cy = Math.round((GOAL_Y + 8 + seed * (GOAL_H - 16)) * 100) / 100;
              return (
                <g key={i}>
                  <circle cx={cx} cy={cy} r="6" fill={colour} opacity="0.08" />
                  <circle
                    cx={cx} cy={cy} r="3.5"
                    fill={colour} opacity="0.7"
                    filter="url(#saveGlow)"
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Zone labels */}
        <div className="flex justify-between px-5 mt-1">
          <span className="text-[7px] font-mono text-white/10 uppercase tracking-widest">Left</span>
          <span className="text-[7px] font-mono text-white/10 uppercase tracking-widest">Centre</span>
          <span className="text-[7px] font-mono text-white/10 uppercase tracking-widest">Right</span>
        </div>
        <p className="text-center text-[7.5px] font-mono text-white/12 uppercase tracking-widest mt-1">
          Goal Mouth — Attacker&apos;s View
        </p>

        {/* Info bar (on tap) */}
        {selectedSave && (
          <div className="mt-3 bg-white/[0.03] border border-white/[0.06] rounded-[10px] px-3.5 py-2.5">
            <p className="text-white/80 text-[13px] font-medium mb-1.5">
              Save · {selectedSave.minute}&apos;
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Zone</span>
                <span className="text-white/60 text-xs font-medium">
                  {classifySaveZone(selectedSave.y)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Outcome</span>
                <span className="text-emerald-400/70 text-xs font-medium">Saved</span>
              </div>
            </div>
          </div>
        )}

        {/* Match filter */}
        <MatchFilterStrip
          matches={matchOptions}
          selected={matchSelection}
          neutralVenue={neutralVenue}
          onChange={(next) => { setMatchSelection(next); setSelectedSave(null); }}
        />

      </div>
    </div>
  );
}
