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
 * ONE SURFACE, EDGE TO EDGE (December 2026). The grass, its stripes and the
 * dugout all run to the rounded corners. It used to be three frames inside each
 * other: a rounded box, the touchlines in it, and a rounded bench panel under
 * them.
 *
 * THE STRIPES AND MARKINGS FOLLOW THE PLAYERS. Each row stands on one light and
 * one dark stripe (`STEP`), and the penalty area ends in the gap between the
 * keeper and the defence instead of cutting through the defenders. Stylised
 * anyway: a true 7.32m goal is 11% of the width and reads as a scratch here.
 *
 * LINES ARE CHALK, WHITE IN BOTH THEMES, ONE SCREEN PIXEL WIDE. The turf is a
 * mid green in light mode and a deep one in dark, and white sits on both.
 * `vector-effect: non-scaling-stroke` keeps the width at any pitch size, and
 * `crispEdges` snaps the straight ones to the pixel grid. Arcs keep
 * anti-aliasing: snapped, a curve stair-steps.
 *
 * NOTHING ELSE IS PAINTED, ON PURPOSE. No net, boards, corner arcs or light
 * gradient: none carried information. Do not add decoration back without a
 * reason a manager would care about.
 */

/**
 * The field's colours, set per theme. Mixed from two house tokens
 * (`--color-bg-pitch` and `--color-result-win`): the pitch token alone goes grey
 * when it is lightened. Shared with the replacements workspace, whose band
 * shows one line of the squad on the same grass.
 */
export const FPL_TURF =
  "bg-(--fpl-turf) [--fpl-turf:color-mix(in_oklab,color-mix(in_oklab,var(--color-bg-pitch)_60%,var(--color-result-win))_40%,white)] dark:[--fpl-turf:color-mix(in_oklab,var(--color-bg-pitch)_85%,var(--color-result-win))]";

/** The chalk and the mown stripes, for anything drawn on `FPL_TURF`. */
export const FPL_PAINT =
  "[--fpl-line:rgba(255,255,255,0.85)] dark:[--fpl-line:rgba(255,255,255,0.42)] [--fpl-mow:rgba(255,255,255,0.16)] dark:[--fpl-mow:rgba(255,255,255,0.045)]";

/* ── Geometry ──
   Everything derives from these, in a 400-wide box. y grows downward.

     0 .. TOP          the goal, above the goal line
     TOP .. FIELD      four rows of STEP, one per position
     FIELD .. H        the dugout

   THE BOX IS SIZED BY THE PLAYERS. One is 17% of the width (68 units) with a
   figure 0.66 as tall as it is wide and a plate about 31 units deep: ~76 units,
   in an 86-unit row. On a phone he is 19.5% wide with a 0.59 figure and lands
   at ~86, or ~89 on the narrowest, where the clear air above his head overlaps
   the row in front. Change the figure, the plate or STEP and check the other two. */
const W = 400;
const P = 10; // touchline inset
const TOP = 16;
const STEP = 86;
const FIELD = TOP + STEP * 4 + 4;
const BENCH = 104;
const H = FIELD + BENCH;

const GOAL_W = 106;
const BOX_W = 282;
const BOX_BOTTOM = TOP + STEP + 1;
const SIX_W = 152;
const SIX_H = 36;
const D_HALF = 57; // half the D's chord
const D_R = 61; // must exceed D_HALF, or some browsers draw nothing
const CENTRE_R = 84;
const MID = W / 2;

/** The box's shape, as a CSS `aspect-ratio` — for skeletons that reserve it. */
export const FPL_PITCH_ASPECT = `${W} / ${H}`;
/** Width over height (400/468) — what the team page sizes the pitch's width by. */
export const FPL_PITCH_RATIO = W / H;

/**
 * How far up from the bottom of the box a row's plates stand, in %.
 *
 * BY THE FEET, NOT THE CENTRE, so the plates of a row line up whatever the
 * figures above them measure. `row` is 0 for the keeper, 3 for the forwards.
 */
export function rowBottomPct(row: number): number {
  return ((H - (TOP + STEP * (row + 1) - 3)) / H) * 100;
}

/** The touchlines, as % of the box's width. Rows are laid out inside them. */
export const FIELD_LEFT_PCT = (P / W) * 100;
export const FIELD_RIGHT_PCT = ((W - P) / W) * 100;

/** Shared by every stroke on the pitch. */
const STROKE = {
  stroke: "var(--fpl-line)",
  strokeWidth: 1,
  vectorEffect: "non-scaling-stroke",
  fill: "none",
} as const;

export function FplPitch({
  children,
  bench,
  className = "",
}: {
  /** The starting eleven, positioned absolutely in % over the box. */
  children?: ReactNode;
  /** The four substitutes, rendered into the dugout this component owns. */
  bench?: ReactNode;
  className?: string;
}) {
  return (
    <div
      // `@container`, so the players size in `cqw` and scale with the pitch
      // rather than the viewport: the pitch's width is set by the viewport's
      // height on the team page, and no breakpoint can see that.
      className={`@container relative overflow-hidden rounded-[14px] ${FPL_TURF} [--fpl-dugout:rgba(11,40,24,0.3)] dark:[--fpl-dugout:rgba(0,0,0,0.42)] ${FPL_PAINT} ${className}`}
      style={{ aspectRatio: FPL_PITCH_ASPECT }}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute inset-0 z-0 h-full w-full"
        // Decorative — the squad rendered over it carries all the meaning.
        aria-hidden="true"
      >
        <g shapeRendering="crispEdges">
          {/* One light stripe per row. The first also covers the goal strip. */}
          {[0, 1, 2, 3].map((row) => {
            const y = row === 0 ? 0 : TOP + STEP * row;
            return (
              <rect
                key={row}
                x={0}
                y={y}
                width={W}
                height={TOP + STEP * row + STEP / 2 - y}
                fill="var(--fpl-mow)"
              />
            );
          })}

          {/* The dugout: the same grass, in shade. */}
          <rect x={0} y={FIELD} width={W} height={BENCH} fill="var(--fpl-dugout)" />

          {/* Goal line and touchlines, then halfway from edge to edge. */}
          <path
            d={`M ${P} ${FIELD} V ${TOP} H ${W - P} V ${FIELD}`}
            {...STROKE}
          />
          <path d={`M 0 ${FIELD} H ${W}`} {...STROKE} />

          {/* The goal, heavier than the paint so it reads as an object. */}
          <path
            d={`M ${MID - GOAL_W / 2} ${TOP} V 6 H ${MID + GOAL_W / 2} V ${TOP}`}
            {...STROKE}
            strokeWidth={2}
          />

          <rect
            x={MID - BOX_W / 2}
            y={TOP}
            width={BOX_W}
            height={BOX_BOTTOM - TOP}
            {...STROKE}
          />
          <rect x={MID - SIX_W / 2} y={TOP} width={SIX_W} height={SIX_H} {...STROKE} />
        </g>

        {/* The D, then the centre circle's upper half. Both end exactly on
            their line. */}
        <path
          d={`M ${MID - D_HALF} ${BOX_BOTTOM} A ${D_R} ${D_R} 0 0 0 ${MID + D_HALF} ${BOX_BOTTOM}`}
          {...STROKE}
        />
        <path
          d={`M ${MID - CENTRE_R} ${FIELD} A ${CENTRE_R} ${CENTRE_R} 0 0 1 ${MID + CENTRE_R} ${FIELD}`}
          {...STROKE}
        />
      </svg>

      {children && <div className="absolute inset-0 z-10">{children}</div>}

      {bench && (
        <div
          className="absolute inset-x-0 bottom-0 z-10"
          style={{ height: `${(BENCH / H) * 100}%` }}
        >
          {/* Heard, not seen: the shaded strip and the sub-order labels say
              "bench" to the eye, and a screen reader needs the word. */}
          <h3 className="sr-only">Bench</h3>
          {bench}
        </div>
      )}
    </div>
  );
}
