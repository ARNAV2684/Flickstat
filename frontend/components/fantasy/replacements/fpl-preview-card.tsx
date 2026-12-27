"use client";

import type { FplCandidate } from "@/lib/queries/fpl-team";
import {
  FplPitchFigure,
  FplPitchPlate,
  FplPlateCell,
  FplPlateFixtures,
} from "../fpl-pitch-player";
import sizing from "../pitch-type.module.css";

/**
 * A candidate drawn in the selected player's slot on the pitch — "what would
 * this look like" — while he is being compared or hovered in the rail.
 *
 * THE SAME CARD, SAID TO BE A PREVIEW THREE WAYS: a dashed outline, a
 * "Preview" band across his chest, and no captain or flag badges (neither
 * belongs to him yet). Dashed is the cue that survives greyscale; the words
 * are the cue that survives everything.
 *
 * IT OVERLAYS THE REAL CARD RATHER THAN REPLACING IT. `FplCardSelect` keeps the
 * real card in the flow, invisible, and lays this one exactly over it — so the
 * slot cannot change size by a pixel and the pitch never reflows mid-hover.
 * Both are built from `fpl-pitch-player.tsx`, so they cannot drift apart.
 *
 * HIS PRICE TAKES THE FIRST CELL, where the real card has a score: he has not
 * scored anything for this manager, and the price is what the swap is about.
 */
export function FplPreviewCard({ candidate }: { candidate: FplCandidate }) {
  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 ${sizing.card} animate-fade-in motion-reduce:animate-none!`}
    >
      <FplPitchFigure
        fplCode={candidate.fpl_code}
        photoUrl={candidate.photo_url}
        positionShort={candidate.position_short}
        badgeUrl={candidate.badge_url}
      >
        <span
          className={`absolute inset-x-0 bottom-0 z-10 rounded-t-[0.5em] bg-result-win py-[0.3em] text-center text-eyebrow text-greys-950 ${sizing.previewLabel}`}
        >
          Preview
        </span>
      </FplPitchFigure>

      {/* An outline, not a border: a border would make the plate taller than
          the one it covers. */}
      <FplPitchPlate
        name={candidate.web_name}
        className="outline-2 outline-dashed outline-result-win"
      >
        <FplPlateCell
          className={`flex-[1.6] text-stat-xs font-bold text-greys-950 dark:text-greys-50 ${sizing.cell}`}
        >
          £{candidate.price.toFixed(1)}
        </FplPlateCell>
        <FplPlateFixtures fixtures={candidate.fixtures.slice(0, 2)} offset={1} />
      </FplPitchPlate>
    </div>
  );
}
