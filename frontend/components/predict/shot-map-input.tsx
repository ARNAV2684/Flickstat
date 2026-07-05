"use client";

import { useRef, useState } from "react";
import type { ShotDotPrediction, ShotMapPayload } from "@/types/prediction";

interface TeamInfo {
  name: string;
  color: string;
}

interface Props {
  value: ShotMapPayload;
  onChange: (v: ShotMapPayload) => void;
  home: TeamInfo;
  away: TeamInfo;
}

/* Layout — mirrors components/match/shot-map.tsx (attack → right, goal on right). */
const W = 340;
const H = 240;
const PAD = 12;
const PITCH_X = W - PAD * 2;
const PITCH_Y = H - PAD * 2;
const DOT_R = 5;
const HIT_R = 16; // viewBox units: tap within this of a dot edits it
const MAX_DOTS = 10;

/** canonical MatchShot space → pixels (x 0.5–1 attacking half, y 0–1). */
function toPixel(d: ShotDotPrediction) {
  return {
    px: PAD + ((d.x - 0.5) / 0.5) * PITCH_X,
    py: PAD + d.y * PITCH_Y,
  };
}

/** pixels → canonical, clamped to the attacking half. */
function toCanonical(px: number, py: number): ShotDotPrediction {
  const x = 0.5 + ((px - PAD) / PITCH_X) * 0.5;
  const y = (py - PAD) / PITCH_Y;
  return {
    x: Math.max(0.5, Math.min(1, x)),
    y: Math.max(0, Math.min(1, y)),
  };
}

export function ShotMapInput({ value, onChange, home, away }: Props) {
  const [side, setSide] = useState<"home" | "away">("home");
  const svgRef = useRef<SVGSVGElement>(null);

  const dots = value[side];
  const color = side === "home" ? home.color : away.color;

  function handleTap(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const vx = ((clientX - rect.left) / rect.width) * W;
    const vy = ((clientY - rect.top) / rect.height) * H;

    // Tap on an existing dot → cycle shot → goal → remove.
    let nearest = -1;
    let best = HIT_R;
    dots.forEach((d, i) => {
      const { px, py } = toPixel(d);
      const dist = Math.hypot(px - vx, py - vy);
      if (dist < best) {
        best = dist;
        nearest = i;
      }
    });

    let next: ShotDotPrediction[];
    if (nearest >= 0) {
      const d = dots[nearest];
      if (!d.isGoal) {
        next = dots.map((x, i) => (i === nearest ? { ...x, isGoal: true } : x));
      } else {
        next = dots.filter((_, i) => i !== nearest);
      }
    } else {
      if (dots.length >= MAX_DOTS) return;
      next = [...dots, toCanonical(vx, vy)];
    }
    onChange({ ...value, [side]: next });
  }

  return (
    <div>
      {/* Team toggle */}
      <div className="mb-3 flex gap-2">
        {(["home", "away"] as const).map((s) => {
          const t = s === "home" ? home : away;
          const active = side === s;
          return (
            <button
              key={s}
              onClick={() => setSide(s)}
              className={`flex-1 rounded-lg border px-3 py-2 text-[12px] font-semibold transition ${
                active ? "border-text-primary/25 bg-text-primary/[0.06]" : "border-text-primary/[0.06] text-text-primary/45"
              }`}
              style={active ? { color: t.color } : undefined}
            >
              {t.name} · {value[s].length}
            </button>
          );
        })}
      </div>

      <p className="mb-2 text-[11px] text-text-primary/40">
        Tap to place a shot · tap a shot to make it a goal · tap a goal to remove.
      </p>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto touch-none select-none rounded-[10px] border border-text-primary/[0.04] bg-text-primary/[0.015]"
        onClick={(e) => handleTap(e.clientX, e.clientY)}
        onTouchEnd={(e) => {
          if (e.changedTouches.length) {
            e.preventDefault();
            handleTap(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
          }
        }}
      >
        {/* Pitch outline */}
        <rect x={PAD} y={PAD} width={PITCH_X} height={PITCH_Y} rx={3} fill="none" stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth={1} />
        {/* Halfway line (left edge) */}
        <line x1={PAD} y1={PAD} x2={PAD} y2={PAD + PITCH_Y} stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth={1} />
        {/* 18-yard box (right) */}
        {(() => {
          const boxW = PITCH_X * 0.36;
          const boxH = PITCH_Y * 0.52;
          const boxX = PAD + PITCH_X - boxW;
          const boxY = PAD + (PITCH_Y - boxH) / 2;
          const sixW = boxW * 0.33;
          const sixH = boxH * 0.46;
          return (
            <>
              <rect x={boxX} y={boxY} width={boxW} height={boxH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth={1} />
              <rect x={PAD + PITCH_X - sixW} y={PAD + (PITCH_Y - sixH) / 2} width={sixW} height={sixH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth={1} />
            </>
          );
        })()}
        {/* Goal line accent (right) */}
        <line x1={PAD + PITCH_X} y1={PAD + PITCH_Y * 0.37} x2={PAD + PITCH_X} y2={PAD + PITCH_Y * 0.63} stroke="rgba(var(--fs-ink-rgb),0.15)" strokeWidth={2.5} />

        {/* Placed dots — hollow ring = shot, filled = goal */}
        {dots.map((d, i) => {
          const { px, py } = toPixel(d);
          return (
            <circle
              key={i}
              cx={px}
              cy={py}
              r={DOT_R}
              fill={d.isGoal ? color : `${color}33`}
              stroke={color}
              strokeWidth={1.6}
            />
          );
        })}
      </svg>

      {/* Legend — explains the hollow-vs-filled convention */}
      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5 text-[10px] font-medium text-text-primary/45">
            <svg width="11" height="11" viewBox="0 0 11 11">
              <circle cx="5.5" cy="5.5" r="3.8" fill="none" stroke="rgba(var(--fs-ink-rgb),0.6)" strokeWidth="1.4" />
            </svg>
            Shot
          </span>
          <span className="flex items-center gap-1.5 text-[10px] font-medium text-text-primary/45">
            <svg width="11" height="11" viewBox="0 0 11 11">
              <circle cx="5.5" cy="5.5" r="3.8" fill="rgba(var(--fs-ink-rgb),0.85)" />
            </svg>
            Goal
          </span>
        </div>
        {dots.length > 0 && (
          <button
            onClick={() => onChange({ ...value, [side]: [] })}
            className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-primary/40 hover:text-text-primary/70"
          >
            Clear {side === "home" ? home.name : away.name}
          </button>
        )}
      </div>
    </div>
  );
}
