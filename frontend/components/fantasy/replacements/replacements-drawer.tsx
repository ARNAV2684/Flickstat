"use client";

import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { OverlayPanel } from "@/components/ui/overlay-panel";
import type { FplAffordableReplacements } from "@/lib/queries/fpl-team";

/**
 * The replacement tables, as a drawer over the squad — Act 3 of the mobile
 * flow.
 *
 * ITS BODY IS THE DESKTOP WORKSPACE'S RIGHT PANE (`variant="drawer"`), since
 * Phase 5 of the revamp: search, lenses, club and stretch in one toolbar, and
 * one table where over-budget players sort into the last group. The lenses
 * are what answer the old complaint about this drawer — thirty columns on a
 * 390px screen — by showing at most seven at a time ("All" keeps the rest).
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
 * button again re-opens this with the table already populated.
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
      // signal, it is a margin: the table inside is thirty columns wide and
      // every pixel spent on backdrop is a pixel of data the reader has to
      // scroll for. Reverted on the author's report, 2026-09-14.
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
            <h2 className="truncate text-[15px] font-semibold leading-tight text-text-primary">
              Replacements
            </h2>
            {outgoing && (
              <p className="mt-0.5 truncate font-mono text-[11px] font-bold uppercase tracking-[1px] text-text-primary/40">
                {outgoing.position_short} · for {outgoing.web_name}
              </p>
            )}
          </div>

          {replacements && (
            // THE NUMBER THE WHOLE LIST IS RELATIVE TO. Right-aligned in the
            // header rather than in the body, so it survives every scroll
            // position the reader ends up in.
            <div className="shrink-0 text-right">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[1px] text-text-primary/35">
                Budget
              </p>
              <p className="font-mono text-[15px] font-bold leading-tight tabular-nums text-text-primary">
                £{replacements.budget.toFixed(1)}m
              </p>
            </div>
          )}
        </div>

        {/* NO REACH CONTROL UP HERE ANY MORE. The body is the workspace's
            right pane, whose toolbar carries the stretch control (with Exact)
            beside search, lens and club — one place for every filter. */}
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
        {children}
      </div>
    </OverlayPanel>
  );
}
