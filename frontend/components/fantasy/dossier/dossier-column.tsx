"use client";

import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import type { FplDossierSuggestion } from "../fpl-squad-signals";
import { useFplSelection } from "../replacements/selection-context";
import { FplDossierSuggestions } from "./dossier-suggestions";
import { FplPlayerDossierPanel } from "./player-dossier-panel";
import { FplPlayerDossierSheet } from "./player-dossier-sheet";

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
  suggestions,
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
  /**
   * What to open first while nothing is selected — see `dossierSuggestions`.
   * Worked out on the server; only ids and strings arrive here.
   */
  suggestions: FplDossierSuggestion[];
}) {
  const { selectedElementId } = useFplSelection();
  const selected = selectedElementId !== null;

  return (
    <>
      {/* ── At `lg` and above: exactly what this component has always done ──
          `hidden lg:contents` rather than `hidden lg:block`. `display: contents`
          removes this wrapper from the box tree entirely, so at `lg` the three
          children are direct children of the column exactly as they were
          before — which matters because the transfers panel carries its own
          `mt-4` and a real block wrapper would change nothing visually today
          but would quietly become a margin-collapsing boundary the first time
          somebody adds a margin here.

          THE DOSSIER PANEL JOINED THIS WRAPPER IN PHASE 3, on the same commit
          that mounted the sheet below. It was deliberately left visible on
          mobile through Phase 2 so that phase could ship without a build in
          which tapping a player showed nothing at all. */}
      <div className="hidden lg:contents">
        {/* Takes the dossier's place while nothing is selected, and steps
            aside the moment something is. */}
        <FplDossierSuggestions suggestions={suggestions} />
        <FplPlayerDossierPanel gameweek={gameweek} />
        {selected ? gameweekCompact : gameweekFull}
        {selected ? transfersCompact : transfersFull}
      </div>

      {/* ── Below `lg`: the same dossier as a bottom sheet ──
          NOT INSIDE THE `lg:hidden` DETAILS BELOW, AND NOT INSIDE THE WRAPPER
          ABOVE. The sheet portals into `document.body`, so no ancestor's
          `display` reaches it — hiding it with a class here would hide nothing.
          It decides for itself whether to open, off `useIsDesktop()`; see the
          docblock on that component for why that JS branch is the one the CSS
          rule cannot cover and why it costs nothing.

          MOUNTED HERE RATHER THAN IN page.tsx because this is where `gameweek`
          already is — the RESOLVED one, which the sheet needs for exactly the
          reason the panel does: it must describe the same week as the pitch.
          Being inside the page's Suspense boundary means a `?gw=` step
          remounts it, which costs a re-render and no request (the caches are
          above the boundary) and re-plays the open animation. */}
      <FplPlayerDossierSheet gameweek={gameweek} />

      {/* ── Below `lg`: collapsed, and below the pitch ──
          THE BRIEF IS "HEADER, THEN NOTHING BUT THE SQUAD", so neither panel
          may sit between the two. Deleting them is not the answer either — the
          gameweek panel is the manager's own score in context and the
          transfers panel is the only place a points hit is explained. Under
          the pitch, behind one disclosure, is where they cost nothing and
          remain findable.

          CLOSED BY DEFAULT. On this screen the squad is the answer; anyone who
          wants the breakdown is being deliberate about it. (§11.4 of
          FPL_MOBILE_TEAM_FLOW_PLAN.md records the alternative, which is to
          keep the compact gameweek strip always visible and put only the full
          panels in here.)

          THE `full` VARIANTS, NOT THE COMPACT PAIR. Compact exists to make
          room for the dossier IN A SHARED COLUMN; on a phone the dossier is a
          sheet over the page (Phase 3) and takes no column space at all, so
          there is nothing to make room for. The selection is not read here.

          It is a `<details>` rather than state so this stays free: no second
          source of truth for "is it open", and it survives the re-mount that
          any `?gw=` step puts this subtree through. */}
      <details className="group mt-4 lg:hidden">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 [&::-webkit-details-marker]:hidden">
          <span className="font-mono text-[12px] font-bold uppercase tracking-[1.5px] text-text-primary/70">
            Gameweek &amp; transfers
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-text-primary/40 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>

        {/* `mt-3` here and nothing on the gameweek panel, because the
            transfers panel below it brings its own `mt-4` — the same spacing
            rhythm the desktop column has. */}
        <div className="mt-3">
          {gameweekFull}
          {transfersFull}
        </div>
      </details>
    </>
  );
}
