"use client";

import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { OverlayPanel } from "@/components/ui/overlay-panel";
import { useIsDesktop } from "@/components/ui/use-media-query";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { FplH2hCard } from "./fpl-h2h-card";
import { HEAD_TO_HEAD_KEYS } from "./head-to-head";
import { FplStatColumns } from "./stat-columns";
import { useCompareWalk } from "./use-compare-walk";

/**
 * The head-to-head on a phone: a third layer over the dossier sheet (layer 0)
 * and the replacements drawer (layer 1).
 *
 * OPENED BY THE SAME STATE AS THE DESKTOP COMPARISON — `compare` in the
 * selection context — from either a "Suggested in" avatar in the sheet or a
 * row of the drawer's list. Closing clears it, and the layer
 * underneath (sheet or drawer) is exactly where the reader left it.
 *
 * EVERY OTHER STAT IS UNDER THE CARD. The drawer's table has them too, one
 * player to a row; here his are beside your player's.
 *
 * NO PITCH PREVIEW HERE. The pitch is behind two panels on a phone, so a
 * preview of him in the slot would be a change nobody can see; the card says
 * everything the preview would.
 *
 * A JS BRANCH ON `useIsDesktop`, for the reason the sheet and the drawer give:
 * it portals to `document.body`, so no ancestor's `lg:hidden` reaches it. On a
 * desktop the rail and the workspace draw the comparison instead.
 *
 * Mounted beside `FplReplacementsSection`, inside its Suspense boundary
 * (it reads `?gw=`), and outside the squad's — a `?gw=` step must not unmount
 * a layer the reader has open.
 */
export function FplMobileCompare() {
  const { ok, compare, setCompare, outgoing, next, position } =
    useCompareWalk();
  const isDesktop = useIsDesktop();

  // The last candidate shown, so the card stays drawn while the panel slides
  // out after `compare` is cleared. Adjusted during render — the same pattern
  // `OverlayPanel` uses for its own `open` prop.
  const [shown, setShown] = useState<FplCandidate | null>(compare);
  if (compare !== null && compare !== shown) setShown(compare);

  const open =
    isDesktop === false && compare !== null && ok !== null && outgoing !== null;

  return (
    <OverlayPanel
      open={open}
      onClose={() => setCompare(null)}
      side="bottom"
      layer={2}
      height="90dvh"
      label={
        shown && outgoing
          ? `${outgoing.web_name} against ${shown.web_name}`
          : "Head to head"
      }
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-text-primary/[0.08] px-3 py-2.5">
        <button
          type="button"
          onClick={() => setCompare(null)}
          aria-label="Back"
          className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-primary/60 transition-colors duration-150 hover:bg-text-primary/[0.06] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <div className="min-w-0">
          <h2 className="truncate text-label-medium text-text-primary">
            Head to head
          </h2>
          {shown && outgoing && (
            <p className="mt-0.5 truncate text-stat-xs text-text-primary/55">
              {outgoing.web_name} vs {shown.web_name}
            </p>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-4 pt-3">
        {shown && outgoing && ok && (
          <>
            <FplH2hCard
              outgoing={outgoing}
              candidate={shown}
              budget={ok.budget}
              onNext={next ? () => setCompare(next) : undefined}
              position={position}
            />
            <div className="@container px-4 pt-3">
              <FplStatColumns
                outgoing={outgoing}
                candidate={shown}
                omit={HEAD_TO_HEAD_KEYS}
              />
            </div>
          </>
        )}
      </div>
    </OverlayPanel>
  );
}
