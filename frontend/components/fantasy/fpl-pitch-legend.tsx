import { plateDifficulty } from "./fpl-pitch-player";

/**
 * One line under the pitch saying how to read the row of cells on each plate.
 *
 * WHY THIS EXISTS. The row encodes three things a newcomer cannot guess: the
 * VENUE in letter case (`ARS` at home, `ars` away — FPL's own convention),
 * the DIFFICULTY in a colour, and how good a SCORE is in two more. Seasoned
 * FPL players read the first two without thinking; everyone else was left
 * decoding "nfo FUL a" from nothing. The per-cell tooltip spells each fixture
 * out, but a tooltip answers "what is this one", not "what do these mean", and
 * it does nothing on a phone.
 *
 * DRAWN FROM THE PLATE'S OWN CLASSES. The swatches call `plateDifficulty` with
 * a representative rating for each band, on the plate's own fill, so if the
 * palette ever changes the key changes with it.
 *
 * QUIET ON PURPOSE. 12px, 60% text, no box: it is reference, read once and
 * then ignored, and it sits directly under fifteen cards that are the actual
 * content. `role="note"` with a label rather than a heading — it does not
 * start a section, it annotates the one above it.
 *
 * NO PROPS. The parent mounts it under the pitch; nothing about it varies by
 * squad, gameweek or manager.
 */

/** A sample code in the pill's own type, on a neutral wash. */
function Sample({ children }: { children: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex min-w-[2.6em] justify-center rounded-[3px] bg-text-primary/[0.06] px-1 py-[3px] text-stat-xs text-text-primary/80"
    >
      {children}
    </span>
  );
}

/** A representative rating for each of the plate's four bands. */
const BANDS: { label: string; rating: number }[] = [
  { label: "easy", rating: 2 },
  { label: "medium", rating: 3 },
  { label: "hard", rating: 4 },
  { label: "hardest", rating: 5 },
];

/** A difficulty on the plate it is printed on, which its colour depends on. */
function Swatch({ rating, faded = false }: { rating: number; faded?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="h-3 w-4 overflow-hidden rounded-[3px] bg-greys-50 dark:bg-greys-900"
    >
      <span
        className={`block h-full ${plateDifficulty(rating)} ${faded ? "opacity-45" : ""}`}
      />
    </span>
  );
}

export function FplPitchLegend() {
  return (
    <div
      role="note"
      aria-label="How to read the fixtures and points on each card"
      className="flex flex-wrap items-center gap-x-5 gap-y-2 text-body-small text-text-primary/60"
    >
      <span className="inline-flex items-center gap-1.5">
        {/* The samples are pictures of the convention; a screen reader gets
            the convention in words instead, since it cannot hear case. */}
        <Sample>ARS</Sample>
        <span>
          <span className="sr-only">Opponent in capitals: </span>home
        </span>
        <span aria-hidden="true" className="text-text-primary/40">
          ·
        </span>
        <Sample>ars</Sample>
        <span>
          <span className="sr-only">in lower case: </span>away
        </span>
      </span>

      <span className="inline-flex items-center gap-2">
        <span>Fixture difficulty</span>
        {BANDS.map((band) => (
          <span key={band.label} className="inline-flex items-center gap-1">
            <Swatch rating={band.rating} />
            <span>{band.label}</span>
          </span>
        ))}
      </span>

      <span className="inline-flex items-center gap-1.5">
        <Swatch rating={2} faded />
        <span>faded: already played</span>
      </span>

      <span className="inline-flex items-center gap-1.5">
        <span>Points</span>
        <span className="rounded-[3px] bg-epl-purple px-1 py-[3px] text-stat-xs leading-none text-epl-green">
          5+
        </span>
        <span className="rounded-[3px] bg-epl-green px-1 py-[3px] text-stat-xs leading-none text-epl-purple">
          10+
        </span>
      </span>
    </div>
  );
}
