"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { useIsDesktop } from "@/components/ui/use-media-query";
import { parseGameweek } from "@/lib/utils/fpl-replacements";
import { FplReplacementWorkspace } from "../workspace/fpl-replacement-workspace";
import { useAffordableBand } from "./affordable-cache";
import { FplReplacementsDrawer } from "./replacements-drawer";
import { useFplSelection } from "./selection-context";

/**
 * The full replacement list on a PHONE: the drawer the dossier sheet's
 * "See all replacement options" opens.
 *
 * ON A DESKTOP THIS RENDERS NOTHING. From `lg` up the full list is the
 * replacements workspace (`workspace/`), opened from the player rail in place
 * of the team view.
 *
 * THE DRAWER'S BODY IS THE WORKSPACE'S OWN RIGHT PANE (`variant="drawer"`):
 * search, lenses, club, stretch and one table. Before Phase 5 of the revamp
 * it held two thirty-column tables ("Can afford now" and "Needs £x more") and
 * this file fetched and cached both bands itself. Now there is one list, the
 * lenses cut it to at most seven columns, and the data comes from the same
 * shared caches the desktop reads — the affordable band from
 * `affordable-cache` (often already loaded by the time the sheet's button is
 * pressed), the stretch band from the workspace's `useStretchBand`.
 *
 * GATED ON `replacementsRequested`, which only the sheet's button sets and
 * every new selection clears — so the drawer can never outlive the player it
 * describes.
 *
 * MOUNTED OUTSIDE THE SQUAD'S SUSPENSE BOUNDARY, in its own (it reads `?gw=`).
 * Inside the squad's, a `?gw=` step would unmount an open drawer.
 */
export function FplReplacementsSection() {
  const { selectedElementId, replacementsRequested, replacementsRequestId } =
    useFplSelection();
  const searchParams = useSearchParams();
  const isDesktop = useIsDesktop();
  const gameweek = parseGameweek(searchParams.get("gw"));

  // ── Whether the drawer is showing ──
  //
  // DERIVED FROM THE REQUEST ID RATHER THAN HELD AS A BOOLEAN. Dismissing the
  // drawer must not reset `replacementsRequested` (the rows stay cached, so a
  // second press should reopen a populated list), and a plain `open` boolean
  // cannot tell "dismissed" from "asked again" — the second press does not
  // change it. The id does, so recording WHICH request was dismissed answers
  // both. `toggle` sets the id back to 0 on a new selection, which closes this
  // without anything here watching for it.
  const [closedFor, setClosedFor] = useState(0);
  const closeDrawer = useCallback(
    () => setClosedFor(replacementsRequestId),
    [replacementsRequestId],
  );

  const active =
    selectedElementId !== null && replacementsRequested && isDesktop === false;
  // Only for the drawer's header (who, and the budget). Shared with the sheet
  // and the workspace pane, so it costs no request of its own.
  const band = useAffordableBand(active ? selectedElementId : null, gameweek);

  // `isDesktop !== false`: the not-yet-known first render draws nothing
  // rather than guessing — and nothing here renders before a tap anyway.
  if (!active) return null;

  return (
    <FplReplacementsDrawer
      open={replacementsRequestId > 0 && closedFor !== replacementsRequestId}
      onClose={closeDrawer}
      replacements={band !== null && band.state === "ok" ? band.data : null}
    >
      {/* THE ID LIVES ON THE DRAWER'S BODY, so the sheet button's
          `aria-controls="replacements"` resolves to something on screen. */}
      <div id="replacements" className="pt-3">
        <FplReplacementWorkspace variant="drawer" />
      </div>
    </FplReplacementsDrawer>
  );
}
