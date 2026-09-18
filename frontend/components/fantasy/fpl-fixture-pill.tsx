import type { FplPillFixture } from "@/lib/utils/fpl-fixtures";

/**
 * The next few fixtures for a player's club, as FPL's own difficulty strip.
 *
 * CASE CARRIES THE VENUE — `COV` home, `cov` away. That is FPL's convention and
 * its readers already parse it without being told, which is the only reason it
 * is worth the ambiguity of encoding meaning in capitalisation. It is NOT the
 * only signal: every cell carries a `title` spelling the fixture out in full,
 * because case alone is invisible to a screen reader and to anyone who has not
 * played FPL.
 *
 * DIFFICULTY IS A WASH, AND THE OPPONENT STAYS READABLE ON IT. FPL rates each
 * fixture 1–5, lower being easier. Colour alone would fail the house rule
 * against colour-as-sole-indicator, so the wash sits behind text that never
 * drops below full contrast, and the 1–5 value is in the tooltip.
 *
 * The three result tokens are reused rather than a new palette invented:
 * `--color-result-win/draw/loss` already mean good/neutral/bad on this site,
 * which is exactly the axis difficulty runs along.
 */

/**
 * 1–2 easy, 3 neutral, 4–5 hard. Deliberately a three-way split of a five-way
 * scale: at the size these render, five tints are five shades of nothing.
 */
function difficultyStyle(difficulty: number | null): string {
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

export function FplFixturePill({ fixtures }: { fixtures: FplPillFixture[] }) {
  // No fixtures at all means we could not resolve the club, not that it has no
  // games. Render nothing rather than a row of dashes claiming three blanks.
  if (fixtures.length === 0) return null;

  return (
    <div className="flex w-full gap-px" aria-label="Upcoming fixtures">
      {fixtures.map((f, i) => (
        <span
          key={`${f.eventId}-${f.opponentShort ?? "blank"}-${i}`}
          title={describe(f)}
          // Sized in `em` off the card's own font-size rather than clamping
          // again here, so the strip scales with the card as one object. See
          // the note in fpl-player-card.tsx.
          className={`flex-1 py-[0.45em] text-center font-mono text-[10px] font-bold leading-none tracking-[0.03em] ${difficultyStyle(
            f.difficulty,
          )} ${f.finished ? "opacity-45" : ""}`}
        >
          {label(f)}
        </span>
      ))}
    </div>
  );
}
