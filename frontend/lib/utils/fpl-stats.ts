/**
 * Arithmetic over FPL numbers. No React, no queries, no cache.
 *
 * PURE ON PURPOSE, like `fpl-replacements.ts` beside it. Both a server
 * component and a client one import from here, and every parameter is a
 * primitive or a minimal structural type rather than `FplCandidate` — so this
 * module never pulls `lib/queries/*` into a client bundle, not even as a type
 * that a later refactor could turn into a value import.
 *
 * WHY THESE FOUR LIVE TOGETHER. Each is a derivation that two callers need and
 * that must give the same answer in both. `meanDifficulty` in particular is
 * read by the replacement table's `fixtures` sort AND by the dossier's fixture
 * row — two definitions of "how kind is this run" would be a table that looks
 * mis-sorted against a panel that disagrees with it.
 */

/**
 * The floor under every per-90 figure: three full matches.
 *
 * BELOW THIS THE ARITHMETIC IS REAL AND THE NUMBER IS A LIE. A forward with 20
 * minutes and one big chance is not "4.5 xG per 90" — he is a player we have
 * barely seen, and a panel that prints a rate like that puts the loudest number
 * on the page next to the least evidence. Callers get `null` and render the raw
 * total instead.
 *
 * 270 rather than 90 because a single match is noise, and rather than 450
 * because a dossier opened in September would then show dashes for everyone.
 */
export const MIN_MINUTES_FOR_PER_90 = 270;

/**
 * `value` scaled to a per-90 rate, or null if he has not played enough.
 *
 * Null also for a null `value` — an absent stat and a stat of zero are
 * different facts, and this must not turn the first into the second.
 */
export function perNinety(
  value: number | null | undefined,
  minutes: number | null | undefined,
): number | null {
  if (value == null || minutes == null) return null;
  if (minutes < MIN_MINUTES_FOR_PER_90) return null;
  return (value / minutes) * 90;
}

/**
 * `numerator / denominator`, or null when the denominator is nothing.
 *
 * The guard is the point: a clean-sheet rate over zero starts is `0/0`, which
 * is `NaN`, which renders as "NaN" in a cell nobody tested. Null renders as a
 * dash like every other absent value.
 */
export function ratio(
  numerator: number | null | undefined,
  denominator: number | null | undefined,
): number | null {
  if (numerator == null || denominator == null) return null;
  if (denominator <= 0) return null;
  return numerator / denominator;
}

/**
 * Mean FPL difficulty across a fixture run. Lower is a kinder set of games.
 *
 * Unrated fixtures are SKIPPED, not counted as zero. A blank gameweek carries a
 * null difficulty, and averaging it in as 0 would report the easiest possible
 * run for a club that is not playing at all.
 */
export function meanDifficulty(
  fixtures: readonly { difficulty: number | null }[] | null | undefined,
): number | null {
  if (!fixtures || fixtures.length === 0) return null;
  const rated = fixtures
    .map((f) => f.difficulty)
    .filter((d): d is number => d != null);
  if (rated.length === 0) return null;
  return rated.reduce((a, b) => a + b, 0) / rated.length;
}

/**
 * Net change across a trend series — last point minus first.
 *
 * Needs two points to describe a movement. One point is a value, not a change,
 * and reporting it as `0` would assert "has not moved" about a player we have
 * one reading for.
 */
export function netMovement(
  series: readonly { v: number }[] | null | undefined,
): number | null {
  if (!series || series.length < 2) return null;
  return series[series.length - 1].v - series[0].v;
}

/**
 * Mean of some number ABOUT EACH OPPONENT across a fixture run — the average
 * xGA of the defences a forward is about to face, or the average xG of the
 * attacks a defender is about to face.
 *
 * Blanks are skipped rather than counted as zero: a club with no fixture has
 * no opponent, and a zero would read as "faces the weakest attack in the
 * league" — the exact opposite of what a blank gameweek means for a manager.
 * Returns null when the run resolves to nothing, so the caller shows a dash.
 */
export function meanOpponent(
  fixtures: readonly { opponentCode: number | null }[] | null | undefined,
  pick: (opponentCode: number) => number | null,
): number | null {
  if (!fixtures || fixtures.length === 0) return null;
  const values = fixtures
    .map((f) => (f.opponentCode == null ? null : pick(f.opponentCode)))
    .filter((v): v is number => v != null);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
