"use client";

import { useState } from "react";
import type { UclShot, UclTeam } from "@/types/ucl";

/**
 * UCL shot map. Renders both teams on a single pitch — home shots
 * attacking right (positive x), away shots attacking left (positive
 * x mirrored). Dots scaled by xG, coloured by team primary, and
 * filled solid for goals vs. outlined for non-goals. Click for a
 * tooltip with shot details.
 *
 * Pitch coordinate system from BSD: pos.x runs 0–~30 along the
 * shot's distance from goal-line in their convention; pos.y runs
 * 0–100 across the pitch width. We re-project to a half-pitch SVG
 * with home shots on the right half and away shots on the left.
 */

interface Props {
  shots: UclShot[];
  homeTeam: UclTeam;
  awayTeam: UclTeam;
}

interface ProjectedShot {
  shot: UclShot;
  cx: number;     // SVG x (0..PITCH_W)
  cy: number;     // SVG y (0..PITCH_H)
  r: number;      // dot radius
  fill: string;
  stroke: string;
  isGoal: boolean;
}

const PITCH_W = 1050;
const PITCH_H = 680;

/** Map BSD shot coords to SVG coords on a horizontal full pitch. */
function project(shot: UclShot, homeColour: string, awayColour: string): ProjectedShot | null {
  if (shot.pos_x == null || shot.pos_y == null) return null;
  // BSD's pos.x = distance from goal line (low = close), pos.y = across.
  // We display home attacking the right goal: cx = (PITCH_W/2) + (1 - pos_x/100) * (PITCH_W/2)
  // Distance scaling: pos_x typically 0..40-ish for shots inside attacking
  // third. Treat the full half (50 SVG units) as 0..50 of pos_x for safety.
  const half = PITCH_W / 2;
  const distScaled = Math.min(shot.pos_x, 50) / 50; // 0 = goal-line, 1 = halfway
  const cx = shot.is_home
    ? PITCH_W - distScaled * half          // home attacks right; small pos_x → near right goal
    : distScaled * half;                   // away attacks left;  small pos_x → near left goal

  const cy = (shot.pos_y / 100) * PITCH_H;

  // Radius = sqrt(xG) × constant, clamp to [4, 28].
  const xg = shot.xg ?? 0.05;
  const r = Math.max(4, Math.min(28, Math.sqrt(xg) * 60));

  const isGoal = shot.shot_type === "goal";
  const colour = shot.is_home ? homeColour : awayColour;

  return {
    shot,
    cx,
    cy,
    r,
    fill: isGoal ? colour : "transparent",
    stroke: colour,
    isGoal,
  };
}

function PitchOutlines() {
  const cx = PITCH_W / 2;
  const cy = PITCH_H / 2;
  const boxW = 165;
  const boxH = 400;
  const sixYW = 55;
  const sixYH = 200;
  return (
    <g stroke="#ffffff" strokeWidth={2} fill="none" opacity={0.55}>
      <rect x={0} y={0} width={PITCH_W} height={PITCH_H} />
      <line x1={cx} y1={0} x2={cx} y2={PITCH_H} />
      <circle cx={cx} cy={cy} r={75} />
      {/* Left penalty box */}
      <rect x={0}        y={(PITCH_H - boxH) / 2}  width={boxW}  height={boxH} />
      <rect x={0}        y={(PITCH_H - sixYH) / 2} width={sixYW} height={sixYH} />
      {/* Right penalty box */}
      <rect x={PITCH_W - boxW}  y={(PITCH_H - boxH) / 2}  width={boxW}  height={boxH} />
      <rect x={PITCH_W - sixYW} y={(PITCH_H - sixYH) / 2} width={sixYW} height={sixYH} />
      {/* Goals */}
      <line x1={0}       y1={cy - 30} x2={0}       y2={cy + 30} strokeWidth={4} />
      <line x1={PITCH_W} y1={cy - 30} x2={PITCH_W} y2={cy + 30} strokeWidth={4} />
    </g>
  );
}

export function UclShotMap({ shots, homeTeam, awayTeam }: Props) {
  const homeColour = homeTeam.colour_primary ?? "#1e3a8a";
  const awayColour = awayTeam.colour_primary ?? "#7f1d1d";
  const [hovered, setHovered] = useState<ProjectedShot | null>(null);

  const projected = shots
    .map((s) => project(s, homeColour, awayColour))
    .filter((p): p is ProjectedShot => p !== null);

  if (projected.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-6 text-center text-sm text-neutral-500">
        No shots recorded.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-2.5">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-700">Shot map</h3>
        <div className="flex items-center gap-3 text-xs">
          <LegendDot colour={homeColour} label={homeTeam.short_name ?? homeTeam.name} />
          <LegendDot colour={awayColour} label={awayTeam.short_name ?? awayTeam.name} />
          <span className="text-neutral-400">·</span>
          <span className="text-neutral-500">filled = goal · size = xG</span>
        </div>
      </div>

      <div className="bg-emerald-700/95 p-3">
        <div className="relative">
          <svg
            viewBox={`0 0 ${PITCH_W} ${PITCH_H}`}
            className="w-full h-auto"
            role="img"
            aria-label="Shot map"
          >
            <PitchOutlines />
            {projected.map((p) => {
              const isHover = hovered?.shot.bsd_shot_id === p.shot.bsd_shot_id;
              return (
                <circle
                  key={p.shot.bsd_shot_id}
                  cx={p.cx}
                  cy={p.cy}
                  r={p.r}
                  fill={p.fill}
                  stroke={p.stroke}
                  strokeWidth={3}
                  opacity={hovered && !isHover ? 0.4 : 0.95}
                  onMouseEnter={() => setHovered(p)}
                  onMouseLeave={() => setHovered(null)}
                  className="cursor-pointer transition-opacity"
                />
              );
            })}
          </svg>

          {hovered && (
            <div className="pointer-events-none absolute left-3 top-3 max-w-sm rounded-lg bg-black/85 px-3 py-2 text-xs text-white shadow-lg">
              <div className="font-semibold">{hovered.shot.player_name ?? "—"}</div>
              <div className="mt-0.5 text-white/70">
                {hovered.shot.minute}&apos; · {hovered.isGoal ? "Goal" : capitalise(hovered.shot.shot_type)}
                {hovered.shot.body_part && ` · ${formatBodyPart(hovered.shot.body_part)}`}
                {hovered.shot.situation && ` · ${formatSituation(hovered.shot.situation)}`}
              </div>
              <div className="mt-0.5 font-mono tabular-nums text-white/60">
                xG {(hovered.shot.xg ?? 0).toFixed(2)}
                {hovered.shot.xgot != null && ` · xGOT ${hovered.shot.xgot.toFixed(2)}`}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LegendDot({ colour, label }: { colour: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2.5 rounded-full" style={{ backgroundColor: colour }} aria-hidden />
      <span className="text-neutral-600">{label}</span>
    </span>
  );
}

function capitalise(s: string | null): string {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function formatBodyPart(b: string): string {
  return b.replace(/-/g, " ");
}
function formatSituation(s: string): string {
  return s.replace(/-/g, " ");
}
