import type { FplSquad } from "@/lib/queries/fpl-team";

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
 */

function Row({
  label,
  children,
  title,
}: {
  label: string;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2" title={title}>
      <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
        {label}
      </span>
      <span className="font-mono text-[14px] font-semibold tabular-nums text-text-primary/85">
        {children}
      </span>
    </div>
  );
}

export function FplGameweekPanel({ squad }: { squad: FplSquad }) {
  const { summary, gameweek } = squad;
  const average = gameweek.average_entry_score;
  const highest = gameweek.highest_score;

  // Only meaningful once there is an average to be above or below. Null before
  // a gameweek starts, and 0 is a real value there rather than a missing one.
  const vsAverage = average === null ? null : summary.gameweekPoints - average;

  return (
    <section
      aria-label="Gameweek"
      className="rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3.5"
    >
      <h2 className="mb-1 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
        {gameweek.name}
      </h2>

      <div className="divide-y divide-text-primary/[0.05]">
        <Row label="Your score">{summary.gameweekPoints}</Row>

        <Row label="Average" title="Every FPL manager's average score this gameweek">
          {average ?? "—"}
        </Row>

        {/* ITS OWN ROW, NOT A DELTA BESIDE "Your score" — and that is a
            correction, not a preference. The summary bar directly above already
            renders a red `−4` beside the gameweek points, where it means a
            transfer hit. The same glyph in the same colour a few pixels away
            meaning "below average" is a genuine misreading waiting to happen,
            and the label is what disambiguates it. */}
        {vsAverage !== null && (
          <Row label="vs average" title="Your score minus the global average">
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
          </Row>
        )}

        <Row label="Highest" title="The best score in the world this gameweek">
          {highest ?? "—"}
        </Row>

        <Row
          label="On the bench"
          title="Points scored by your substitutes. Only counted if you play Bench Boost."
        >
          {summary.pointsOnBench}
        </Row>

        <Row label="Transfers">
          {summary.transfers}
          {summary.transfersCost > 0 && (
            <span className="ml-1.5 text-[12px] font-bold text-result-loss">
              −{summary.transfersCost}
            </span>
          )}
        </Row>
      </div>
    </section>
  );
}
