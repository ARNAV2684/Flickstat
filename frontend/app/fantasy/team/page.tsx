import type { Metadata } from "next";
import { FplPitch } from "@/components/fantasy/fpl-pitch";

/**
 * PHASE 4 SHELL. The regions and the width policy are real; what fills them is
 * not. Phases 5 and 6 replace the placeholders with the summary bar, the squad
 * and the chip rail, and add the four data states — see FPL_TEAM_PAGE_PLAN.md.
 *
 * The layout above this sets the page width (`app/fantasy/team/layout.tsx`).
 * This file's job is the arrangement inside it.
 *
 * THE PITCH GETS ITS OWN CAP, SEPARATE FROM THE PAGE'S. Running a 400:600
 * portrait out to 1800px would make it two-and-a-half thousand pixels tall and
 * push the bench and chips far below the fold — the page would be "full width"
 * and less usable than the container it left. So the pitch is capped near
 * 620px and centred, and the width the page gained goes to the columns beside
 * it. That is the point of widening: not a bigger pitch, but room for the
 * pitch and its context to sit side by side instead of stacked.
 *
 * `items-start` on the grid, so the flanking columns hang from the top rather
 * than centring themselves against a very tall pitch.
 *
 * noindex: this is one user's private team. There is nothing here to rank, and
 * an indexed page that renders differently for every visitor is worse than no
 * page. `proxy.ts` already gates the route on a session, so a crawler would
 * only ever see the sign-in redirect anyway.
 */
export const metadata: Metadata = {
  title: "Your team | FlickStat Fantasy",
  robots: { index: false },
};

/** Phase 4 scaffolding. Deleted as each region gets its real component. */
function Placeholder({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div
      className={`flex items-center justify-center rounded-[14px] border border-dashed border-text-primary/[0.12] bg-text-primary/[0.015] p-6 ${className}`}
    >
      <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/30">
        {label}
      </span>
    </div>
  );
}

export default function FantasyTeamPage() {
  return (
    <div className="py-6 md:py-8">
      {/* Manager summary — full width, above everything. Phase 5. */}
      <Placeholder label="Manager summary" className="mb-4 h-24 md:mb-6" />

      {/* Pitch, with a column either side on desktop. Below lg the flanks drop
          away and the pitch takes the full column. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_minmax(0,620px)_1fr] lg:gap-6">
        <Placeholder label="Left column" className="hidden min-h-60 lg:flex" />

        {/* THE PITCH IS CAPPED BY HEIGHT, NOT BY WIDTH — because it is a 2:3
            portrait, so width is what makes it tall. A flat 620px cap looked
            reasonable and rendered 930px tall: on a 1080p screen the pitch
            alone filled the fold and the bench and chips were both below it.

            `(100dvh − 13rem) × 2/3` is the width whose derived height fits
            what is left after the header, the summary bar and the gaps, and
            the 560px cap stops it growing absurd on a tall monitor. dvh, not
            vh, so a mobile browser's collapsing toolbar does not overstate
            the room available. */}
        <div className="mx-auto w-full max-w-[560px] lg:max-w-[min(560px,calc((100dvh-13rem)*2/3))]">
          <FplPitch />
          {/* Bench sits under the pitch, matching FPL's own arrangement. */}
          <Placeholder label="Bench" className="mt-4 h-28" />
        </div>

        <Placeholder label="Right column" className="hidden min-h-60 lg:flex" />
      </div>

      {/* Chips — full width, below the pitch. Phase 5. */}
      <Placeholder label="Chips" className="mt-4 h-24 md:mt-6" />
    </div>
  );
}
