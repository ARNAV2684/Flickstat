import type { FplProfileDefcon } from "@/lib/queries/fpl-profile";
import { perNinety } from "@/lib/utils/fpl-stats";

/**
 * Defensive contribution, measured against the bar the game actually pays at.
 *
 * WHY THIS IS A CARD AND NOT A METRIC ROW. Every other figure in this panel is
 * a label and a number. This one is a ratio, a points total, a window and a
 * rule, and it is the single most decisive number on a defender's page —
 * "3 of 4 matches, 6 points" is a reason to own someone in a way that
 * "3.09 defensive actions per 90" is not. Flattening it into a StatRow would
 * bury the one thing a reader came for.
 *
 *
 * THE THRESHOLD IS DATA, NOT COPY, AND THAT IS THE WHOLE TRICK.
 *
 * `components/fantasy/dossier/metrics.tsx` forbids threshold numbers in labels,
 * for a good reason: FPL has already moved them once, and a hardcoded "2 pts at
 * 10+" is a sentence that goes stale without anything failing. So the number is
 * not written here — it arrives on `defcon.threshold` from migration 0133,
 * where the rule lives. Rendering it is safe precisely because nothing in this
 * file knows what it is.
 *
 *
 * THE MEASURE DIFFERS BY POSITION AND THE WORDING MUST FOLLOW.
 *
 * A defender's figure is CBIT — clearances, blocks, interceptions, tackles. A
 * midfielder's or forward's is CBIRT, the same four plus recoveries, against a
 * higher bar. They are different quantities and must never be read against each
 * other, so the caption names which one this is rather than saying "defensive
 * actions" for both. A goalkeeper has no such category at all and never reaches
 * this component — 0133 returns him no row.
 *
 *
 * THREE STATES, AND THE LAST TWO ARE THE COMMON ONES TODAY.
 *
 *   hits > 0     the headline, in mint
 *   hits === 0   the rate and his best single match, in default ink. No mint:
 *                that colour means "this paid", and nothing here has.
 *   apps === 0   registered, hasn't played. NOT "0 of 0", which reads as a
 *                failure rather than an absence.
 *
 * Only 54 of 215 defenders and 29 of 295 midfielders have ever cleared the bar,
 * and NO forward has — the best managed 8 against a bar of 12. So the zero
 * state is not an edge case to bolt on afterwards; it is what most pages show,
 * and `best` is what makes it worth reading. "0 of 4, best 11" is a player one
 * clearance a week away from a new income stream. "0 of 4, best 3" is not.
 */
export function FplDefconCard({
  defcon,
  position,
  minutes,
  defensiveContribution,
}: {
  defcon: FplProfileDefcon;
  /** FPL's, never ours. DEF | MID | FWD — a keeper never gets here. */
  position: string;
  minutes: number;
  /** Season total, from the element row, for the per-90 rate. */
  defensiveContribution: number | null;
}) {
  const measure = position === "DEF" ? "CBIT" : "CBIRT";
  const measureLong =
    position === "DEF"
      ? "clearances, blocks, interceptions and tackles"
      : "clearances, blocks, interceptions, tackles and recoveries";
  const rate = perNinety(defensiveContribution, minutes);
  const paid = defcon.hits > 0;

  return (
    <div
      className="rounded-[var(--radius-badge)] border border-(--league-hairline) bg-(--league-wash) p-4"
      // One sentence carrying every fact in the card, because the layout below
      // splits them across four elements that read as fragments on their own.
      title={`${measureLong} — FPL pays 2 points when this reaches ${defcon.threshold} in a single match. ${defcon.hits} of ${defcon.apps} matches played, gameweeks ${defcon.fromRound} to ${defcon.toRound}.`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/70">
          Defensive contribution
        </h4>
        <span className="font-mono text-[10px] tabular-nums text-text-primary/35">
          GW{defcon.fromRound}–{defcon.toRound}
        </span>
      </div>

      {defcon.apps === 0 ? (
        // Registered, no minutes. Say that, rather than scoring him 0 of 0.
        <p className="mt-2 text-[13px] leading-relaxed text-text-primary/50">
          Hasn&apos;t played yet this season, so there is nothing to measure.
        </p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span
              className={`font-mono text-[28px] font-bold leading-none tabular-nums ${
                paid
                  ? "text-league-secondary"
                  : "text-text-primary/80"
              }`}
            >
              {defcon.hits}
              <span className="text-[16px] font-semibold text-text-primary/40">
                {" "}
                of {defcon.apps}
              </span>
            </span>
            {/* The points, only when there are some. A "+0 pts" chip is a
                zero dressed as a return. */}
            {paid && (
              <span className="rounded-[var(--radius-pill)] bg-league-secondary/15 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-league-secondary">
                +{defcon.points} pts
              </span>
            )}
          </div>

          <p className="mt-2 text-[12px] leading-relaxed text-text-primary/50">
            Matches with {defcon.threshold}+ {measure} — worth 2 points each.
            {/* `best` earns its place in the zero state and is noise beside a
                healthy hit rate, so it is shown only where it decides
                something. */}
            {!paid && (
              <>
                {" "}
                <span className="text-text-primary/70">
                  Best single match: {defcon.best}.
                </span>
              </>
            )}
          </p>

          {/* The rate sits UNDER the count, not above it. It is the more
              statistically honest figure and the less decisive one: a manager
              buys the 2 points, not the average. Null below 270 minutes, where
              a rate would be louder than its evidence. */}
          {rate != null && (
            <p className="mt-1 font-mono text-[11px] tabular-nums text-text-primary/35">
              {rate.toFixed(1)} {measure} per 90
            </p>
          )}
        </>
      )}
    </div>
  );
}
