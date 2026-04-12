import type { Shot } from "@/types/feed";
import { COL, splitLayers } from "@/lib/utils/shot-map";

/**
 * Compact shot map for the landing-page stat card.
 *
 * Rendered as a full horizontal pitch (360×220) to match the pass,
 * dribble and defensive thumbs — visual consistency across the carousel
 * was more important than giving the attacking half the whole viewBox.
 *
 * Understat shot coords live in the attacking half (x ∈ [0.5, 1.0]) so
 * shots are mapped into the right half of the pitch with the opponent
 * goal on the right-hand edge.
 */

const VB_W = 360;
const VB_H = 220;
const PAD_X = 14;
const PAD_Y = 10;
const PITCH_W = VB_W - PAD_X * 2;
const PITCH_H = VB_H - PAD_Y * 2;

/** Understat x (0.5=centre, 1.0=goal line) → SVG x in the right half */
function toSvgX(ux: number): number {
  const midX = PAD_X + PITCH_W / 2;
  return midX + (ux - 0.5) * PITCH_W;
}
/** Understat y (0=top touchline, 1=bottom touchline) → SVG y */
function toSvgY(uy: number): number {
  return PAD_Y + uy * PITCH_H;
}

interface Props {
  shots: Shot[];
  colour: string;
}

export function ShotMapThumb({ shots, colour }: Props) {
  const { missedBlocked, saved, posts, goalShots } = splitLayers(shots);

  // Pitch geometry
  const midX = PAD_X + PITCH_W / 2;
  const boxW = PITCH_W * (16.5 / 105);
  const boxH = PITCH_H * (40.32 / 68);
  const boxTop = PAD_Y + (PITCH_H - boxH) / 2;
  const sixW = PITCH_W * (5.5 / 105);
  const sixH = PITCH_H * (18.32 / 68);
  const sixTop = PAD_Y + (PITCH_H - sixH) / 2;
  const goalH = PITCH_H * (7.32 / 68);
  const goalTop = PAD_Y + (PITCH_H - goalH) / 2;
  const circleR = PITCH_H * 0.13;
  // Penalty arc on the right (attacking) box
  const penSpotX = PAD_X + PITCH_W - (11 / 105) * PITCH_W;
  const penSpotY = PAD_Y + PITCH_H / 2;
  const arcR = (9.15 / 105) * PITCH_W;
  const paLeftX = PAD_X + PITCH_W - boxW;

  return (
    <div
      className="relative w-full h-full overflow-hidden rounded-lg"
      style={{
        background: "rgba(255,255,255,0.018)",
        border: "1px solid rgba(255,255,255,0.045)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.03), 0 0 20px rgba(0,0,0,0.25)",
      }}
    >
      {/* Glass sheen */}
      <div
        className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
        style={{
          background: "linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)",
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

        {/* Pitch outline */}
        <rect
          x={PAD_X}
          y={PAD_Y}
          width={PITCH_W}
          height={PITCH_H}
          rx="2"
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="0.8"
        />
        {/* Centre line + centre circle */}
        <line
          x1={midX}
          y1={PAD_Y}
          x2={midX}
          y2={PAD_Y + PITCH_H}
          stroke="rgba(255,255,255,0.045)"
          strokeWidth="0.6"
        />
        <circle
          cx={midX}
          cy={PAD_Y + PITCH_H / 2}
          r={circleR}
          fill="none"
          stroke="rgba(255,255,255,0.04)"
          strokeWidth="0.5"
        />
        <circle cx={midX} cy={PAD_Y + PITCH_H / 2} r="1.2" fill="rgba(255,255,255,0.06)" />

        {/* Left box + goal (defensive half, kept muted) */}
        <rect x={PAD_X} y={boxTop} width={boxW} height={boxH} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="0.5" />
        <rect x={PAD_X} y={sixTop} width={sixW} height={sixH} fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="0.5" />
        <line x1={PAD_X} y1={goalTop} x2={PAD_X} y2={goalTop + goalH} stroke="rgba(255,255,255,0.12)" strokeWidth="1.1" strokeLinecap="round" />

        {/* Right box + six-yard + penalty spot + arc + goal (attacking) */}
        <rect x={paLeftX} y={boxTop} width={boxW} height={boxH} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="0.55" />
        <rect x={PAD_X + PITCH_W - sixW} y={sixTop} width={sixW} height={sixH} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.5" />
        <circle cx={penSpotX} cy={penSpotY} r="1.2" fill="rgba(255,255,255,0.08)" />
        <path
          d={`M ${paLeftX} ${penSpotY - 6} A ${arcR} ${arcR} 0 0 0 ${paLeftX} ${penSpotY + 6}`}
          fill="none"
          stroke="rgba(255,255,255,0.04)"
          strokeWidth="0.5"
        />
        <line
          x1={PAD_X + PITCH_W}
          y1={goalTop}
          x2={PAD_X + PITCH_W}
          y2={goalTop + goalH}
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* Layer 1: Missed + Blocked — dim grey */}
        <g>
          {missedBlocked.map((s, i) => (
            <circle
              key={`m-${i}`}
              cx={toSvgX(s.x)}
              cy={toSvgY(s.y)}
              r="2"
              fill="rgba(150,150,160,0.32)"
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
                <circle cx={cx} cy={cy} r="2.8" fill="none" stroke={COL.SavedShot} strokeWidth="0.6" opacity="0.35" />
                <circle cx={cx} cy={cy} r="1.6" fill={COL.SavedShot} opacity="0.55" />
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
                <circle cx={cx} cy={cy} r="2.6" fill="none" stroke={COL.ShotOnPost} strokeWidth="0.7" opacity="0.55" />
                <circle cx={cx} cy={cy} r="1.3" fill={COL.ShotOnPost} opacity="0.6" />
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
                <circle cx={cx} cy={cy} r="5" fill={colour} opacity="0.05" />
                <circle cx={cx} cy={cy} r="3.4" fill={colour} opacity="0.09" />
                <circle cx={cx} cy={cy} r="2.5" fill={colour} opacity="0.92" filter="url(#shotThumbGlow)" />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
