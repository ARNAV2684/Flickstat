import { difficultyStyle } from "./fpl-fixture-pill";

/**
 * One line under the pitch saying how to read the fixture strip on each card.
 *
 * WHY THIS EXISTS. The strip encodes two things a newcomer cannot guess: the
 * VENUE in letter case (`ARS` at home, `ars` away — FPL's own convention) and
 * the DIFFICULTY in a colour wash. Seasoned FPL players read both without
 * thinking, which is why the pills carry no labels of their own; everyone else
 * was left decoding "nfo FUL a" from nothing. The per-pill tooltip spells each
 * fixture out, but a tooltip answers "what is this one", not "what do these
 * mean", and it does nothing on a phone.
 *
 * DRAWN FROM THE PILL'S OWN CLASSES. The swatches call `difficultyStyle` from
 * `fpl-fixture-pill.tsx` with a representative rating for each band, so if
 * the strip's palette ever changes the key changes with it. A legend with its
 * own copy of three colours is a legend that is eventually wrong.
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
      className="inline-flex min-w-[2.6em] justify-center rounded-[3px] bg-text-primary/[0.06] px-1 py-[3px] font-mono text-[11px] font-bold leading-none tracking-[0.03em] text-text-primary/80"
    >
      {children}
    </span>
  );
}

/** A representative rating for each of the strip's three bands. */
const BANDS: { label: string; rating: number }[] = [
  { label: "Easy", rating: 2 },
  { label: "Medium", rating: 3 },
  { label: "Hard", rating: 4 },
];

export function FplPitchLegend() {
  return (
    <div
      role="note"
      aria-label="How to read the fixtures on each card"
      className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] leading-none text-text-primary/60"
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
            <span
              aria-hidden="true"
              className={`h-3 w-4 rounded-[3px] ${difficultyStyle(band.rating)}`}
            />
            <span>{band.label.toLowerCase()}</span>
          </span>
        ))}
      </span>

      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className={`h-3 w-4 rounded-[3px] opacity-45 ${difficultyStyle(2)}`}
        />
        <span>faded: already played</span>
      </span>
    </div>
  );
}
