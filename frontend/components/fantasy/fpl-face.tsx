import type { ReactNode } from "react";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { FplPlayerPhoto } from "./fpl-player-photo";

/**
 * A player's face in a circle, with room for a small badge on its edge.
 *
 * CROPPED TO THE FACE SO IT DOES NOT ECHO THE PITCH. The pitch shows head and
 * shoulders; the same framing at 44px beside it reads as a sixteenth card.
 * Scaled up from the top it becomes a portrait instead, which is what every
 * list on this page uses: "Worth a look first" in the rail and the flagged
 * starters in the left column.
 *
 * Decorative: the name is always beside it.
 */
export function FplFace({
  fplCode,
  photoUrl,
  positionShort,
  teamColour,
  size = "size-11",
  children,
}: {
  fplCode: number;
  photoUrl: string | null;
  positionShort: string;
  /** Raw club hex. Lifted for the dark surface here. */
  teamColour: string | null;
  /** A Tailwind size class. */
  size?: string;
  /** The badge, positioned by the caller. */
  children?: ReactNode;
}) {
  const colour = teamColour ? lightenIfVisible(teamColour) : null;
  return (
    <span aria-hidden="true" className="relative shrink-0">
      <span
        className={`relative block overflow-hidden rounded-full bg-text-primary/[0.06] text-body-medium ring-1 ring-text-primary/[0.1] ${size}`}
        style={
          colour
            ? { background: `linear-gradient(180deg, ${colour}66, ${colour}1a)` }
            : undefined
        }
      >
        {/* The face crop. `fill` images size to this box, so scaling the box
            from just above the head zooms in on the face; the circle above
            clips the shoulders away. */}
        <span className="absolute inset-0 origin-[50%_12%] scale-[1.45]">
          <FplPlayerPhoto
            fplCode={fplCode}
            ourPhotoUrl={photoUrl}
            positionShort={positionShort}
          />
        </span>
      </span>
      {children}
    </span>
  );
}
