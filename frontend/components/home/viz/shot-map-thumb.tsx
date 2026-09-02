import type { Shot } from "@/types/feed";
import { COL, splitLayers } from "@/lib/utils/shot-map";

/**
 * Compact shot map for the Shot King stat card.
 *
 * Visually mirrors components/player/shot-map-full.tsx — only the attacking
 * half is rendered, with the goal on the right edge. Shots from Understat
 * (x ∈ [0.5, 1.0]) are re-mapped to span the full canvas width, so the viz
 * matches what the user sees on a forward's profile instead of wasting the
 * left half on an empty defensive pitch.
 */

const VB_W = 360;
const VB_H = 220;
const PAD_X = 10;
const PAD_Y = 10;
const PITCH_W = VB_W - PAD_X * 2;
const PITCH_H = VB_H - PAD_Y * 2;

/** Understat x (0.5=centre, 1.0=goal line) → SVG x across the full width */
function toSvgX(ux: number): number {
  return PAD_X + ((ux - 0.5) / 0.5) * PITCH_W;
}

/** Understat y (0 = RIGHT touchline) → SVG y.
 *  Flipped so the right flank sits at the bottom of a rightward-attacking
 *  pitch — see lib/utils/shot-map-view.ts. */
function toSvgY(uy: number): number {
  return PAD_Y + (1 - uy) * PITCH_H;
}

interface Props {
  shots: Shot[];
  colour: string;
}

export function ShotMapThumb({ shots, colour }: Props) {
  const { missedBlocked, saved, posts, goalShots } = splitLayers(shots);

  // Penalty-area + six-yard + arc + goal geometry (attacking half only)
  const goalLineX = PAD_X + PITCH_W;
  const paW = (16.5 / 52.5) * PITCH_W;
  const paH = (40.32 / 68) * PITCH_H;
  const paX = goalLineX - paW;
  const paTop = PAD_Y + (PITCH_H - paH) / 2;
  const syW = (5.5 / 52.5) * PITCH_W;
  const syH = (18.32 / 68) * PITCH_H;
  const syX = goalLineX - syW;
  const syTop = PAD_Y + (PITCH_H - syH) / 2;
  const penSpotX = goalLineX - (11 / 52.5) * PITCH_W;
  const penSpotY = PAD_Y + PITCH_H / 2;
  const arcR = (9.15 / 52.5) * PITCH_W;
  const goalH = (7.32 / 68) * PITCH_H;
  const goalTop = PAD_Y + (PITCH_H - goalH) / 2;
  const goalNetW = Math.min(paW * 0.18, 10); // small net flourish beyond goal

  return (
    <div
      className="relative w-full h-full overflow-hidden rounded-lg"
      style={{
        background: "rgba(var(--fs-ink-rgb),0.018)",
        border: "1px solid rgba(var(--fs-ink-rgb),0.045)",
        boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.03), 0 0 20px rgba(0,0,0,0.25)",
      }}
    >
      {/* Glass sheen */}
      <div
        className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
        style={{
          background: "linear-gradient(135deg, rgba(var(--fs-ink-rgb),0.025) 0%, transparent 60%)",
          borderRadius: "8px 0 0 0",
        }}
      />

      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 w-full h-full"
      >
        <defs>
          <linearGradient id="shotThumbTint" x1="0.3" y1="0" x2="0.7" y2="1">
            <stop offset="0%" stopColor={colour} stopOpacity="0.05" />
            <stop offset="100%" stopColor={colour} stopOpacity="0.012" />
          </linearGradient>
          <filter id="shotThumbGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="1.2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#shotThumbTint)" />

        {/* Pitch outline (attacking half only) */}
        <rect
          x={PAD_X}
          y={PAD_Y}
          width={PITCH_W}
          height={PITCH_H}
          rx="2"
          fill="none"
          stroke="rgba(var(--fs-ink-rgb),0.06)"
          strokeWidth="0.8"
        />

        {/* Halfway arc on the left edge */}
        {(() => {
          const hR = PITCH_H * 0.12;
          const cx = PAD_X;
          const cy = PAD_Y + PITCH_H / 2;
          return (
            <path
              d={`M ${cx} ${cy - hR} A ${hR} ${hR} 0 0 1 ${cx} ${cy + hR}`}
              fill="none"
              stroke="rgba(var(--fs-ink-rgb),0.035)"
              strokeWidth="0.5"
            />
          );
        })()}

        {/* Penalty area */}
        <rect
          x={paX}
          y={paTop}
          width={paW}
          height={paH}
          fill="none"
          stroke="rgba(var(--fs-ink-rgb),0.05)"
          strokeWidth="0.6"
        />
        {/* Six-yard box */}
        <rect
          x={syX}
          y={syTop}
          width={syW}
          height={syH}
          fill="none"
          stroke="rgba(var(--fs-ink-rgb),0.04)"
          strokeWidth="0.5"
        />
        {/* Penalty spot */}
        <circle cx={penSpotX} cy={penSpotY} r="1.2" fill="rgba(var(--fs-ink-rgb),0.08)" />
        {/* Penalty arc — draw only the portion outside the PA */}
        <path
          d={`M ${paX} ${penSpotY - 8} A ${arcR} ${arcR} 0 0 0 ${paX} ${penSpotY + 8}`}
          fill="none"
          stroke="rgba(var(--fs-ink-rgb),0.04)"
          strokeWidth="0.5"
        />

        {/* Goal net flourish — beyond the goal line */}
        <rect
          x={goalLineX}
          y={goalTop}
          width={goalNetW}
          height={goalH}
          rx="1"
          fill="rgba(var(--fs-ink-rgb),0.012)"
        />
        {[1, 2, 3].map((i) => (
          <line
            key={`nv-${i}`}
            x1={goalLineX + (i * goalNetW) / 4}
            y1={goalTop}
            x2={goalLineX + (i * goalNetW) / 4}
            y2={goalTop + goalH}
            stroke="rgba(var(--fs-ink-rgb),0.035)"
            strokeWidth="0.25"
          />
        ))}
        {/* Posts + crossbar */}
        <line
          x1={goalLineX}
          y1={goalTop}
          x2={goalLineX}
          y2={goalTop + goalH}
          stroke="rgba(var(--fs-ink-rgb),0.22)"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <line
          x1={goalLineX}
          y1={goalTop}
          x2={goalLineX + goalNetW}
          y2={goalTop}
          stroke="rgba(var(--fs-ink-rgb),0.18)"
          strokeWidth="1"
          strokeLinecap="round"
        />
        <line
          x1={goalLineX}
          y1={goalTop + goalH}
          x2={goalLineX + goalNetW}
          y2={goalTop + goalH}
          stroke="rgba(var(--fs-ink-rgb),0.18)"
          strokeWidth="1"
          strokeLinecap="round"
        />

        {/* Layer 1: Missed + Blocked — dim grey */}
        <g>
          {missedBlocked.map((s, i) => (
            <circle
              key={`m-${i}`}
              cx={toSvgX(s.x)}
              cy={toSvgY(s.y)}
              r="3.8"
              fill="rgba(150,150,160,0.36)"
            />
          ))}
        </g>

        {/* Layer 2: Saved — orange ring */}
        <g>
          {saved.map((s, i) => {
            const cx = toSvgX(s.x);
            const cy = toSvgY(s.y);
            return (
              <g key={`s-${i}`}>
                <circle cx={cx} cy={cy} r="5" fill="none" stroke={COL.SavedShot} strokeWidth="1" opacity="0.5" />
                <circle cx={cx} cy={cy} r="3" fill={COL.SavedShot} opacity="0.7" />
              </g>
            );
          })}
        </g>

        {/* Layer 3: Post — red ring */}
        <g>
          {posts.map((s, i) => {
            const cx = toSvgX(s.x);
            const cy = toSvgY(s.y);
            return (
              <g key={`p-${i}`}>
                <circle cx={cx} cy={cy} r="4.8" fill="none" stroke={COL.ShotOnPost} strokeWidth="1.1" opacity="0.7" />
                <circle cx={cx} cy={cy} r="2.5" fill={COL.ShotOnPost} opacity="0.75" />
              </g>
            );
          })}
        </g>

        {/* Layer 4: Goals — team colour with glow */}
        <g>
          {goalShots.map((s, i) => {
            const cx = toSvgX(s.x);
            const cy = toSvgY(s.y);
            return (
              <g key={`g-${i}`}>
                <circle cx={cx} cy={cy} r="9" fill={colour} opacity="0.07" />
                <circle cx={cx} cy={cy} r="6" fill={colour} opacity="0.12" />
                <circle cx={cx} cy={cy} r="4.3" fill={colour} opacity="0.95" filter="url(#shotThumbGlow)" />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
