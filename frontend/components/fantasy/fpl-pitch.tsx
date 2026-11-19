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
 * THE TURF IS GREEN NOW — A DESATURATED ONE, AND THAT IS A REVERSAL. This
 * used to be ink lines at 4–14% alpha over a 1.5–5.5% wash of
 * --league-primary, on the argument that a saturated green rectangle would be
 * the loudest thing on the site. True of saturated green; but the pitch it
 * produced read as a black box with faint scratches on it, and the one object
 * on this page that should be recognisable at a glance was not.
 *
 * So the box is filled with `--fpl-turf`: the house `--color-bg-pitch`
 * (#1a472a) mixed down into the theme's own surface — into greys-900 in dark
 * mode, so it is a deep, muted green rather than a lawn, and into white in
 * light mode, so it is a pale sage that still lets near-white cards stand off
 * it. The mix ratios are the whole of the "restraint"; no other colour on the
 * pitch changed hue.
 *
 * LINES ARE INK, AT 0.35, AND ONE SCREEN PIXEL WIDE (see "Lines" below).
 * rgba(var(--fs-ink-rgb), x) inverts with the theme — white chalk on the dark
 * turf, a darker green-grey on the pale one — so one set of alphas works in
 * both. The mow bands are ink at 3.5%, enough to read as mown grass rather
 * than as a flat panel.
 *
 * NOTHING ELSE IS PAINTED, ON PURPOSE. The two FLICKSTAT boards, the goal net,
 * the corner arcs and the light gradient from the goal end are gone (November
 * 2026): none carried information, and the boards cost a 46-unit strip of
 * height above the goal line. What is left is the goal, the touchlines, the
 * penalty area with its six-yard box, spot and D, and the halfway line with
 * its centre circle — the markings that say "this is the attacking half". Do
 * not add decoration back without a reason a manager would care about.
 *
 * CLUB-COLOUR CARDS SIT ON TOP OF THIS AND STILL READ, because each card has
 * its own near-opaque `bg-bg-card` base under its club wash — the turf never
 * shows through a card, only between them.
 *
 * The clip-path id is static and identical wherever this renders, so two
 * instances on one page resolve against the same defs rather than
 * conflicting. Do not make it dynamic without checking that.
 */

/* ── Geometry ──
   Every marking derives from these, so the pitch rescales from one place.
   x: 0 = left touchline. y: TOP = goal line, PITCH_H − BOT = halfway line.

   TWO REGIONS, ONE BOX. The field occupies 0..PITCH_H and the bench band sits
   below it, so H is the whole component and PITCH_H is only the grass. Every
   field marking is written against PITCH_H — using H for any of them would
   push the halfway line down into the bench. */
const W = 400;
/**
 * THE BOX IS 400 × 517, bench included — roughly 10:13. It was 10:11 (400 ×
 * 440), the proportions of `docs/design/fantasy-sharp-mock.html`, until the
 * card's points moved from a badge on the photo back to a full-width band
 * (November 2026).
 *
 * THE BOX IS SIZED BY THE CARD. A card is 17% of the width (68 units) with a
 * 16:9.4 photo, then its name, its points band and its fixture strip: about 87
 * units tall on a desktop pitch, and up to ~94 on a phone-width one, where the
 * photo goes to 16:11 and the fixed-px band takes a bigger share. That is 14
 * units more than the badge card, and every number here grew by it: four rows
 * 98 units apart (they were 83.6), placed in `fpl-squad-layout.tsx`, and a
 * bench band 15 units deeper. Change the card, the rows or these numbers and
 * check the other two.
 *
 * Taller costs width on a short screen: the page sizes the pitch's width off
 * the viewport's height (`PITCH_W`), so a taller box is a narrower one. On
 * desktop that term sits under the page's 580px floor (kept for type size), so
 * there the pitch keeps its width and grows taller instead.
 */
const PITCH_H = 406;
const P = 10; // touchline inset
/**
 * The goal line, 3.4% of the box down. Enough for the goal's depth and a few
 * units of air — the 46-unit strip that used to sit here held two advertising
 * boards, and with them gone the keeper's card starts just under the goal line
 * instead of covering the goal.
 */
const TOP = 15;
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
const BAND_GAP = 5;
const BAND_Y = PITCH_H + BAND_GAP;
// Holds a bench card (17% of the box, the pitch's card width) at the 12px
// type floor, points band included. Its order label rides on the card's top
// edge rather than above it, as in the mock — there is no room for a separate
// row.
const BAND_H = 100;
const BAND_R = 12;
const H = BAND_Y + BAND_H + 6;

const GOAL_W = fW * 0.28;
const GOAL_D = 8;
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
/* ── Lines ──
   ONE PIXEL ON SCREEN, WHATEVER THE PITCH'S SIZE. Strokes used to be 0.8–1.1
   viewBox units, which scale with the SVG: at a 580px pitch a 0.9-unit line is
   1.3px, painted half-transparent across two device pixels, so the markings
   looked soft. Every stroke now carries `vector-effect: non-scaling-stroke` at
   1px, and the straight ones `shape-rendering: crispEdges`, which snaps them
   to the pixel grid. Arcs keep anti-aliasing — snapped, a curve stair-steps.

   35% INK, UP FROM 22%. At 1px the old alpha all but vanished on the dark turf;
   35% reads as chalk without competing with the cards for attention. */
const LINE = "rgba(var(--fs-ink-rgb),0.35)";
const GOAL_LINE = "rgba(var(--fs-ink-rgb),0.5)";
const SPOT = "rgba(var(--fs-ink-rgb),0.35)";

/** Shared by every stroke on the pitch — see "Lines" above. */
const STROKE = {
  stroke: LINE,
  strokeWidth: 1,
  vectorEffect: "non-scaling-stroke",
  fill: "none",
} as const;

// Twelve divisions, six painted. Fewer and wider (six divisions was the first
// try) reads as three stacked panels with hard edges cutting through the
// penalty box, not as a mown surface.
const MOW_DIVISIONS = 12;

/** The box's shape, as a CSS `aspect-ratio` — for skeletons that reserve it. */
export const FPL_PITCH_ASPECT = `${W} / ${H}`;
/** Width over height (400/517) — what the team page sizes the pitch's width by. */
export const FPL_PITCH_RATIO = W / H;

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
      //
      // `--fpl-turf` is the field colour, set per theme here and painted as
      // this box's background so the margins and the goal strip are grass too
      // — a dark frame round a green field read as a picture of a pitch, not
      // as one. See the docblock for the two mixes.
      className={`@container relative overflow-hidden rounded-[14px] border border-text-primary/[0.08] bg-(--fpl-turf) [--fpl-turf:color-mix(in_oklab,var(--color-bg-pitch)_26%,white)] dark:[--fpl-turf:color-mix(in_oklab,var(--color-bg-pitch)_58%,var(--color-greys-900))] [--fpl-bench:rgba(0,0,0,0.10)] dark:[--fpl-bench:rgba(0,0,0,0.32)] ${className}`}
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
          {/* Keeps the mow bands and the centre circle inside the touchlines
              instead of bleeding into the goal strip and the margins. */}
          <clipPath id="fplField">
            <rect x={P} y={TOP} width={fW} height={fH + BOT} />
          </clipPath>
        </defs>

        {/* Mow bands — quiet, but without them the surface reads as a flat
            panel with lines drawn on it rather than as grass. 3.5% ink: the
            1.1% they used to be was below what a screen shows at all. */}
        <g clipPath="url(#fplField)">
          {Array.from({ length: MOW_DIVISIONS / 2 }, (_, n) => (
            <rect
              key={n}
              x={P}
              y={TOP + (fH / MOW_DIVISIONS) * n * 2}
              width={fW}
              height={fH / MOW_DIVISIONS}
              fill="rgba(var(--fs-ink-rgb),0.035)"
            />
          ))}
        </g>

        {/* Every straight marking: snapped to the pixel grid. */}
        <g shapeRendering="crispEdges">
          {/* ── Goal ── posts and crossbar, above the goal line. No net and
              no line across the mouth: the goal line already runs through
              it. Brighter than the paint so it reads as an object. */}
          <path
            d={`M ${GOAL_X} ${TOP} L ${GOAL_X} ${GOAL_Y} L ${GOAL_X + GOAL_W} ${GOAL_Y} L ${GOAL_X + GOAL_W} ${TOP}`}
            {...STROKE}
            stroke={GOAL_LINE}
          />

          {/* ── Touchlines ── three sides; the fourth is the halfway line ── */}
          <path
            d={`M ${P} ${PITCH_H - BOT} L ${P} ${TOP} L ${W - P} ${TOP} L ${W - P} ${PITCH_H - BOT}`}
            {...STROKE}
          />
          <line x1={P} y1={PITCH_H - BOT} x2={W - P} y2={PITCH_H - BOT} {...STROKE} />

          {/* ── Penalty area and six-yard box ── */}
          <rect x={W / 2 - BOX_W / 2} y={TOP} width={BOX_W} height={BOX_H} {...STROKE} />
          <rect x={W / 2 - SIX_W / 2} y={TOP} width={SIX_W} height={SIX_H} {...STROKE} />
        </g>

        <circle cx={W / 2} cy={SPOT_Y} r="2" fill={SPOT} />

        {/* The D. sweep-flag 0 bulges it away from the goal; 1 would curl it
            back inside the box. */}
        <path
          d={`M ${P + fW * 0.35} ${TOP + BOX_H} A ${ARC_R} ${ARC_R} 0 0 0 ${P + fW * 0.65} ${TOP + BOX_H}`}
          {...STROKE}
        />

        {/* ── Halfway ── a full circle centred on the line, clipped to the
            field so only the half bulging back up into it survives. */}
        <g clipPath="url(#fplField)">
          <circle cx={W / 2} cy={PITCH_H - BOT} r={CENTRE_R} {...STROKE} />
        </g>
        <circle cx={W / 2} cy={PITCH_H - BOT} r="1.8" fill={SPOT} />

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
          stroke="rgba(var(--fs-ink-rgb),0.16)"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {/* Starting eleven — positioned in % against the whole box. The field
          ends at PITCH_H/H of the height; see FIELD_BOTTOM_PCT. */}
      {children && <div className="absolute inset-0 z-10">{children}</div>}

      {/* Substitutes, clipped to the band the SVG drew above.

          THE "BENCH" HEADING IS OWNED HERE, NOT BY THE CALLER, because it sits
          ON the band's top edge — half on the grass, half in the recess, like
          a dugout sign — and only this component knows where that edge is.
          It is a real heading rather than SVG text so it is in the document
          outline: four cards under the eleven are otherwise unlabelled as a
          group.

          SCREEN-READER-ONLY ON A PHONE-WIDTH PITCH (under 570px). There the
          band is only as deep as a bench card, so the cards' own
          order labels sit at its top edge too, and on a narrow pitch the sign
          lands on top of them. It stays in the outline there; "Sub GK",
          "1st · DEF" and the recessed band already say what the row is. */}
      {bench && (
        <div className="absolute z-10" style={BAND_BOX}>
          <h3 className="absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-text-primary/[0.12] bg-(--fpl-turf) px-2.5 py-0.5 font-mono text-[12px] font-bold uppercase leading-none tracking-[1.5px] text-text-primary/75 @max-[569px]:sr-only">
            Bench
          </h3>
          {bench}
        </div>
      )}
    </div>
  );
}
