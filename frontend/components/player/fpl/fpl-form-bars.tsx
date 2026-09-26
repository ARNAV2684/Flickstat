import type { FplProfileGw } from "@/lib/queries/fpl-profile";

/**
 * The last few gameweeks as bars — points per round, with the rounds that paid
 * a defensive-contribution bonus marked underneath.
 *
 * WHY THE MARK IS HERE AND NOT ONLY IN THE DEFCON CARD. The card says "3 of 4",
 * which is a statistic. These bars say WHICH three, beside what he scored in
 * each — which is the difference between knowing a number and reading a season.
 * A defender whose three DefCon weeks are also his three blanks is a different
 * asset from one who stacked them onto attacking returns, and no single figure
 * can show that.
 *
 *
 * A ROUND HE DID NOT PLAY IS NOT A ZERO.
 *
 * `minutes === 0` draws an outlined slot rather than a flat bar. A goalless
 * ninety and a game on the bench are different facts about a player, and a row
 * of identical empty bars asserts the first about both. `get_fpl_player_gw_history`
 * keeps the row either way — his club played, so FPL reports it — and the
 * distinction survives only if this component honours it.
 *
 *
 * NEGATIVE ROUNDS EXIST. A red card and two goals conceded is a real, negative
 * score. The bar grows DOWNWARD from the baseline in the loss colour rather
 * than being clamped to zero, because clamping would render his worst week as
 * identical to a week off.
 */

/** Bar heights are a share of this, so one huge week cannot flatten the rest
 *  into invisibility. A 15-point haul is a full bar; anything above it is too. */
const CEILING = 15;

function heightPct(points: number): number {
  const scaled = (Math.abs(points) / CEILING) * 100;
  // A 1-point week must still be visible, so the floor is 8% rather than 0.
  return Math.max(8, Math.min(100, scaled));
}

export function FplFormBars({
  history,
  roundsHit,
  threshold,
}: {
  history: FplProfileGw[];
  /** Rounds that cleared the DefCon threshold. Empty for a keeper. */
  roundsHit: number[];
  /** Carried only for the tooltip wording. Null when there is no DefCon row. */
  threshold: number | null;
}) {
  // No history at all means the weekly sweep has not met him yet, not that he
  // scored nothing. Render nothing rather than an empty axis.
  if (history.length === 0) return null;

  const hit = new Set(roundsHit);

  return (
    <div>
      <div className="flex items-end gap-1.5" aria-hidden="true">
        {history.map((gw) => {
          const negative = gw.totalPoints < 0;
          const blank = gw.minutes === 0;
          return (
            <div key={gw.round} className="flex flex-1 flex-col items-center gap-1">
              <span className="font-mono text-[11px] font-semibold tabular-nums text-text-primary/70">
                {gw.totalPoints}
              </span>
              <div className="flex h-14 w-full flex-col justify-end">
                <div
                  className={
                    blank
                      ? "w-full rounded-sm border border-dashed border-text-primary/20"
                      : negative
                        ? "w-full rounded-sm bg-result-loss/60"
                        : "w-full rounded-sm bg-league-primary"
                  }
                  style={{ height: `${blank ? 12 : heightPct(gw.totalPoints)}%` }}
                />
              </div>
              {/* The DefCon mark. A filled mint dot for a round that paid, an
                  empty slot otherwise — reserved rather than conditional so the
                  bars stay on one baseline whether or not anything is marked. */}
              <div className="flex h-2 items-center">
                {hit.has(gw.round) && (
                  <span className="block size-1.5 rounded-full bg-league-secondary" />
                )}
              </div>
              <span className="font-mono text-[10px] tabular-nums text-text-primary/35">
                {gw.round}
              </span>
            </div>
          );
        })}
      </div>

      {/* THE TABLE IS THE ACCESSIBLE RENDERING, not a fallback. The bars above
          are aria-hidden because a row of divs conveys nothing; this list says
          the same thing in words, and it is what a screen reader reads. */}
      <ul className="sr-only">
        {history.map((gw) => (
          <li key={gw.round}>
            Gameweek {gw.round}: {gw.totalPoints} points
            {gw.minutes === 0
              ? ", did not play"
              : `, ${gw.minutes} minutes`}
            {hit.has(gw.round) && threshold != null
              ? `, cleared the ${threshold}-action defensive contribution threshold for 2 bonus points`
              : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}
