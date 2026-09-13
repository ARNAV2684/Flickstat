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
   x: 0 = left touchline. y: TOP = goal line, PITCH_H − BOT = halfway line.

   TWO REGIONS, ONE BOX. The field occupies 0..PITCH_H and the bench band sits
   below it, so H is the whole component and PITCH_H is only the grass. Every
   field marking is written against PITCH_H — using H for any of them would
   push the halfway line down into the bench. */
const W = 400;
const PITCH_H = 600;
const P = 10; // touchline inset
const TOP = 46; // goal line — the strip above it holds the goal and the boards
const BOT = 3; // halfway inset, so that line's stroke isn't sliced by the band
const fW = W - P * 2;
const fH = PITCH_H - BOT - TOP;

/* ── Bench band ──
   The four substitutes belong to the same object as the eleven — one squad,
   one frame — which is why this is part of the pitch rather than a sibling
   panel below it. FPL draws it the same way for the same reason.

   It does NOT overlap the grass. FPL's own bench sits on top of the pitch and
   crops it; here the halfway line and the centre circle are the two markings
   that would go under it, and they are the only thing telling you this is a
   HALF pitch rather than a small whole one. So the band clears them by
   BAND_GAP and the pitch stays legible. */
const BAND_GAP = 6;
const BAND_Y = PITCH_H + BAND_GAP;
const BAND_H = 122;
const BAND_R = 12;
const H = BAND_Y + BAND_H + 6;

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

/**
 * Where the grass starts and ends, as percentages of the whole component.
 *
 * Exported because the squad layout positions the eleven in % of the BOX while
 * they have to land on the FIELD, and the box now includes the bench band. Row
 * coordinates written against 0–100 of the box would drift downward every time
 * the band's height changed; written against these they do not.
 */
export const FIELD_TOP_PCT = (TOP / H) * 100;
export const FIELD_BOTTOM_PCT = (PITCH_H / H) * 100;

/**
 * The touchlines, as percentages of the whole component — 2.5% and 97.5%.
 *
 * THE SAME PROBLEM AS THE VERTICAL PAIR, AND IT BIT LATER. The box is wider
 * than the grass: `P` insets the touchline on both sides, so a card positioned
 * at "1% of the box" is not near the edge of the PITCH, it is outside it,
 * sitting on the margin between the touchline and the component's rounded
 * border. A row of five spread to the box's edges looked clipped for exactly
 * that reason.
 *
 * Exported so `fpl-squad-layout` can lay a row out against the grass instead
 * of against the box, and so changing `P` moves the players with the paint
 * rather than silently leaving them behind it.
 */
export const FIELD_LEFT_PCT = (P / W) * 100;
export const FIELD_RIGHT_PCT = ((W - P) / W) * 100;

/** The band's box as percentages of the whole component, for the bench slot. */
const BAND_BOX = {
  left: `${(P / W) * 100}%`,
  top: `${(BAND_Y / H) * 100}%`,
  width: `${(fW / W) * 100}%`,
  height: `${(BAND_H / H) * 100}%`,
};

export function FplPitch({
  children,
  bench,
  className = "",
}: {
  /** The starting eleven, positioned absolutely in % over the FIELD. */
  children?: ReactNode;
  /**
   * The four substitutes. Rendered into the bench band, whose position this
   * component owns — a caller placing them itself would have to duplicate
   * BAND_Y/BAND_H and would drift the moment either changed.
   */
  bench?: ReactNode;
  className?: string;
}) {
  return (
    <div
      // `@container`, so cards inside can size in `cqw` and scale with the
      // pitch rather than with the viewport. The pitch is capped by height on
      // this page, so its width varies a lot between screens and a card sized
      // in px would be wrong at one end or the other.
      className={`@container relative overflow-hidden rounded-[14px] border border-text-primary/[0.04] bg-text-primary/[0.015] [--fpl-bench:rgba(0,0,0,0.10)] dark:[--fpl-bench:rgba(0,0,0,0.32)] ${className}`}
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
          d={`M ${P} ${PITCH_H - BOT} L ${P} ${TOP} L ${W - P} ${TOP} L ${W - P} ${PITCH_H - BOT}`}
          stroke={LINE}
          strokeWidth="1"
          fill="none"
        />
        <line
          x1={P}
          y1={PITCH_H - BOT}
          x2={W - P}
          y2={PITCH_H - BOT}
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
            cy={PITCH_H - BOT}
            r={CENTRE_R}
            stroke={ARC}
            strokeWidth="1.1"
            fill="none"
          />
        </g>
        <circle cx={W / 2} cy={PITCH_H - BOT} r="1.8" fill="rgba(var(--fs-ink-rgb),0.15)" />

        {/* ── Bench band ──
            A RECESS, WHICH IS WHY THIS ONE FILL IS NOT INK-ON-SURFACE. Every
            other colour here is rgba(var(--fs-ink-rgb), x) so it inverts with
            the theme — correct for a line, wrong for this. "Recessed" is a
            fixed direction (darker than its surroundings) rather than a
            contrast relationship, and an inverting fill would sink the band in
            light mode and float it in dark. So --fpl-bench is a black overlay
            set per theme on the wrapper, deeper in dark mode because there is
            less room below #1A1819 to darken into. */}
        <rect
          x={P}
          y={BAND_Y}
          width={fW}
          height={BAND_H}
          rx={BAND_R}
          fill="var(--fpl-bench)"
          stroke="rgba(var(--fs-ink-rgb),0.06)"
          strokeWidth="0.8"
        />
      </svg>

      {/* Starting eleven — positioned in % against the whole box. The field
          ends at PITCH_H/H of the height; see FIELD_BOTTOM_PCT. */}
      {children && <div className="absolute inset-0 z-10">{children}</div>}

      {/* Substitutes, clipped to the band the SVG drew above. */}
      {bench && (
        <div className="absolute z-10" style={BAND_BOX}>
          {bench}
        </div>
      )}
    </div>
  );
}
