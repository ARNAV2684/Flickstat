"use client";

import type { ReactNode } from "react";
import { useFplSelection } from "../replacements/selection-context";
import { FplPlayerDossierPanel } from "./player-dossier-panel";

/**
 * The right-hand column, which now has to change shape on a click.
 *
 * WHAT THIS SOLVES. Selecting a player must (a) open the dossier at the top of
 * the column and (b) collapse the gameweek panel so the transfers panel moves
 * up behind it. Both depend on the selection, which is CLIENT state — and the
 * column's other two occupants are server components that need the whole
 * `FplSquad`. One of those facts has to give, and this component is the seam.
 *
 * BOTH GAMEWEEK VARIANTS ARE RENDERED ON THE SERVER AND PASSED IN AS PROPS.
 * This is the same trick `FplCardSelect` uses on the pitch: a client component
 * may render server-rendered children handed to it as props, so the squad
 * never crosses into the client bundle and this file costs a few hundred bytes
 * rather than moving the panels over.
 *
 * WHY BOTH, RATHER THAN A FLAG. Passing `variant` down would mean passing the
 * squad down, which means the panels become client components, which means the
 * squad is serialised into the payload — fifteen players with fixtures and
 * trend series — to decide the height of one box. Rendering the panel twice on
 * the server and discarding one is a handful of extra markup and no extra
 * request. The gameweek panel is six rows; this is the cheap side of the
 * trade by a wide margin.
 *
 * THE DOSSIER PANEL IS IMPORTED DIRECTLY rather than passed in, because it is
 * already a client component and has nothing it needs from the server except
 * the gameweek number.
 */
export function FplDossierColumn({
  gameweek,
  gameweekFull,
  gameweekCompact,
  transfersFull,
  transfersCompact,
}: {
  /**
   * `squad.gameweek.id` — the RESOLVED gameweek, not the raw `?gw=`. The
   * dossier must describe the same week as the pitch beside it. See the
   * docblock on `FplPlayerDossierPanel`.
   */
  gameweek: number;
  gameweekFull: ReactNode;
  gameweekCompact: ReactNode;
  /**
   * BOTH PANELS COLLAPSE TOGETHER, and they have to. The dossier is tall, and
   * collapsing only the gameweek numbers while a fifteen-move Wildcard list
   * stayed open below it would free a few rows and then spend far more. One
   * selection, one state: either the column belongs to the squad or it belongs
   * to the player.
   */
  transfersFull: ReactNode;
  transfersCompact: ReactNode;
}) {
  const { selectedElementId } = useFplSelection();
  const selected = selectedElementId !== null;

  return (
    <>
      <FplPlayerDossierPanel gameweek={gameweek} />
      {selected ? gameweekCompact : gameweekFull}
      {selected ? transfersCompact : transfersFull}
    </>
  );
}
