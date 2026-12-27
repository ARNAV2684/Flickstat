import type { FplPillFixture } from "@/lib/utils/fpl-fixtures";
import sizing from "./pitch-type.module.css";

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
 * TWO SCALES. `"four-step"`, the default, is the fantasy team page's: medium
 * is grey, so amber there only ever means a doubtful player, and a 5 is deeper
 * than a 4. `"three-step"` is the older green/amber/red, which the player page
 * and the compare page still ask for by name.
 *
 * THE PITCH CARD DOES NOT USE THIS STRIP. Its fixtures are cells of its own
 * plate (`FplPlateFixtures` in fpl-pitch-player.tsx), built from the
 * `fixtureLabel` and `describeFixture` below so the two read the same.
 *
 *
 * TWO FITS, AND THE DEFAULT IS `"card"`.
 *
 * `"card"` — the default. The text
 * is sized in `em` off its parent, so the strip scales with whatever it sits
 * in.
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
 * replacement list.
 *
 * `"strip"` — every other surface: the comparison, the dossier, the
 * compare band, the player page. A fixed 10px and every fixture, as before.
 * Those all size their own box (`w-[144px]`, `w-[164px]`, a grid track), and
 * the dossier is itself a `@container`, so without opting out its five-run
 * would lose three opponents whenever the panel ran narrow. A caller that
 * does not pass `fit` and has no narrow `@container` above it renders
 * identically either way — `min(10px, 0.85em)` is 10px under any parent of
 * 12px or more.
 *
 * `"row"` — the replacements workspace: 12px, rounded ends, every fixture, or
 * the next three when the `@container` around it is under 600px. Its
 * callers give each cell about 32px, which is what three letters need.
 */

/** See "TWO SCALES" in the docblock. */
export type FplDifficultyScale = "four-step" | "three-step";

/**
 * FPL's 1–5 as a wash. 1 and 2 share a step on both scales: at the size these
 * render, five tints are five shades of nothing.
 *
 * The pitch plate has its own, stronger mixes of the same four steps
 * (`plateDifficulty`), because it is opaque and sits on green.
 */
export function difficultyStyle(
  difficulty: number | null,
  scale: FplDifficultyScale = "four-step",
): string {
  if (difficulty === null) return "bg-text-primary/[0.04] text-text-primary/30";
  if (difficulty <= 2) return "bg-result-win/20 text-text-primary/80";
  if (difficulty === 3) {
    return scale === "three-step"
      ? "bg-result-draw/20 text-text-primary/75"
      : "bg-text-primary/[0.1] text-text-primary/75";
  }
  if (difficulty === 4 || scale === "three-step") {
    return "bg-result-loss/20 text-text-primary/80";
  }
  return "bg-result-loss/40 text-text-primary/90";
}

/** The opponent's code: upper case at home, lower case away, a dash for none. */
export function fixtureLabel(f: FplPillFixture): string {
  if (f.opponentShort === null) return "—";
  return f.isHome ? f.opponentShort.toUpperCase() : f.opponentShort.toLowerCase();
}

/** The fixture as a sentence, for a `title` and for a screen reader. */
export function describeFixture(f: FplPillFixture): string {
  if (f.opponentShort === null) return `Gameweek ${f.eventId}: no fixture (blank)`;
  const venue = f.isHome ? "home to" : "away at";
  const diff = f.difficulty === null ? "" : ` · difficulty ${f.difficulty}/5`;
  return `Gameweek ${f.eventId}: ${venue} ${f.opponentShort.toUpperCase()}${diff}`;
}

/** See the docblock. `card` scales with its parent and trims on a narrow pitch. */
export type FplFixturePillFit = "card" | "strip" | "row";

const FIT_CLASS: Record<FplFixturePillFit, string> = {
  card: sizing.cardFixture,
  strip: sizing.stripFixture,
  row: "leading-none",
};

export function FplFixturePill({
  fixtures,
  fit = "card",
  scale = "four-step",
}: {
  fixtures: FplPillFixture[];
  fit?: FplFixturePillFit;
  scale?: FplDifficultyScale;
}) {
  // No fixtures at all means we could not resolve the club, not that it has no
  // games. Render nothing rather than a row of dashes claiming three blanks.
  if (fixtures.length === 0) return null;

  const isCard = fit === "card";

  return (
    <ul
      className={`m-0 flex w-full list-none gap-px p-0 ${
        fit === "row" ? "overflow-hidden rounded-[6px]" : ""
      }`}
      aria-label="Upcoming fixtures"
    >
      {fixtures.map((f, i) => (
        <li
          key={`${f.eventId}-${f.opponentShort ?? "blank"}-${i}`}
          title={describeFixture(f)}
          // Sized in `em` off its parent rather than clamping again here. See
          // the docblock above.
          className={`flex-1 py-[0.45em] text-center text-stat-xs ${FIT_CLASS[fit]} ${isCard && i >= 2 ? "@max-[399px]:hidden" : ""} ${fit === "row" && i >= 3 ? "@max-[599px]:hidden" : ""} ${difficultyStyle(
            f.difficulty,
            scale,
          )} ${f.finished ? "opacity-45" : ""}`}
        >
          <span aria-hidden="true">{fixtureLabel(f)}</span>
          <span className="sr-only">{describeFixture(f)}</span>
        </li>
      ))}
    </ul>
  );
}
