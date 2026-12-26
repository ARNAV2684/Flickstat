import type { ReactNode } from "react";
import type { FplPillFixture } from "@/lib/utils/fpl-fixtures";
import { describeFixture, fixtureLabel } from "./fpl-fixture-pill";
import { FplPlayerPhoto } from "./fpl-player-photo";
import sizing from "./pitch-type.module.css";

/**
 * The two halves of a player on the pitch: a cut-out standing on the grass
 * (`FplPitchFigure`) and the solid plate under him (`FplPitchPlate`).
 *
 * SHARED SO THEY CANNOT DRIFT. The real card (`fpl-player-card.tsx`) and the
 * replacement preview laid exactly over it (`replacements/fpl-preview-card.tsx`)
 * are both built from these, so a preview is always the size of the card it
 * covers.
 *
 * NO CARD BEHIND THE PHOTO. It used to sit in a box washed with the club's
 * colour, and the colour did not identify the club: the four white-shirted
 * clubs all came out grey, and Arsenal, Bournemouth and Liverpool the same
 * red. The shirt itself is visible now and the crest settles it.
 *
 * NO HOOKS, NO STATE: these render on the server for the squad and in the
 * browser for the preview.
 */

export function FplPitchFigure({
  fplCode,
  photoUrl,
  positionShort,
  badgeUrl,
  muted = false,
  children,
}: {
  fplCode: number;
  photoUrl: string | null;
  positionShort: string;
  badgeUrl: string | null;
  /** The bench: slightly drained, so the eleven lead. */
  muted?: boolean;
  /** Chips at the player's shoulders, positioned by `FplPitchChip`. */
  children?: ReactNode;
}) {
  return (
    <div className="relative aspect-[1/0.66] w-full overflow-hidden @max-[539px]:aspect-[1/0.59]">
      <div
        className={`absolute inset-0 drop-shadow-[0_2px_3px_rgba(0,0,0,0.35)] ${
          muted ? "brightness-90 saturate-[0.7]" : ""
        }`}
      >
        <FplPlayerPhoto
          fplCode={fplCode}
          ourPhotoUrl={photoUrl}
          positionShort={positionShort}
          // No photo from either source: his position on a disc, standing where
          // he would. Bare text would be lost on the grass.
          fallback={
            <span
              className={`absolute bottom-[8%] left-1/2 flex aspect-square h-[72%] -translate-x-1/2 items-center justify-center rounded-full bg-greys-950/45 text-stat-xs text-greys-50 ${sizing.position}`}
            >
              {positionShort}
            </span>
          }
        />
      </div>

      {badgeUrl && (
        // At most fifteen tiny, already-cached badges; next/image would add an
        // optimizer request for each. Same choice as the replacement table.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={badgeUrl}
          alt=""
          // The white keyline is what keeps a dark crest (Liverpool, Spurs)
          // visible on the dark turf.
          className="absolute left-0 top-[14%] aspect-square w-[19%] object-contain drop-shadow-[0_0_0.5px_white] dark:[filter:drop-shadow(0_0_0.6px_white)_drop-shadow(0_0_0.6px_white)]"
        />
      )}

      {children}
    </div>
  );
}

/**
 * A small label at the player's shoulder: the armband on the left, where an
 * armband is worn, and his fitness on the right. Never over his face.
 */
export function FplPitchChip({
  side,
  label,
  title,
  className,
  children,
}: {
  side: "left" | "right";
  /** Said in full, since "C" and "75%" are not sentences. */
  label: string;
  title: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <span
      title={title}
      aria-label={label}
      className={`absolute bottom-[0.3em] z-10 inline-flex h-[1.45em] min-w-[1.45em] items-center justify-center rounded-[0.3em] px-[0.35em] text-stat-xs font-bold text-greys-950 ${
        side === "left" ? "left-0" : "right-0"
      } ${sizing.chip} ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * The plate: his name, then one row of cells.
 *
 * SOLID ON PURPOSE. The old card was 80% opaque and the pitch markings showed
 * through the text.
 */
export function FplPitchPlate({
  name,
  nameClassName = "text-greys-950 dark:text-greys-50",
  className = "",
  children,
}: {
  name: string;
  /** The flag's fill, when he has one. */
  nameClassName?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-[0.5em] bg-greys-50 shadow-[0_3px_8px_rgba(0,0,0,0.28)] dark:bg-greys-900 ${className}`}
    >
      <div
        className={`truncate px-[0.1em] text-center text-label-small ${sizing.name} ${nameClassName}`}
      >
        {name}
      </div>
      <div className="flex h-[1.75em] border-t border-greys-950/[0.08] dark:border-greys-50/[0.09]">
        {children}
      </div>
    </div>
  );
}

const CELL =
  "flex min-w-0 items-center justify-center border-l border-greys-50 first:border-l-0 dark:border-greys-900";

/** One cell of the plate's row, for a figure rather than a fixture. */
export function FplPlateCell({
  title,
  className = "",
  children,
}: {
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span title={title} className={`${CELL} ${className}`}>
      {children}
    </span>
  );
}

/**
 * FPL's 1–5 difficulty as a fill for the plate: easy, medium, hard, hardest.
 *
 * THE SAME FOUR STEPS AS `difficultyStyle`, mixed stronger because these sit on
 * an opaque plate surrounded by green, where a 20% wash reads as nothing.
 *
 * MEDIUM IS GREY SO AMBER MEANS ONE THING. Amber on this pitch is a doubtful
 * player; when an ordinary fixture was amber too, most of the squad looked like
 * it needed attention. Exported for `FplPitchLegend`.
 */
export function plateDifficulty(difficulty: number | null): string {
  if (difficulty === null) return "";
  if (difficulty <= 2) return "bg-result-win/25 dark:bg-result-win/40";
  if (difficulty === 3) return "bg-greys-200 dark:bg-greys-700/60";
  if (difficulty === 4) return "bg-result-loss/25 dark:bg-result-loss/35";
  return "bg-result-loss/50 dark:bg-result-loss/60";
}

/**
 * Fixtures as plate cells.
 *
 * `current` prints this gameweek's match brighter and bolder than the ones
 * after it: until it kicks off, that cell is where his score will be.
 */
export function FplPlateFixtures({
  fixtures,
  current = null,
  offset = 0,
}: {
  fixtures: FplPillFixture[];
  /** The gameweek being viewed, or null when none of these is "now". */
  current?: number | null;
  /** Cells already drawn before these, so the narrow trim counts them. */
  offset?: number;
}) {
  return fixtures.map((f, i) => {
    const now = f.eventId === current;
    return (
      <span
        key={`${f.eventId}-${f.opponentShort ?? "blank"}-${i}`}
        title={describeFixture(f)}
        className={`${CELL} text-stat-xs ${sizing.cell} ${
          now
            ? "flex-[1.15] font-bold text-greys-950 dark:text-greys-50"
            : "flex-1 text-greys-950/75 dark:text-greys-50/80"
        } ${plateDifficulty(f.difficulty)} ${f.finished ? "opacity-45" : ""} ${
          // Two cells on a phone, three from 540px. The longer run is in the
          // player panel.
          i + offset >= 2 ? "@max-[539px]:hidden" : ""
        }`}
      >
        <span aria-hidden="true">{fixtureLabel(f)}</span>
        <span className="sr-only">{describeFixture(f)}</span>
      </span>
    );
  });
}
