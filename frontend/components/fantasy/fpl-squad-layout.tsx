import type { FplSquadPlayer } from "@/lib/queries/fpl-team";
import {
  FIELD_BOTTOM_PCT,
  FIELD_LEFT_PCT,
  FIELD_RIGHT_PCT,
  FIELD_TOP_PCT,
} from "./fpl-pitch";
import { FplPlayerCard } from "./fpl-player-card";
import { FplCardSelect } from "./replacements/fpl-card-select";

/**
 * Where the eleven stand, and where the four sit.
 *
 * NO FORMATION LOOKUP TABLE, unlike components/team/formation-pitch.tsx.
 *
 * That one needs one because WhoScored gives asymmetric position codes — DR,
 * DC, DL, DMC, AMR — and a right-back is a genuinely different spot from a
 * left-back. FPL has four buckets and nothing else, so a row is fully
 * described by how many players are in it, and even spacing is not an
 * approximation of the right answer: it IS the right answer. A table would be
 * fifteen hand-written formations that all reduce to the same arithmetic, and
 * would silently lack whichever one a manager plays next.
 *
 * `(i + 1) / (n + 1)` spaces n cards evenly with half-gaps at the touchlines —
 * two at 33/67, three at 25/50/75 — and `rowGeometry` still uses exactly that
 * wherever the cards fit at full size. A row of five does not, so it spreads
 * wider instead of shrinking the cards; see that function.
 *
 * ROWS ARE PLACED WITHIN THE FIELD, NOT THE BOX. The pitch component's box now
 * includes the bench band underneath the grass, so a row at "80% of the box"
 * would stand in the dugout. FIELD_TOP_PCT/FIELD_BOTTOM_PCT come from the
 * pitch itself, and the fractions below are of the FIELD — which means the
 * band can change height without dragging the eleven down with it.
 */

/**
 * Fractions of the field's height, goal line (0) to halfway (1).
 *
 * TIED TO `PITCH_H` IN `fpl-pitch.tsx`. The field runs from the goal line at
 * y=15 to the bottom of the grass at y=406 (391 units). Rows are 98 units
 * apart (0.2506 of that) for a card ~87 tall on desktop and up to ~94 on a
 * phone (17% wide, 16:9.4 photo, then name, points band and fixtures). The
 * keeper's card starts just under the goal line and the strikers' ends on the
 * halfway line. These were 83.6 units apart, the mock's rows, until the points
 * moved from a badge on the photo back to a band (November 2026) and the card
 * grew by 14 units.
 */
const ROW_DEPTH: Record<string, number> = {
  GKP: 0.125,
  DEF: 0.376,
  MID: 0.627,
  FWD: 0.877,
};

const ROW_ORDER = ["GKP", "DEF", "MID", "FWD"] as const;

/** A row's vertical centre as a percentage of the whole pitch box. */
function rowTop(position: string): number {
  const depth = ROW_DEPTH[position] ?? 0.5;
  return FIELD_TOP_PCT + (FIELD_BOTTOM_PCT - FIELD_TOP_PCT) * depth;
}

/* ── Row geometry ── all values are % of the pitch BOX's width ── */

/**
 * The card size every row wants — the mock's 17%. It was 19, and a 19% card
 * is too tall for the row gaps. A row of five fits at 17%
 * as well (its `fit` is 17.8), so every row is now exactly the same size.
 */
const MAX_CARD = 17;
/** The closest two neighbours may sit. Air, not margin. */
const GUTTER = 1.2;
/** Breathing room inside the touchline, so a card never sits on the paint. */
const INSET = 0.5;

/**
 * The strip a row may actually occupy — the GRASS, not the component.
 *
 * `FIELD_LEFT_PCT`/`FIELD_RIGHT_PCT` are 2.5% and 97.5%, because the pitch
 * insets its touchlines from the box it draws in. Laying rows out against
 * 0–100 instead put the outer cards of a five-man row past the touchline and
 * hard against the component's rounded border. Everything below works in this
 * range, and `ROW_CENTRE` is the axis a spread row is balanced about.
 */
const ROW_LEFT = FIELD_LEFT_PCT + INSET;
const ROW_RIGHT = FIELD_RIGHT_PCT - INSET;
const ROW_SPAN = ROW_RIGHT - ROW_LEFT;
const ROW_CENTRE = (ROW_LEFT + ROW_RIGHT) / 2;

/**
 * Where the cards in a row of `n` sit, and how wide they are.
 *
 * THE CARD SIZE IS NOW ALL BUT CONSTANT ACROSS ROWS, which is the whole point
 * of this function. It used to fall off a cliff at five: cards were centred on
 * `(i + 1) / (n + 1)` and then shrunk to fit between those centres, so a back
 * five or a midfield five got 15.2% against the 19% every other row got — a
 * card a fifth smaller, with the name inside it shrinking to match. That is
 * the difference visible between the defensive line and the bench in a 3-5-2.
 *
 * IT WAS NEVER A SPACE PROBLEM. `(i + 1) / (n + 1)` puts the outer cards at
 * 16.7% and 83.3%, so a five-row left about 9% of the pitch EMPTY outside them
 * while squeezing the cards in the middle. Spreading the row into that margin
 * pays for almost all of the missing width: five cards fit at 18.4%, within
 * 0.6 points of the 19% the other rows get, and at the same pitch width.
 *
 * SO THE STEP IS THE LARGER OF TWO NUMBERS. `natural` is the old even spacing
 * with half-gaps at the touchlines, which looks right and is left exactly as
 * it was for one through three. `needed` is the closest the cards may sit
 * without touching. Whichever is bigger wins, and the group is re-centred
 * about the halfway spot so a spread row stays symmetrical.
 *
 * The two definitions meet exactly where they should: when `fit` is what caps
 * the width, the spread lands the outer cards precisely on `ROW_LEFT` and
 * `ROW_RIGHT`. That is arithmetic rather than luck — both come out of the same
 * budget — but it is worth knowing that a five-man row is drawn touchline to
 * touchline by design and not by accident.
 */
function rowGeometry(count: number): { width: number; centres: number[] } {
  const n = Math.max(count, 1);

  // The widest these cards can be without touching each other or the paint.
  const fit = (ROW_SPAN - (n - 1) * GUTTER) / n;
  const width = Math.min(MAX_CARD, fit);

  // `natural` keeps the classic even spacing wherever the cards fit at full
  // size — one through four are untouched by the spreading below.
  const natural = 100 / (n + 1);
  const needed = width + GUTTER;
  const step = Math.max(natural, needed);

  const first = ROW_CENTRE - (step * (n - 1)) / 2;
  return {
    width,
    centres: Array.from({ length: n }, (_, i) => first + i * step),
  };
}

/**
 * One card, either as a profile link or as a selector.
 *
 * NO SELECTION STATE CROSSES THIS BOUNDARY, and that is deliberate. The
 * obvious design threads `selectedElementId` down from the page — but the page
 * would then have to know the selection on the server, which re-suspends the
 * whole pitch on every click, and the only way to get it there is a URL param
 * that then travels in every shared link. `FplCardSelect` reads it from client
 * state instead, so everything here stays a pure function of the squad. See
 * that file and `FplSelectionProvider`.
 */
function Card({
  player,
  showPoints,
  selectable,
}: {
  player: FplSquadPlayer;
  showPoints: boolean;
  selectable: boolean;
}) {
  const card = (
    <FplPlayerCard
      player={player}
      showPoints={showPoints}
      interaction={selectable ? "select" : "link"}
    />
  );

  if (!selectable) return card;

  return (
    <FplCardSelect
      elementId={player.fpl_element_id}
      playerName={player.player_name ?? player.web_name}
    >
      {card}
    </FplCardSelect>
  );
}

function Row({
  players,
  showPoints,
  selectable,
}: {
  players: FplSquadPlayer[];
  showPoints: boolean;
  selectable: boolean;
}) {
  if (players.length === 0) return null;
  const top = rowTop(players[0].position_short);
  const { width, centres } = rowGeometry(players.length);

  return (
    <>
      {players.map((p, i) => (
        <div
          key={p.fpl_element_id}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${centres[i]}%`,
            top: `${top}%`,
            width: `${width}%`,
          }}
        >
          <Card player={p} showPoints={showPoints} selectable={selectable} />
        </div>
      ))}
    </>
  );
}

/** The starting eleven, laid out on the grass. */
export function FplSquadXI({
  xi,
  showPoints = false,
  selectable = false,
}: {
  xi: FplSquadPlayer[];
  showPoints?: boolean;
  /** False (the default) leaves each card a link to the player's page. */
  selectable?: boolean;
}) {
  return (
    <>
      {ROW_ORDER.map((position) => (
        <Row
          key={position}
          players={xi.filter((p) => p.position_short === position)}
          showPoints={showPoints}
          selectable={selectable}
        />
      ))}
    </>
  );
}

/**
 * The four substitutes, in the order they would come on.
 *
 * Order is FPL's `position` (12–15) and is never re-sorted: it decides who
 * replaces a non-playing starter first, so sorting by anything of ours — points,
 * price, position — would throw away the only information the row carries
 * beyond the names.
 *
 * Each slot is labelled with its position because the bench, unlike the pitch,
 * gives no positional cue: four cards in a line say nothing about which one is
 * the reserve keeper. FPL labels them for the same reason.
 */
export function FplSquadBench({
  bench,
  showPoints = false,
  selectable = false,
}: {
  bench: FplSquadPlayer[];
  showPoints?: boolean;
  /** False (the default) leaves each card a link to the player's page. */
  selectable?: boolean;
}) {
  // SUB ORDER, NOT JUST POSITION (FANTASY_UI_UX.md §11). The order is the
  // information this row carries: the first slot is always the reserve keeper,
  // and the outfield three come on in this order. The position stays beside
  // the ordinal because the cards themselves do not show it.
  //
  // COMMENTED OUT WITH THE PILL BELOW (November 2026) — these only fed it.
  // Restore both together.
  // const ORDINAL = ["1st", "2nd", "3rd", "4th"];
  // // FPL always puts the reserve keeper first; guarded anyway so an odd payload
  // // cannot print "0th".
  // const offset = bench[0]?.position_short === "GKP" ? 1 : 0;
  // const ordinalFor = (i: number) => ORDINAL[i - offset] ?? "";
  // const subLabel = (p: FplSquadPlayer, i: number) =>
  //   p.position_short === "GKP" && i === 0
  //     ? "Sub GK"
  //     : `${ordinalFor(i)} · ${p.position_short}`;

  return (
    // 17.9% of the band is 17% of the pitch — the same width as a card on the
    // grass, as in the mock, so the bench does not read as a different object.
    //
    // BOTTOM-ALIGNED, so the slack in the band sits above the cards — under
    // the "Bench" sign that straddles the band's top edge (see `FplPitch`).
    <div className="flex h-full items-end justify-around pb-[0.4%]">
      {bench.map((p) => (
        <div key={p.fpl_element_id} className="relative w-[17.9%]">
          {/* The sub-order pill over the top of each bench card's photo,
              commented out on request (November 2026). To restore it, put the
              `i` back in the map's arguments and uncomment the helpers above.

          <span
            // JUST INSIDE THE CARD'S TOP EDGE: the pitch's bench band has
            // no room for a row of labels above the cards, and a label riding
            // higher (the mock's) runs into the "Bench" sign beside it.
            //
            // 12px from a 570px pitch up — the house floor, which the
            // `cqw` size (7.7px at a 550px pitch) used to break. Below that the
            // pitch is a phone's and scales as before; see fpl-player-card.tsx.
            className="absolute left-1/2 top-0 z-30 -translate-x-1/2 -translate-y-[15%] whitespace-nowrap rounded-full border border-text-primary/[0.12] bg-bg-elevated px-[0.6em] font-mono text-[clamp(6px,1.4cqw,9.5px)] font-bold uppercase leading-[1.45] tracking-[0.12em] text-text-primary/55 @min-[570px]:text-[12px] @min-[570px]:tracking-[0.06em] @min-[570px]:text-text-primary/70"
            title={
              i === 0 && p.position_short === "GKP"
                ? "Only replaces your goalkeeper"
                : `Comes on ${ordinalFor(i)} if a starter plays no minutes`
            }
          >
            {subLabel(p, i)}
          </span>
          */}
          <Card player={p} showPoints={showPoints} selectable={selectable} />
        </div>
      ))}
    </div>
  );
}
