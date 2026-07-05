import type { TouchEvent } from "@/types/player";

/**
 * Compact dribble map for the landing-page stat card.
 *
 * Renders TakeOn events on a horizontal mini pitch. Successful take-ons
 * get a filled team-colour dot; unsuccessful get a dim grey dot. Parent
 * is responsible for pre-filtering (touches.filter(t => t.event_type ===
 * "TakeOn")).
 */

const VB_W = 360;
const VB_H = 220;
const PAD_X = 14;
const PAD_Y = 10;
const PITCH_W = VB_W - PAD_X * 2;
const PITCH_H = VB_H - PAD_Y * 2;

/** WhoScored x (0–100) → SVG x */
function toSvgX(wsX: number): number {
  return PAD_X + (wsX / 100) * PITCH_W;
}
/** WhoScored y (0=right, 100=left, INVERTED) → SVG y */
function toSvgY(wsY: number): number {
  return PAD_Y + ((100 - wsY) / 100) * PITCH_H;
}

interface Props {
  takeOns: TouchEvent[];
  colour: string;
}

export function DribbleMapThumb({ takeOns, colour }: Props) {
  const successful = takeOns.filter((t) => t.outcome === "Successful");
  const unsuccessful = takeOns.filter((t) => t.outcome !== "Successful");

  // Geometry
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
          <linearGradient id="dribbleThumbTint" x1="0.6" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor={colour} stopOpacity="0.04" />
            <stop offset="100%" stopColor={colour} stopOpacity="0.008" />
          </linearGradient>
          <filter id="dribbleThumbGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="1.4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#dribbleThumbTint)" />

        {/* Pitch outline */}
        <rect x={PAD_X} y={PAD_Y} width={PITCH_W} height={PITCH_H} rx="2" fill="none" stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth="0.8" />
        {/* Centre line + circle */}
        <line x1={midX} y1={PAD_Y} x2={midX} y2={PAD_Y + PITCH_H} stroke="rgba(var(--fs-ink-rgb),0.045)" strokeWidth="0.6" />
        <circle cx={midX} cy={PAD_Y + PITCH_H / 2} r={circleR} fill="none" stroke="rgba(var(--fs-ink-rgb),0.04)" strokeWidth="0.5" />
        <circle cx={midX} cy={PAD_Y + PITCH_H / 2} r="1.2" fill="rgba(var(--fs-ink-rgb),0.06)" />

        {/* Left box + goal */}
        <rect x={PAD_X} y={boxTop} width={boxW} height={boxH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.045)" strokeWidth="0.5" />
        <rect x={PAD_X} y={sixTop} width={sixW} height={sixH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.035)" strokeWidth="0.5" />
        <line x1={PAD_X} y1={goalTop} x2={PAD_X} y2={goalTop + goalH} stroke="rgba(var(--fs-ink-rgb),0.16)" strokeWidth="1.3" strokeLinecap="round" />

        {/* Right box + goal */}
        <rect x={PAD_X + PITCH_W - boxW} y={boxTop} width={boxW} height={boxH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.045)" strokeWidth="0.5" />
        <rect x={PAD_X + PITCH_W - sixW} y={sixTop} width={sixW} height={sixH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.035)" strokeWidth="0.5" />
        <line
          x1={PAD_X + PITCH_W}
          y1={goalTop}
          x2={PAD_X + PITCH_W}
          y2={goalTop + goalH}
          stroke="rgba(var(--fs-ink-rgb),0.16)"
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* Layer 1: Unsuccessful — dim */}
        <g>
          {unsuccessful.map((t, i) => (
            <circle
              key={`u-${i}`}
              cx={toSvgX(t.x)}
              cy={toSvgY(t.y)}
              r="2"
              fill="none"
              stroke="rgba(180,180,190,0.35)"
              strokeWidth="0.8"
            />
          ))}
        </g>

        {/* Layer 2: Successful — bright team colour with glow */}
        <g>
          {successful.map((t, i) => {
            const cx = toSvgX(t.x);
            const cy = toSvgY(t.y);
            return (
              <g key={`s-${i}`}>
                <circle cx={cx} cy={cy} r="4" fill={colour} opacity="0.06" />
                <circle cx={cx} cy={cy} r="2.8" fill={colour} opacity="0.85" filter="url(#dribbleThumbGlow)" />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
