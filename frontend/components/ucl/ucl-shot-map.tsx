"use client";

import { useState } from "react";
import type { UclShot, UclTeam } from "@/types/ucl";
import { pickTeamColours } from "@/lib/utils/ucl-colours";

/** Single horizontal pitch — home attacks right, away attacks left.
 *  Dot radius = sqrt(xG); goals filled solid, others outlined.
 *  Dark/glassmorphism card with translucent pitch background. */

interface Props { shots: UclShot[]; homeTeam: UclTeam; awayTeam: UclTeam; }

interface Projected {
  shot: UclShot; cx: number; cy: number; r: number;
  fill: string; stroke: string; isGoal: boolean;
}

const PITCH_W = 1050;
const PITCH_H = 680;

function project(s: UclShot, hc: string, ac: string): Projected | null {
  if (s.pos_x == null || s.pos_y == null) return null;
  const half = PITCH_W / 2;
  const dist = Math.min(s.pos_x, 50) / 50;
  const cx = s.is_home ? PITCH_W - dist * half : dist * half;
  const cy = (s.pos_y / 100) * PITCH_H;
  const xg = s.xg ?? 0.05;
  const r = Math.max(4, Math.min(28, Math.sqrt(xg) * 60));
  const isGoal = s.shot_type === "goal";
  const colour = s.is_home ? hc : ac;
  return { shot: s, cx, cy, r, fill: isGoal ? colour : "transparent", stroke: colour, isGoal };
}

function PitchOutlines() {
  const cx = PITCH_W / 2, cy = PITCH_H / 2;
  return (
    <g stroke="#ffffff" strokeWidth={2} fill="none" opacity={0.45}>
      <rect x={0} y={0} width={PITCH_W} height={PITCH_H} />
      <line x1={cx} y1={0} x2={cx} y2={PITCH_H} />
      <circle cx={cx} cy={cy} r={75} />
      <rect x={0} y={(PITCH_H - 400) / 2} width={165} height={400} />
      <rect x={0} y={(PITCH_H - 200) / 2} width={55} height={200} />
      <rect x={PITCH_W - 165} y={(PITCH_H - 400) / 2} width={165} height={400} />
      <rect x={PITCH_W - 55} y={(PITCH_H - 200) / 2} width={55} height={200} />
      <line x1={0} y1={cy - 30} x2={0} y2={cy + 30} strokeWidth={4} />
      <line x1={PITCH_W} y1={cy - 30} x2={PITCH_W} y2={cy + 30} strokeWidth={4} />
    </g>
  );
}

function fmt(s: string | null): string { return (s ?? "").replace(/-/g, " "); }
function cap(s: string | null): string { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ""; }

export function UclShotMap({ shots, homeTeam, awayTeam }: Props) {
  const { home: hc, away: ac } = pickTeamColours(homeTeam, awayTeam);
  const [hovered, setHovered] = useState<Projected | null>(null);
  const projected = shots.map((s) => project(s, hc, ac)).filter((p): p is Projected => p !== null);

  if (projected.length === 0) {
    return (
      <div className="rounded-xl bg-text-primary/[0.04] backdrop-blur-md ring-1 ring-text-primary/10 p-6 text-center text-sm text-text-primary/50">
        No shots recorded.
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-text-primary/[0.04] backdrop-blur-md ring-1 ring-text-primary/10 overflow-hidden">
      <div className="flex items-center justify-between border-b border-text-primary/10 px-4 py-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-text-primary/60">Shot map</h3>
        <div className="flex items-center gap-3 text-[11px] text-text-primary/55">
          <Legend colour={hc} label={homeTeam.short_name ?? homeTeam.name} />
          <Legend colour={ac} label={awayTeam.short_name ?? awayTeam.name} />
          <span className="text-text-primary/30">·</span>
          <span>filled = goal · size = xG</span>
        </div>
      </div>
      <div className="bg-emerald-900/40 p-3">
        <div className="relative">
          <svg viewBox={`0 0 ${PITCH_W} ${PITCH_H}`} className="w-full h-auto" role="img" aria-label="Shot map">
            <PitchOutlines />
            {projected.map((p) => {
              const isH = hovered?.shot.bsd_shot_id === p.shot.bsd_shot_id;
              return (
                <circle key={p.shot.bsd_shot_id} cx={p.cx} cy={p.cy} r={p.r}
                  fill={p.fill} stroke={p.stroke} strokeWidth={3}
                  opacity={hovered && !isH ? 0.4 : 0.95}
                  onMouseEnter={() => setHovered(p)} onMouseLeave={() => setHovered(null)}
                  className="cursor-pointer transition-opacity" />
              );
            })}
          </svg>
          {hovered && (
            <div className="pointer-events-none absolute left-3 top-3 max-w-sm rounded-lg bg-black/85 px-3 py-2 text-xs text-text-primary shadow-lg ring-1 ring-text-primary/20">
              <div className="font-semibold">{hovered.shot.player_name ?? "—"}</div>
              <div className="mt-0.5 text-text-primary/70">
                {hovered.shot.minute}&apos; · {hovered.isGoal ? "Goal" : cap(hovered.shot.shot_type)}
                {hovered.shot.body_part && ` · ${fmt(hovered.shot.body_part)}`}
                {hovered.shot.situation && ` · ${fmt(hovered.shot.situation)}`}
              </div>
              <div className="mt-0.5 font-mono tabular-nums text-text-primary/55">
                xG {(hovered.shot.xg ?? 0).toFixed(2)}{hovered.shot.xgot != null && ` · xGOT ${hovered.shot.xgot.toFixed(2)}`}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Legend({ colour, label }: { colour: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2.5 rounded-full" style={{ backgroundColor: colour }} aria-hidden />
      <span className="text-text-primary/65">{label}</span>
    </span>
  );
}
