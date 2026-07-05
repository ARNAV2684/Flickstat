import type { PassEvent } from "@/types/player";

/**
 * Compact pass map for the landing-page stat card, filtered to key passes
 * only. Mirrors the coordinate system and arrow styling of <PassMap> but
 * drops filter chips, info bar, and corner detection.
 *
 * Parent is responsible for pre-filtering (passes.filter(p => p.is_key_pass
 * && p.outcome === "Successful")).
 */

const VB_W = 360;
const VB_H = 220;
const PAD_X = 14;
const PAD_Y = 10;
const PITCH_W = VB_W - PAD_X * 2;
const PITCH_H = VB_H - PAD_Y * 2;

/** WhoScored x (0–100) → SVG x (left→right) */
function toSvgX(wsX: number): number {
  return PAD_X + (wsX / 100) * PITCH_W;
}
/** WhoScored y (0=right, 100=left, INVERTED) → SVG y (top→bottom) */
function toSvgY(wsY: number): number {
  return PAD_Y + ((100 - wsY) / 100) * PITCH_H;
}

interface Props {
  passes: PassEvent[];
  colour: string;
}

export function PassMapThumb({ passes, colour }: Props) {
  // Geometry scaled to viewBox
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
          <linearGradient id="passThumbTint" x1="0.6" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor={colour} stopOpacity="0.04" />
            <stop offset="100%" stopColor={colour} stopOpacity="0.008" />
          </linearGradient>
          <marker
            id="kpArrowThumb"
            viewBox="0 0 8 6"
            refX="7"
            refY="3"
            markerWidth="4"
            markerHeight="3"
            orient="auto"
          >
            <path d="M0,0.3 L7.5,3 L0,5.7Z" fill={colour} opacity="0.95" />
          </marker>
          <filter id="kpGlowThumb" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#passThumbTint)" />

        {/* Pitch outline */}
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
        {/* Centre line */}
        <line
          x1={midX}
          y1={PAD_Y}
          x2={midX}
          y2={PAD_Y + PITCH_H}
          stroke="rgba(var(--fs-ink-rgb),0.045)"
          strokeWidth="0.6"
        />
        {/* Centre circle */}
        <circle
          cx={midX}
          cy={PAD_Y + PITCH_H / 2}
          r={circleR}
          fill="none"
          stroke="rgba(var(--fs-ink-rgb),0.04)"
          strokeWidth="0.5"
        />
        <circle cx={midX} cy={PAD_Y + PITCH_H / 2} r="1.2" fill="rgba(var(--fs-ink-rgb),0.06)" />

        {/* Left box */}
        <rect x={PAD_X} y={boxTop} width={boxW} height={boxH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.045)" strokeWidth="0.5" />
        <rect x={PAD_X} y={sixTop} width={sixW} height={sixH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.035)" strokeWidth="0.5" />
        {/* Left goal */}
        <line x1={PAD_X} y1={goalTop} x2={PAD_X} y2={goalTop + goalH} stroke="rgba(var(--fs-ink-rgb),0.16)" strokeWidth="1.3" strokeLinecap="round" />

        {/* Right box */}
        <rect x={PAD_X + PITCH_W - boxW} y={boxTop} width={boxW} height={boxH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.045)" strokeWidth="0.5" />
        <rect x={PAD_X + PITCH_W - sixW} y={sixTop} width={sixW} height={sixH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.035)" strokeWidth="0.5" />
        {/* Right goal */}
        <line
          x1={PAD_X + PITCH_W}
          y1={goalTop}
          x2={PAD_X + PITCH_W}
          y2={goalTop + goalH}
          stroke="rgba(var(--fs-ink-rgb),0.16)"
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* Key passes — team-colour arrows with glow */}
        <g filter="url(#kpGlowThumb)">
          {passes.map((p, i) => (
            <line
              key={i}
              x1={toSvgX(p.x)}
              y1={toSvgY(p.y)}
              x2={toSvgX(p.end_x)}
              y2={toSvgY(p.end_y)}
              stroke={colour}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.85"
              markerEnd="url(#kpArrowThumb)"
            />
          ))}
        </g>

        {/* Origin dots for readability */}
        <g>
          {passes.map((p, i) => (
            <circle
              key={`o-${i}`}
              cx={toSvgX(p.x)}
              cy={toSvgY(p.y)}
              r="1.4"
              fill={colour}
              opacity="0.6"
            />
          ))}
        </g>
      </svg>
    </div>
  );
}
