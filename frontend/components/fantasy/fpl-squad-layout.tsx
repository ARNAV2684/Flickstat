import type { CSSProperties } from "react";
import type { FplSquadPlayer } from "@/lib/queries/fpl-team";
import { FIELD_LEFT_PCT, FIELD_RIGHT_PCT, rowBottomPct } from "./fpl-pitch";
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
 * The rows' heights belong to the pitch (`rowBottomPct`), because its stripes
 * and its penalty area are drawn around them.
 */
const ROW_ORDER = ["GKP", "DEF", "MID", "FWD"] as const;

/* ── Row geometry ── all values are % of the pitch box's width ── */

/** A player's width from a 540px pitch up. Five of them fit at this size. */
const CARD = 17;
/** Below that, where names need the room. A row of five gets less: see `fit`. */
const CARD_NARROW = 19.5;
/** The closest two neighbours may sit. */
const GUTTER = 1.2;
/** Breathing room inside the touchline, so a plate never sits on the paint. */
const INSET = 0.5;

const ROW_LEFT = FIELD_LEFT_PCT + INSET;
const ROW_RIGHT = FIELD_RIGHT_PCT - INSET;
const ROW_SPAN = ROW_RIGHT - ROW_LEFT;
const ROW_CENTRE = (ROW_LEFT + ROW_RIGHT) / 2;

/**
 * Where the players in a row of `n` stand, and how wide they are.
 *
 * THE STEP IS THE LARGER OF TWO NUMBERS. `natural` is even spacing with
 * half-gaps at the touchlines, which looks right for one to four. `needed` is
 * the closest they may stand without touching, which is what a row of five
 * takes: it runs touchline to touchline, by design.
 */
function rowGeometry(
  count: number,
  card: number,
): { width: number; centres: number[] } {
  const n = Math.max(count, 1);
  // The widest they can be without touching each other or the paint.
  const fit = (ROW_SPAN - (n - 1) * GUTTER) / n;
  const width = Math.min(card, fit);
  const step = Math.max(100 / (n + 1), width + GUTTER);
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
  row,
  players,
  showPoints,
  selectable,
}: {
  /** 0 for the keeper, 3 for the forwards. */
  row: number;
  players: FplSquadPlayer[];
  showPoints: boolean;
  selectable: boolean;
}) {
  if (players.length === 0) return null;
  const wide = rowGeometry(players.length, CARD);
  const narrow = rowGeometry(players.length, CARD_NARROW);

  return (
    <>
      {players.map((p, i) => (
        <div
          key={p.fpl_element_id}
          // Both layouts are handed over as custom properties and the pitch's
          // own width picks one. An inline `left` could not be overridden by a
          // container query.
          className="absolute left-(--x) w-(--w) -translate-x-1/2 @max-[539px]:left-(--x-narrow) @max-[539px]:w-(--w-narrow)"
          style={
            {
              bottom: `${rowBottomPct(row)}%`,
              "--x": `${wide.centres[i]}%`,
              "--w": `${wide.width}%`,
              "--x-narrow": `${narrow.centres[i]}%`,
              "--w-narrow": `${narrow.width}%`,
            } as CSSProperties
          }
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
      {ROW_ORDER.map((position, row) => (
        <Row
          key={position}
          row={row}
          players={xi.filter((p) => p.position_short === position)}
          showPoints={showPoints}
          selectable={selectable}
        />
      ))}
    </>
  );
}

const SUB_ORDER = [
  { short: "1st", full: "First substitute" },
  { short: "2nd", full: "Second substitute" },
  { short: "3rd", full: "Third substitute" },
] as const;

/**
 * The four substitutes, in the order they would come on.
 *
 * Order is FPL's `position` (12–15) and is never re-sorted: it decides who
 * replaces a non-playing starter first, so sorting by anything of ours — points,
 * price, position — would throw away the only information the row carries
 * beyond the names.
 *
 * THE ORDER IS PRINTED BESIDE EACH HEAD, NOT OVER IT. It was once a pill across
 * the top of the photo, and was taken off for covering him (November 2026).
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
  // FPL always puts the reserve keeper first; checked anyway, so an odd payload
  // cannot label an outfield player "GK".
  const outfieldFrom = bench[0]?.position_short === "GKP" ? 1 : 0;

  return (
    <div className="flex h-full items-end justify-around px-[1.5%] pb-[1.8%]">
      {bench.map((p, i) => {
        const order =
          i < outfieldFrom
            ? { short: "GK", full: "Substitute goalkeeper" }
            : SUB_ORDER[i - outfieldFrom];
        return (
          <div
            key={p.fpl_element_id}
            className="relative w-[17%] @max-[539px]:w-[19.5%]"
          >
            {order && (
              // `pointer-events-none`: it lies over the card's own button.
              <span className="pointer-events-none absolute right-0 top-[10%] z-20 text-eyebrow text-greys-950/85 dark:text-greys-50/80 @max-[399px]:tracking-normal @max-[299px]:sr-only">
                <span aria-hidden="true">{order.short}</span>
                <span className="sr-only">{order.full}</span>
              </span>
            )}
            <Card player={p} showPoints={showPoints} selectable={selectable} />
          </div>
        );
      })}
    </div>
  );
}
