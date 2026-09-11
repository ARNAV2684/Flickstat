import type { FplSquadPlayer } from "@/lib/queries/fpl-team";
import { FIELD_BOTTOM_PCT, FIELD_TOP_PCT } from "./fpl-pitch";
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
 * `(i + 1) / (n + 1)` spaces n cards evenly with half-gaps at the touchlines:
 * two at 33/67, three at 25/50/75, five at 17/33/50/67/83.
 *
 * ROWS ARE PLACED WITHIN THE FIELD, NOT THE BOX. The pitch component's box now
 * includes the bench band underneath the grass, so a row at "80% of the box"
 * would stand in the dugout. FIELD_TOP_PCT/FIELD_BOTTOM_PCT come from the
 * pitch itself, and the fractions below are of the FIELD — which means the
 * band can change height without dragging the eleven down with it.
 */

/** Fractions of the field's height, goal line (0) to halfway (1). */
const ROW_DEPTH: Record<string, number> = {
  GKP: 0.07,
  DEF: 0.31,
  MID: 0.57,
  FWD: 0.83,
};

const ROW_ORDER = ["GKP", "DEF", "MID", "FWD"] as const;

/** A row's vertical centre as a percentage of the whole pitch box. */
function rowTop(position: string): number {
  const depth = ROW_DEPTH[position] ?? 0.5;
  return FIELD_TOP_PCT + (FIELD_BOTTOM_PCT - FIELD_TOP_PCT) * depth;
}

/**
 * Card width as a share of the pitch, by how many share the row.
 *
 * Not a constant: five defenders across need a narrower card than a lone
 * striker, and using the five-across width for every row leaves a 3-4-3 front
 * line looking like an afterthought. Capped at 19% so a single forward does not
 * balloon into a poster.
 */
function cardWidth(count: number): string {
  const share = 92 / Math.max(count, 1);
  return `${Math.min(share, 19)}%`;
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
  const width = cardWidth(players.length);

  return (
    <>
      {players.map((p, i) => (
        <div
          key={p.fpl_element_id}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${((i + 1) / (players.length + 1)) * 100}%`,
            top: `${top}%`,
            width,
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
  return (
    <div className="flex h-full items-center justify-around gap-[1%] px-[2%]">
      {bench.map((p) => (
        <div key={p.fpl_element_id} className="flex w-[21%] flex-col items-center gap-[0.35em]">
          <span className="font-mono text-[clamp(6px,1.4cqw,9.5px)] font-bold uppercase tracking-[0.12em] text-text-primary/35">
            {p.position_short}
          </span>
          <Card player={p} showPoints={showPoints} selectable={selectable} />
        </div>
      ))}
    </div>
  );
}
