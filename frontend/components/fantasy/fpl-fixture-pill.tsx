import type { FplPillFixture } from "@/lib/utils/fpl-fixtures";

/**
 * The next few fixtures for a player's club, as FPL's own difficulty strip.
 *
 * CASE CARRIES THE VENUE — `COV` home, `cov` away. That is FPL's convention and
 * its readers already parse it without being told, which is the only reason it
 * is worth the ambiguity of encoding meaning in capitalisation. It is NOT the
 * only signal: every cell carries a `title` spelling the fixture out in full
 * for the pointer, and a visually-hidden copy of the same sentence for a
 * screen reader — case alone is invisible to one, and "ars" read aloud is not
 * a fixture. Anyone who has not played FPL gets `FplPitchLegend` under the
 * pitch, which says the convention in words.
 *
 * DIFFICULTY IS A WASH, AND THE OPPONENT STAYS READABLE ON IT. FPL rates each
 * fixture 1–5, lower being easier. Colour alone would fail the house rule
 * against colour-as-sole-indicator, so the wash sits behind text that never
 * drops below full contrast, and the 1–5 value is in the tooltip.
 *
 * The three result tokens are reused rather than a new palette invented:
 * `--color-result-win/draw/loss` already mean good/neutral/bad on this site,
 * which is exactly the axis difficulty runs along.
 *
 *
 * TWO FITS, AND THE DEFAULT IS THE PITCH CARD'S.
 *
 * `"card"` — what the pitch card gets by calling this with no props. The text
 * is sized in `em` off the CARD's own `cqw`-based font-size, so the strip
 * scales with the card as one object (see the note in fpl-player-card.tsx).
 * It used to be a flat 10px, which is exactly right on a 12px card and about
 * 1.4 times the card's own type at its 7px floor — and that overshoot is what
 * clipped the third opponent into "HUL newM" and "nfo FUL a" on small pitches.
 * `min(10px, 0.85em)` never exceeds the old size, so the cap is unchanged on a
 * roomy pitch, and the strip can no longer outgrow the card it sits on.
 *
 * Below a 400px pitch the card is too narrow for three codes at any size worth
 * reading, so the strip drops to TWO and gives each the room of one and a half.
 * That is a CONTAINER query, not a breakpoint: the pitch declares `@container`
 * and its width is set by viewport height on the team page, so a viewport
 * query cannot see it. The next two are the ones a this-week decision turns
 * on; the third is still in the dossier's five-run beside the pitch and in the
 * replacement table.
 *
 * `"strip"` — every other surface: the replacement table, the dossier, the
 * compare band, the player page. A fixed 10px and every fixture, as before.
 * Those all size their own box (`w-[144px]`, `w-[164px]`, a grid track), and
 * the dossier is itself a `@container`, so without opting out its five-run
 * would lose three opponents whenever the panel ran narrow. A caller that
 * does not pass `fit` and has no narrow `@container` above it renders
 * identically either way — `min(10px, 0.85em)` is 10px under any parent of
 * 12px or more.
 */

/**
 * 1–2 easy, 3 neutral, 4–5 hard. Deliberately a three-way split of a five-way
 * scale: at the size these render, five tints are five shades of nothing.
 *
 * Exported for `FplPitchLegend`, so the key under the pitch is drawn from the
 * same three classes as the pills it explains and cannot drift from them.
 */
export function difficultyStyle(difficulty: number | null): string {
  if (difficulty === null) return "bg-text-primary/[0.04] text-text-primary/30";
  if (difficulty <= 2) return "bg-result-win/20 text-text-primary/80";
  if (difficulty === 3) return "bg-result-draw/20 text-text-primary/75";
  return "bg-result-loss/20 text-text-primary/80";
}

function label(f: FplPillFixture): string {
  if (f.opponentShort === null) return "—";
  return f.isHome ? f.opponentShort.toUpperCase() : f.opponentShort.toLowerCase();
}

function describe(f: FplPillFixture): string {
  if (f.opponentShort === null) return `Gameweek ${f.eventId}: no fixture (blank)`;
  const venue = f.isHome ? "home to" : "away at";
  const diff = f.difficulty === null ? "" : ` · difficulty ${f.difficulty}/5`;
  return `Gameweek ${f.eventId}: ${venue} ${f.opponentShort.toUpperCase()}${diff}`;
}

/** See the docblock. `card` scales with its parent and trims on a narrow pitch. */
export type FplFixturePillFit = "card" | "strip";

/**
 * `card` type size. 399px is the pitch width below which the third code is
 * dropped (see the docblock); with two left, each gets the card's full 1em.
 * From a 570px pitch up (the desktop team page) the card's own type has a 12px
 * floor and the strip takes the full 1em too, so codes are never under 12px
 * there — a third of a ~110px card still holds three mono capitals at 14px.
 */
const CARD_TEXT =
  "text-[length:min(10px,0.85em)] @max-[399px]:text-[length:min(10px,1em)] @min-[570px]:text-[length:1em]";

export function FplFixturePill({
  fixtures,
  fit = "card",
}: {
  fixtures: FplPillFixture[];
  fit?: FplFixturePillFit;
}) {
  // No fixtures at all means we could not resolve the club, not that it has no
  // games. Render nothing rather than a row of dashes claiming three blanks.
  if (fixtures.length === 0) return null;

  const isCard = fit === "card";

  return (
    <ul className="m-0 flex w-full list-none gap-px p-0" aria-label="Upcoming fixtures">
      {fixtures.map((f, i) => (
        <li
          key={`${f.eventId}-${f.opponentShort ?? "blank"}-${i}`}
          title={describe(f)}
          // Sized in `em` off the card's own font-size rather than clamping
          // again here, so the strip scales with the card as one object. See
          // the note in fpl-player-card.tsx and the docblock above.
          className={`flex-1 py-[0.45em] text-center font-mono font-bold leading-none tracking-[0.03em] ${
            isCard ? CARD_TEXT : "text-[10px]"
          } ${isCard && i >= 2 ? "@max-[399px]:hidden" : ""} ${difficultyStyle(
            f.difficulty,
          )} ${f.finished ? "opacity-45" : ""}`}
        >
          <span aria-hidden="true">{label(f)}</span>
          <span className="sr-only">{describe(f)}</span>
        </li>
      ))}
    </ul>
  );
}
