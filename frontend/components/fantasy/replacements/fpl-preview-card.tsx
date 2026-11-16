"use client";

import type { CSSProperties } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { FplFixturePill } from "../fpl-fixture-pill";
import { CLUB_WASH, rgbTriple } from "../fpl-player-card";
import { FplPlayerPhoto } from "../fpl-player-photo";

/**
 * A candidate drawn in the selected player's slot on the pitch — "what would
 * this look like" — while he is being compared or hovered in the rail.
 *
 * THE SAME CARD, SAID TO BE A PREVIEW THREE WAYS: a dashed ring, a "Preview"
 * band where the points would be, and no captain or flag badges (neither
 * belongs to him yet). Dashed is the cue that survives greyscale; the words
 * are the cue that survives everything.
 *
 * IT OVERLAYS THE REAL CARD RATHER THAN REPLACING IT. `FplCardSelect` keeps the
 * real card in the flow, invisible, and lays this one exactly over it — so the
 * slot cannot change size by a pixel and the pitch never reflows mid-hover.
 *
 * Same root font size and `em` geometry as `FplPlayerCard`, and its club wash
 * comes from the same two exports, so the preview cannot drift from the card.
 */
export function FplPreviewCard({ candidate }: { candidate: FplCandidate }) {
  const club = rgbTriple(
    candidate.team_colour && lightenIfVisible(candidate.team_colour),
  );

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 overflow-hidden rounded-[0.55em] border-2 border-dashed border-result-win bg-bg-card dark:bg-greys-800 text-[clamp(7px,1.9cqw,12.5px)] shadow-sm animate-fade-in motion-reduce:animate-none ${club ? CLUB_WASH : ""}`}
      style={club ? ({ "--fpl-club": club } as CSSProperties) : undefined}
    >
      {club && (
        <div
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            background:
              "linear-gradient(to bottom, rgb(var(--fpl-club) / var(--fpl-club-a1)) 0%, rgb(var(--fpl-club) / var(--fpl-club-a2)) 48%, transparent 82%)",
          }}
        />
      )}

      <div className="relative z-10 flex h-full flex-col">
        <div
          className={`relative flex aspect-5/4 w-full items-end justify-center overflow-hidden ${
            club ? "" : "bg-text-primary/[0.05]"
          }`}
        >
          <FplPlayerPhoto
            fplCode={candidate.fpl_code}
            ourPhotoUrl={candidate.photo_url}
            positionShort={candidate.position_short}
          />
          {/* His price where the armband would sit — the number the swap is
              about. Fixed px like the card's badges, so it never drops under
              12px at the pitch's floor. */}
          <span className="absolute left-[0.35em] top-[0.35em] z-10 inline-flex h-5 items-center rounded-full bg-bg-primary/85 px-1.5 font-mono text-[12px] font-bold leading-none tabular-nums text-text-primary">
            £{candidate.price.toFixed(1)}
          </span>
          {/* ON THE PHOTO, NOT A BAND OF ITS OWN. The real card under this one
              may or may not carry a points band, and an extra row here would
              push the fixtures out of a card that has none. */}
          <span className="absolute inset-x-0 bottom-0 z-10 bg-result-win py-[0.3em] text-center font-mono text-[0.85em] font-black uppercase leading-none tracking-[0.08em] text-greys-950">
            Preview
          </span>
        </div>

        <div className="truncate px-[0.4em] py-[0.45em] text-center font-semibold leading-none text-text-primary/85">
          {candidate.web_name}
        </div>

        {/* Pinned to the bottom, where the real card's strip sits whether or
            not it has a points band above it. */}
        <div className="mt-auto">
          <FplFixturePill fixtures={candidate.fixtures} />
        </div>
      </div>
    </div>
  );
}
