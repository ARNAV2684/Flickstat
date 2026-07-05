import type { TouchEvent } from "@/types/player";

/**
 * Compact goal-mouth viz for the Save King stat card.
 *
 * This is a thumb-sized extract of components/player/gk-save-map.tsx — same
 * coordinate logic, same goal frame / net / zone style, just without the
 * header, info-bar, or tap handler.
 *
 * Accepts `TouchEvent[]` (returned by get_player_touch_events). Parent pre-
 * filters to `event_type === "Save"`.
 *
 * WhoScored save coordinates: y ~42–58 across the goal width, from the
 * attacker's view. We flip horizontally so "keeper's left" appears on the
 * viewer's right.
 */

const VB_W = 320;
const VB_H = 140;
const PAD = 20;
const GOAL_W = VB_W - PAD * 2;
const GOAL_H = VB_H - PAD * 2 - 10;
const GOAL_X = PAD;
const GOAL_Y = 10;

function toGoalX(wsY: number): number {
  const norm = (wsY - 42) / 16; // 0→1 across goal
  return GOAL_X + (1 - norm) * GOAL_W; // flip for attacker view
}

interface Props {
  saves: TouchEvent[];
  colour: string;
}

export function SaveMapThumb({ saves, colour }: Props) {
  return (
    <div
      className="relative w-full h-full overflow-hidden rounded-lg"
      style={{
        background: "rgba(var(--fs-ink-rgb),0.015)",
        border: "1px solid rgba(var(--fs-ink-rgb),0.045)",
        boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.03), 0 0 20px rgba(0,0,0,0.2)",
      }}
    >
      {/* Glass sheen */}
      <div
        className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
        style={{
          background: "linear-gradient(135deg, rgba(var(--fs-ink-rgb),0.02) 0%, transparent 60%)",
          borderRadius: "8px 0 0 0",
        }}
      />

      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 w-full h-full"
      >
        <defs>
          <linearGradient id="saveThumbTint" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={colour} stopOpacity="0.015" />
            <stop offset="100%" stopColor={colour} stopOpacity="0.005" />
          </linearGradient>
          <filter id="saveThumbGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#saveThumbTint)" />

        {/* Goal frame */}
        <rect
          x={GOAL_X}
          y={GOAL_Y}
          width={GOAL_W}
          height={GOAL_H}
          rx="2"
          fill="rgba(var(--fs-ink-rgb),0.012)"
          stroke="rgba(var(--fs-ink-rgb),0.08)"
          strokeWidth="1.5"
        />
        {/* Crossbar */}
        <line
          x1={GOAL_X}
          y1={GOAL_Y}
          x2={GOAL_X + GOAL_W}
          y2={GOAL_Y}
          stroke="rgba(var(--fs-ink-rgb),0.15)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Posts */}
        <line
          x1={GOAL_X}
          y1={GOAL_Y}
          x2={GOAL_X}
          y2={GOAL_Y + GOAL_H}
          stroke="rgba(var(--fs-ink-rgb),0.12)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <line
          x1={GOAL_X + GOAL_W}
          y1={GOAL_Y}
          x2={GOAL_X + GOAL_W}
          y2={GOAL_Y + GOAL_H}
          stroke="rgba(var(--fs-ink-rgb),0.12)"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Net mesh */}
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <line
            key={`nv-${i}`}
            x1={GOAL_X + (i * GOAL_W) / 8}
            y1={GOAL_Y}
            x2={GOAL_X + (i * GOAL_W) / 8}
            y2={GOAL_Y + GOAL_H}
            stroke="rgba(var(--fs-ink-rgb),0.02)"
            strokeWidth="0.4"
          />
        ))}
        {[1, 2, 3, 4].map((i) => (
          <line
            key={`nh-${i}`}
            x1={GOAL_X}
            y1={GOAL_Y + (i * GOAL_H) / 5}
            x2={GOAL_X + GOAL_W}
            y2={GOAL_Y + (i * GOAL_H) / 5}
            stroke="rgba(var(--fs-ink-rgb),0.02)"
            strokeWidth="0.4"
          />
        ))}

        {/* Zone dividers — thirds */}
        <line
          x1={GOAL_X + GOAL_W / 3}
          y1={GOAL_Y}
          x2={GOAL_X + GOAL_W / 3}
          y2={GOAL_Y + GOAL_H}
          stroke="rgba(var(--fs-ink-rgb),0.04)"
          strokeWidth="0.5"
          strokeDasharray="3 3"
        />
        <line
          x1={GOAL_X + (2 * GOAL_W) / 3}
          y1={GOAL_Y}
          x2={GOAL_X + (2 * GOAL_W) / 3}
          y2={GOAL_Y + GOAL_H}
          stroke="rgba(var(--fs-ink-rgb),0.04)"
          strokeWidth="0.5"
          strokeDasharray="3 3"
        />

        {/* Save dots — team colour, seeded vertical scatter for visual spread */}
        {saves.map((s, i) => {
          const cx = toGoalX(s.y);
          const seed = Math.sin(i * 73.17) * 0.5 + 0.5;
          const cy = Math.round((GOAL_Y + 8 + seed * (GOAL_H - 16)) * 100) / 100;
          return (
            <g key={i}>
              <circle cx={cx} cy={cy} r="6" fill={colour} opacity="0.08" />
              <circle
                cx={cx}
                cy={cy}
                r="3.5"
                fill={colour}
                opacity="0.7"
                filter="url(#saveThumbGlow)"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
