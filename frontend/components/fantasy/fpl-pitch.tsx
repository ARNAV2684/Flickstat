import type { ReactNode } from "react";

/**
 * The pitch an FPL squad is laid out on — attacking half, goal at the top.
 *
 * ORIENTATION IS DELIBERATELY THE OPPOSITE OF components/team/formation-pitch.
 * That one is a tactical view: goal at the bottom, GK nearest the viewer,
 * attack running away up the screen. A fantasy squad reads the other way —
 * FPL, and every clone of it, puts the keeper under the crossbar at the top
 * and runs GK → DEF → MID → FWD downward, because the reader scans the list
 * in selection order rather than in playing order. Flipping this to match the
 * tactical pitch would be internally tidy and wrong for the thing it shows.
 *
 * MARKINGS BORROW formation-pitch's FRACTIONS ON PURPOSE (box 0.74 of the
 * width, six-yard 0.40, goal 0.28, spot 0.19 deep). Neither set is to real
 * scale — a true 7.32m goal is 11% of the width and reads as a scratch at
 * this size — but two pitches on the same site disagreeing about how wide a
 * penalty area is looks like a bug, so the stylisation is shared.
 *
 * COLOUR IS INK-ON-SURFACE, NOT FPL GREEN. Every line is
 * rgba(var(--fs-ink-rgb), x) so it inverts with the theme, and the only
 * saturation is a wash of --league-primary, which resolves to Premier League
 * purple inside a .league-premier-league scope and to the FlickStat accent
 * anywhere else. A saturated green rectangle would be the loudest element on
 * the site by some distance.
 *
 * The gradient/pattern ids are static and identical wherever this renders, so
 * two instances on one page resolve against the same defs rather than
 * conflicting. Do not make them dynamic without checking that.
 */

/* ── Geometry ──
   Every marking derives from these, so the pitch rescales from one place.
   x: 0 = left touchline. y: TOP = goal line, H − BOT = halfway line. */
const W = 400;
const H = 600;
const P = 10; // touchline inset
const TOP = 46; // goal line — the strip above it holds the goal and the boards
const BOT = 3; // halfway inset, so that line's stroke isn't sliced by the viewBox
const fW = W - P * 2;
const fH = H - BOT - TOP;

const GOAL_W = fW * 0.28;
const GOAL_D = 32;
const GOAL_X = W / 2 - GOAL_W / 2;
const GOAL_Y = TOP - GOAL_D;

const BOX_W = fW * 0.74;
const BOX_H = fH * 0.28;
const SIX_W = fW * 0.4;
const SIX_H = fH * 0.1;
const SPOT_Y = TOP + fH * 0.19;
// Must exceed half the chord it spans. Equal to it renders nothing at all in
// some browsers — the same edge case formation-pitch hit on its centre circle.
const ARC_R = fW * 0.16;
const CENTRE_R = fW * 0.22;
const CORNER_R = 7;

const BOARD_W = 118;
const BOARD_H = 26;

const LINE = "rgba(var(--fs-ink-rgb),0.11)";
const ARC = "rgba(var(--fs-ink-rgb),0.14)";
const FAINT = "rgba(var(--fs-ink-rgb),0.07)";

// Twelve divisions, six painted. Fewer and wider (six divisions was the first
// try) reads as three stacked panels with hard edges cutting through the
// penalty box, not as a mown surface.
const MOW_DIVISIONS = 12;

/**
 * An advertising hoarding beside the goal, where a broadcast frame puts them.
 *
 * Two flanking boards rather than one centred one: the goal mouth has to stay
 * clear for the keeper's card, which is the only reason this strip above the
 * goal line exists at all.
 */
function BrandBoard({ x }: { x: number }) {
  const y = GOAL_Y + (GOAL_D - BOARD_H) / 2;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={BOARD_W}
        height={BOARD_H}
        rx="4"
        fill="rgba(var(--fs-ink-rgb),0.045)"
        stroke="rgba(var(--fs-ink-rgb),0.09)"
        strokeWidth="0.7"
      />
      <text
        x={x + BOARD_W / 2}
        y={y + BOARD_H / 2}
        // Letter-spacing is applied to the right of every glyph including the
        // last, which drags a centred string half a space left. dx puts it back.
        dx="1.1"
        textAnchor="middle"
        dominantBaseline="central"
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: 10.5,
          fontWeight: 700,
          letterSpacing: "2.2px",
        }}
      >
        <tspan fill="rgba(var(--fs-ink-rgb),0.5)">FLICK</tspan>
        <tspan fill="var(--color-accent)">STAT</tspan>
      </text>
    </g>
  );
}

export function FplPitch({
  children,
  className = "",
}: {
  /** Squad cards, positioned absolutely in % over the pitch. */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-[14px] border border-text-primary/[0.04] bg-text-primary/[0.015] ${className}`}
      style={{ aspectRatio: `${W} / ${H}` }}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute inset-0 z-0 h-full w-full"
        // Decorative — the squad rendered over it carries all the meaning.
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="fplPitchGrad" x1="0" y1="0" x2="0" y2="1">
            {/* var() in a gradient stop has to go through style: as a
                presentation attribute it is not substituted. */}
            <stop offset="0%" style={{ stopColor: "var(--league-primary)", stopOpacity: 0.055 }} />
            <stop offset="100%" style={{ stopColor: "var(--league-primary)", stopOpacity: 0.015 }} />
          </linearGradient>

          {/* Pulls the eye to the goal end, which is where the squad starts. */}
          <radialGradient id="fplGoalGlow" cx="50%" cy="0%" r="62%">
            <stop offset="0%" style={{ stopColor: "var(--color-accent)", stopOpacity: 0.035 }} />
            <stop offset="100%" style={{ stopColor: "var(--color-accent)", stopOpacity: 0 }} />
          </radialGradient>

          <pattern id="fplNet" width="7" height="7" patternUnits="userSpaceOnUse">
            <path
              d="M 7 0 L 0 0 L 0 7"
              fill="none"
              stroke="rgba(var(--fs-ink-rgb),0.11)"
              strokeWidth="0.4"
            />
          </pattern>

          {/* Keeps the mow bands and the centre circle inside the touchlines
              instead of bleeding into the goal strip and the margins. */}
          <clipPath id="fplField">
            <rect x={P} y={TOP} width={fW} height={fH + BOT} />
          </clipPath>
        </defs>

        <rect x={P} y={TOP} width={fW} height={fH + BOT} fill="url(#fplPitchGrad)" />
        <rect x={P} y={TOP} width={fW} height={fH * 0.5} fill="url(#fplGoalGlow)" />

        {/* Mow bands — barely there, but without them the surface reads as a
            flat panel with lines drawn on it rather than as grass. */}
        <g clipPath="url(#fplField)">
          {Array.from({ length: MOW_DIVISIONS / 2 }, (_, n) => (
            <rect
              key={n}
              x={P}
              y={TOP + (fH / MOW_DIVISIONS) * n * 2}
              width={fW}
              height={fH / MOW_DIVISIONS}
              fill="rgba(var(--fs-ink-rgb),0.011)"
            />
          ))}
        </g>

        {/* ── Goal ── drawn above the goal line, outside the field of play ── */}
        <rect x={GOAL_X} y={GOAL_Y} width={GOAL_W} height={GOAL_D} fill="url(#fplNet)" />
        {/* Posts and crossbar only: no line across the mouth, since the goal
            line itself already runs through it. */}
        <path
          d={`M ${GOAL_X} ${TOP} L ${GOAL_X} ${GOAL_Y} L ${GOAL_X + GOAL_W} ${GOAL_Y} L ${GOAL_X + GOAL_W} ${TOP}`}
          stroke="rgba(var(--fs-ink-rgb),0.22)"
          strokeWidth="1.6"
          strokeLinejoin="round"
          fill="none"
        />

        <BrandBoard x={P + 6} />
        <BrandBoard x={W - P - 6 - BOARD_W} />

        {/* ── Touchlines ── three sides; the fourth is the halfway cut ── */}
        <path
          d={`M ${P} ${H - BOT} L ${P} ${TOP} L ${W - P} ${TOP} L ${W - P} ${H - BOT}`}
          stroke={LINE}
          strokeWidth="1"
          fill="none"
        />
        <line
          x1={P}
          y1={H - BOT}
          x2={W - P}
          y2={H - BOT}
          stroke="rgba(var(--fs-ink-rgb),0.11)"
          strokeWidth="1"
        />

        {/* Corner arcs — quarter circles centred on the corners themselves */}
        <path
          d={`M ${P + CORNER_R} ${TOP} A ${CORNER_R} ${CORNER_R} 0 0 1 ${P} ${TOP + CORNER_R}`}
          stroke={LINE}
          strokeWidth="0.8"
          fill="none"
        />
        <path
          d={`M ${W - P - CORNER_R} ${TOP} A ${CORNER_R} ${CORNER_R} 0 0 0 ${W - P} ${TOP + CORNER_R}`}
          stroke={LINE}
          strokeWidth="0.8"
          fill="none"
        />

        {/* ── Penalty area ── */}
        <rect
          x={W / 2 - BOX_W / 2}
          y={TOP}
          width={BOX_W}
          height={BOX_H}
          stroke={LINE}
          strokeWidth="0.9"
          fill="none"
        />
        <rect
          x={W / 2 - SIX_W / 2}
          y={TOP}
          width={SIX_W}
          height={SIX_H}
          stroke={LINE}
          strokeWidth="0.8"
          fill="none"
        />
        <circle cx={W / 2} cy={SPOT_Y} r="2" fill={FAINT} />

        {/* The D. sweep-flag 0 bulges it away from the goal; 1 would curl it
            back inside the box. */}
        <path
          d={`M ${P + fW * 0.35} ${TOP + BOX_H} A ${ARC_R} ${ARC_R} 0 0 0 ${P + fW * 0.65} ${TOP + BOX_H}`}
          stroke={ARC}
          strokeWidth="1"
          fill="none"
        />

        {/* ── Halfway ── a full circle centred on the line, clipped to the
            field so only the half bulging back up into it survives. */}
        <g clipPath="url(#fplField)">
          <circle
            cx={W / 2}
            cy={H - BOT}
            r={CENTRE_R}
            stroke={ARC}
            strokeWidth="1.1"
            fill="none"
          />
        </g>
        <circle cx={W / 2} cy={H - BOT} r="1.8" fill="rgba(var(--fs-ink-rgb),0.15)" />
      </svg>

      {/* Squad layer — position cards in % against this box. */}
      {children && <div className="absolute inset-0 z-10">{children}</div>}
    </div>
  );
}
