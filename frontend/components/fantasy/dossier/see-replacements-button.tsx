"use client";

import { useFplSelection } from "../replacements/selection-context";

/**
 * The one control that loads the replacement table.
 *
 * WHAT IT IS FOR. Everything above it in this panel is free — assembled from a
 * single cached read the pitch had already warmed. The table below the chip
 * rail is not: it costs a squad merge and two band queries against a hundred
 * candidates. Most people opening a dossier are deciding whether to bother,
 * not committing, so the expensive half waits for an explicit act. This is it.
 *
 * IT IS IN FLOW AT THE END OF THE PANEL, NOT STICKY. A sticky footer pinning
 * this to the bottom of the column was the alternative and was rejected — the
 * collapsible sections above are what keep it reachable, and a floating
 * primary button over a stat sheet reads as an advert for itself.
 *
 * IT CARRIES `aria-controls="replacements"`, WHICH MOVED HERE FROM THE PLAYER
 * CARD. The card used to open the table and no longer does; this does. A
 * relationship declared on the wrong element is worse than none, because a
 * screen-reader user who follows it lands somewhere that has not changed.
 *
 * IT STAYS ENABLED AFTER BEING PRESSED, and that is deliberate rather than an
 * oversight. `requestReplacements` is idempotent, so a second press changes
 * nothing today — but the scroll behaviour (Phase 6 of
 * FPL_PLAYER_DOSSIER_PLAN.md) hangs off this button, and "take me back down to
 * the table" is the obvious thing to want from it once the table is open.
 * Disabling it now would mean re-enabling it a phase later for a reason nobody
 * would remember.
 */
export function FplSeeReplacementsButton({
  playerName,
}: {
  /** For the accessible label — "Salah" beats "this player". */
  playerName: string;
}) {
  const { replacementsRequested, requestReplacements } = useFplSelection();

  return (
    <div className="border-t border-text-primary/[0.06] px-4 py-3">
      <button
        type="button"
        onClick={requestReplacements}
        aria-controls="replacements"
        aria-expanded={replacementsRequested}
        aria-label={
          replacementsRequested
            ? `Replacements for ${playerName} are listed below`
            : `See transfer replacements for ${playerName}`
        }
        className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border px-4 py-2.5 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none ${
          replacementsRequested
            ? // Quieter once the table exists: it is no longer the thing to do
              // next, it is a way back to something already on the page.
              "border-text-primary/[0.08] text-text-primary/50 hover:border-text-primary/[0.14] hover:text-text-primary/80"
            : "border-accent/30 bg-accent/[0.08] text-accent hover:bg-accent/[0.14]"
        }`}
      >
        {replacementsRequested ? "Replacements below" : "See transfer replacements"}
        <span aria-hidden="true">↓</span>
      </button>
    </div>
  );
}
