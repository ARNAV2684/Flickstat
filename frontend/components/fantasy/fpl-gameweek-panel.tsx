import type { FplSquad } from "@/lib/queries/fpl-team";
import { StatRow } from "./cells";

/**
 * How this gameweek is going, in the column beside the pitch.
 *
 * WHY THIS EXISTS AT ALL: the wide layout was chosen so the pitch would not
 * grow absurd on a large screen and the room would go to its flanks instead.
 * Two empty `hidden lg:block` spacers made that argument and then did not
 * honour it — at the exact width the page was designed for it looked unfinished.
 *
 * EVERY NUMBER HERE IS ALREADY IN HAND. `average_entry_score` and
 * `highest_score` ride along on the `FplEvent` the squad was resolved from, and
 * the rest is `FplSquadSummary`. Not one extra request — which is the test a
 * side panel has to pass, since nothing in it is why the user opened the page.
 *
 * THE COMPARISON IS THE POINT. A bare "78 points" means nothing; "78 against an
 * average of 61" is the whole of how an FPL manager reads their week. The
 * average is live and partial mid-gameweek (FPL had it at 7 an hour into GW3)
 * and that is correct rather than broken — it is the same number FPL shows.
 *
 * BENCH POINTS ARE NOT FRAMED AS A LOSS. FPL shows them plainly and so do we:
 * they are only wasted under Bench Boost, and calling them "points wasted"
 * would be editorialising on a decision the user cannot now change.
 *
 *
 * TWO VARIANTS, BECAUSE THE COLUMN HAS A SECOND OCCUPANT NOW.
 *
 * Selecting a player on the pitch opens the dossier panel above this one, and
 * the column is 560px wide — there is not room for a stat sheet and six rows
 * of gameweek figures without the thing the reader just asked for opening
 * below the fold. So `variant="compact"` collapses this to a single strip.
 *
 * WHICH THREE NUMBERS SURVIVE, AND WHY THOSE. The gameweek name, the score,
 * and the score against the average. That last one is the whole of how an FPL
 * manager reads their week — "78" means nothing, "78 against 61" means
 * everything — so a compact variant that kept the raw score and dropped the
 * comparison would have kept the less useful half. Bench points, the global
 * highest and the transfer count are all still one click away: deselect.
 *
 * IT COLLAPSES RATHER THAN UNMOUNTING. A panel that vanishes when you tap a
 * player reads as a bug, and the manager's own score is the one number on this
 * page they did not have to ask for.
 */

/* `Row` MOVED OUT, to `components/fantasy/cells.tsx` as `StatRow`.
   The dossier panel directly above this one in the same column is built from
   the same line — mono micro-label left, tabular figure right — and that
   shared shape is the whole reason the two read as one surface rather than as
   two stacked cards. Identical markup and classes; nothing here renders
   differently than it did. */

export function FplGameweekPanel({
  squad,
  variant = "full",
}: {
  squad: FplSquad;
  /**
   * `"compact"` while a player is selected and the dossier has the column.
   * See the docblock — it is a collapse, not a different panel.
   *
   * `"recap"` is the desktop left aside's card. The summary bar above already
   * shows the score and the score against the average at hero size, so the
   * recap keeps only what the bar does not: the global average and highest,
   * the bench, and the transfers.
   */
  variant?: "full" | "compact" | "recap";
}) {
  const { summary, gameweek } = squad;
  const average = gameweek.average_entry_score;
  const highest = gameweek.highest_score;

  // Only meaningful once there is an average to be above or below. Null before
  // a gameweek starts, and 0 is a real value there rather than a missing one.
  const vsAverage = average === null ? null : summary.gameweekPoints - average;

  if (variant === "recap") {
    return (
      <section
        aria-label={`${gameweek.name} recap`}
        className="rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3"
      >
        <h2 className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
          {gameweek.name} recap
        </h2>
        <div className="mt-1 *:border-t *:border-text-primary/[0.05] *:first:border-t-0">
          <StatRow label="Average" title="Every FPL manager's average score this gameweek">
            {average ?? "—"}
          </StatRow>
          <StatRow label="Highest" title="The best score in the world this gameweek">
            {highest ?? "—"}
          </StatRow>
          <StatRow
            label="On the bench"
            title="Points scored by your substitutes. Only counted if you play Bench Boost."
          >
            {summary.pointsOnBench}
          </StatRow>
          <StatRow label="Transfers">
            {summary.transfers}
            {summary.transfersCost > 0 && (
              <span className="ml-1.5 text-[12px] font-bold text-red-700 dark:text-result-loss">
                −{summary.transfersCost} hit
              </span>
            )}
          </StatRow>
        </div>
      </section>
    );
  }

  if (variant === "compact") {
    return (
      <section
        aria-label="Gameweek"
        className="rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-2.5"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="truncate font-mono text-[12px] font-bold uppercase tracking-[1.5px] text-text-primary/70">
            {gameweek.name}
          </h2>
          <p className="shrink-0 font-mono text-[14px] font-semibold tabular-nums text-text-primary/85">
            {summary.gameweekPoints}
            <span className="ml-1 text-[11px] font-bold uppercase tracking-[1px] text-text-primary/35">
              pts
            </span>
            {/* Same colours and same explicit sign as the full variant's own
                row — including the `±` for dead level, which is what keeps a
                zero from reading as a missing value. */}
            {vsAverage !== null && (
              <span
                title="Your score minus the global average"
                className={`ml-2 ${
                  vsAverage > 0
                    ? "text-result-win"
                    : vsAverage < 0
                      ? "text-result-loss"
                      : "text-text-primary/50"
                }`}
              >
                {vsAverage > 0 ? "+" : vsAverage < 0 ? "−" : "±"}
                {Math.abs(vsAverage)}
              </span>
            )}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Gameweek"
      // `@container` for the same reason the dossier above it has one: this
      // column now fills the page beside the pitch, and six label/number rows
      // in one column across 1200px is the "Your score ......... 78" problem
      // the old 560px cap existed to prevent. Columns instead of a cap, so the
      // width is spent rather than thrown away.
      className="@container rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3.5"
    >
      <h2 className="mb-1 font-mono text-[14px] font-bold uppercase tracking-[1.5px] text-text-primary">
        {gameweek.name}
      </h2>

      {/* `divide-y` only works down a single column, so the dividers move onto
          the rows themselves once this is a grid — `border-t` on every child
          draws the same hairlines and survives wrapping. */}
      <div className="grid grid-cols-1 gap-x-6 *:border-t *:border-text-primary/[0.05] *:first:border-t-0 @[420px]:grid-cols-2 @[420px]:[&>*:nth-child(-n+2)]:border-t-0 @[680px]:grid-cols-3 @[680px]:[&>*:nth-child(-n+3)]:border-t-0">
        <StatRow label="Your score">{summary.gameweekPoints}</StatRow>

        <StatRow label="Average" title="Every FPL manager's average score this gameweek">
          {average ?? "—"}
        </StatRow>

        {/* ITS OWN ROW, NOT A DELTA BESIDE "Your score" — and that is a
            correction, not a preference. The summary bar directly above already
            renders a red `−4` beside the gameweek points, where it means a
            transfer hit. The same glyph in the same colour a few pixels away
            meaning "below average" is a genuine misreading waiting to happen,
            and the label is what disambiguates it. */}
        {vsAverage !== null && (
          <StatRow label="vs average" title="Your score minus the global average">
            <span
              className={
                vsAverage > 0
                  ? "text-result-win"
                  : vsAverage < 0
                    ? "text-result-loss"
                    : "text-text-primary/50"
              }
            >
              {vsAverage > 0 ? "+" : vsAverage < 0 ? "−" : "±"}
              {Math.abs(vsAverage)}
            </span>
          </StatRow>
        )}

        <StatRow label="Highest" title="The best score in the world this gameweek">
          {highest ?? "—"}
        </StatRow>

        <StatRow
          label="On the bench"
          title="Points scored by your substitutes. Only counted if you play Bench Boost."
        >
          {summary.pointsOnBench}
        </StatRow>

        <StatRow label="Transfers">
          {summary.transfers}
          {summary.transfersCost > 0 && (
            <span className="ml-1.5 text-[12px] font-bold text-result-loss">
              −{summary.transfersCost}
            </span>
          )}
        </StatRow>
      </div>
    </section>
  );
}
