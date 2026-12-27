/**
 * "He is ahead here": a small green triangle beside a number.
 *
 * IT POINTS WHERE THE NUMBER WENT. Up for a higher number, down where lower is
 * better, so 9 goals conceded against 13 reads as "down, and good" rather than
 * as a rise. Never drawn beside a price, where an arrow means a price change.
 *
 * Decorative: whoever draws it also makes the number bolder and says "ahead"
 * to a screen reader.
 */
export function AheadMark({ lower = false }: { lower?: boolean }) {
  return (
    <svg
      viewBox="0 0 8 6"
      aria-hidden="true"
      className={`inline-block h-1.5 w-2 shrink-0 fill-emerald-700 dark:fill-result-win ${
        lower ? "rotate-180" : ""
      }`}
    >
      <path d="M4 0l4 6H0z" />
    </svg>
  );
}
