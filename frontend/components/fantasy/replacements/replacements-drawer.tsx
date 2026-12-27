"use client";

import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { OverlayPanel } from "@/components/ui/overlay-panel";
import type { FplAffordableReplacements } from "@/lib/queries/fpl-team";

/**
 * The replacement list, as a drawer over the squad — Act 3 of the mobile
 * flow.
 *
 * ITS BODY IS THE DESKTOP WORKSPACE'S LIST AS A TABLE: the same toolbar and the
 * same players, with every stat swiping sideways past their names
 * (`replacement-table.tsx`). Choosing one opens the compare layer over this.
 *
 * WHAT THIS FILE OWNS IS CHROME:
 *
 *   · a sticky header with a way back, because a full-height drawer with no
 *     visible exit is the one thing people report as "stuck"
 *   · the BUDGET, pinned there so it survives every scroll position — it is
 *     the number that makes the list underneath mean anything
 *
 * CLOSING RETURNS TO THE SHEET, WHICH IS STILL OPEN UNDERNEATH. That is the
 * whole reason the sheet does not unmount when this opens, and the reason this
 * is `layer={1}` — see §5.1. Closing does NOT clear `replacementsRequested`:
 * the rows stay in `FplReplacementsSection`'s state, so pressing the sheet's
 * button again re-opens this with the list already populated.
 *
 * IT DOES NOT FETCH. The body arrives as `children` and reads the shared
 * caches itself; the header is handed the affordable result it shows.
 */
export function FplReplacementsDrawer({
  open,
  onClose,
  replacements,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /**
   * The affordable band's result, or null while it is still in flight or the
   * read failed. The header degrades to just "Replacements" rather than
   * holding the drawer shut until it arrives — the skeleton underneath is
   * already saying that something is coming.
   */
  replacements: FplAffordableReplacements | null;
  children: ReactNode;
}) {
  const outgoing = replacements?.outgoing ?? null;
  const name = outgoing
    ? (outgoing.player_name ?? outgoing.web_name)
    : null;

  return (
    <OverlayPanel
      open={open}
      onClose={onClose}
      side="right"
      // ABOVE THE SHEET, NOT INSTEAD OF IT. The sheet stays mounted at layer 0
      // and goes `inert` while this is on top.
      layer={1}
      label={name ? `Replacements for ${name}` : "Replacements"}
      // FULL WIDTH ON A PHONE. This was `94vw`, to leave a sliver of dimmed
      // squad down the left edge so the drawer read as being *over* the team
      // rather than as a new page. On a real handset that sliver is not a
      // signal, it is a margin, and a row needs all the width there is.
      // Reverted on the author's report, 2026-09-14.
      //
      // The cap still bites above ~560px — a tablet in portrait gets a panel,
      // not a full-screen takeover — which is why this is `min()` and not
      // `100vw`.
      width="min(560px, 100vw)"
      // The rounded left edge goes with the sliver. A radius at the exact edge
      // of the screen reads as a rendering fault rather than as a corner, so it
      // only applies at the widths where there is something to its left. The
      // 560px here is the cap above, and the two must agree.
      className="rounded-l-[18px] max-[560px]:rounded-l-none"
    >
      {/* ── Header ──
          `shrink-0` so it stays put while the body below scrolls. Not
          `position: sticky`: the panel is a flex column and the body is the
          only thing that scrolls, which is simpler and cannot overlap. */}
      <header className="shrink-0 border-b border-text-primary/[0.08] px-3 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to player"
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-primary/55 transition-colors duration-150 hover:bg-text-primary/[0.06] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-title-xs text-text-primary">
              Replacements
            </h2>
            {outgoing && (
              <p className="mt-0.5 truncate text-eyebrow text-text-primary/40">
                {outgoing.position_short} · for {outgoing.web_name}
              </p>
            )}
          </div>

          {replacements && (
            // THE NUMBER THE WHOLE LIST IS RELATIVE TO. Right-aligned in the
            // header rather than in the body, so it survives every scroll
            // position the reader ends up in.
            <div className="shrink-0 text-right">
              <p className="text-eyebrow text-text-primary/35">
                Budget
              </p>
              <p className="text-stat-small text-text-primary">
                £{replacements.budget.toFixed(1)}m
              </p>
            </div>
          )}
        </div>

        {/* No filters up here: the list's own toolbar holds all of them. */}
      </header>

      {/* ── Body ──
          ONE SCROLLER FOR BOTH DIRECTIONS. The table's header sticks to the top
          of it and the names to its left, which only works if nothing in
          between scrolls. The body has no side padding, so the table reaches
          both edges; whatever sits around the table brings its own.

          `relative` HOLDS THE SCREEN-READER TEXT IN. It is absolutely
          positioned, so without this it belongs to the panel, which then counts
          as five screens wide and can be pushed sideways. */}
      <div
        data-table-scroller
        className="@container relative flex-1 overflow-auto overscroll-contain pb-4"
      >
        {children}
      </div>
    </OverlayPanel>
  );
}
