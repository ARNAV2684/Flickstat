import type {
  FplProfileDefcon,
  FplProfileGw,
} from "@/lib/queries/fpl-profile";
import { perNinety } from "@/lib/utils/fpl-stats";
import { TIP_CUE } from "./fpl-section-label";
import { StatTip } from "./fpl-stat-tip";

/**
 * Defensive contribution: how many times he has hit the bar, and in which
 * matches.
 *
 * THE COUNT IS THE HEADLINE AND IT IS SAID AS A SENTENCE. The old card led
 * with "8 of 12" beside a "+16 pts" chip, which left the reader to work out
 * what the 8 and the 12 were counting. Now it reads "Hit in 8 of 12 matches",
 * the points sit opposite, and a tracker underneath has ONE SEGMENT PER MATCH
 * PLAYED, filled where he cleared the bar — so the count can be checked by
 * eye, and whether the hits are steady or bunched is visible too.
 *
 *
 * THE THRESHOLD IS DATA, NOT COPY. It arrives on `defcon.threshold` from
 * migration 0133, where the rule lives; FPL has moved it once already, and a
 * hardcoded "10+" goes stale without anything failing. Rendering the number is
 * safe precisely because nothing in this file knows what it is.
 *
 * THE MEASURE DIFFERS BY POSITION. A defender's figure is CBIT (clearances,
 * blocks, interceptions, tackles); a midfielder's is CBIRT (the same plus
 * recoveries) against a higher bar. The caption names which.
 *
 * THREE STATES:
 *   hits > 0     the count in mint, the points opposite
 *   hits === 0   default ink, and his best single match against the bar,
 *                because "0 of 12, best 9" is one clearance away and
 *                "0 of 12, best 3" is not
 *   apps === 0   hasn't played — never "0 of 0"
 *
 * A keeper never gets here (0133 returns him no row), and neither does a
 * forward: no forward has ever cleared the 12-action bar, so a tracker would
 * read "0 of N" on every striker page.
 */
export function FplDefconTracker({
  defcon,
  position,
  minutes,
  defensiveContribution,
  history,
}: {
  defcon: FplProfileDefcon;
  /** FPL's, never ours. DEF | MID. */
  position: string;
  minutes: number;
  /** Season total, from the element row, for the per-90 rate. */
  defensiveContribution: number | null;
  /** Every finished round, for the match-by-match tracker. */
  history: FplProfileGw[];
}) {
  const measure = position === "DEF" ? "CBIT" : "CBIRT";
  const measureLong =
    position === "DEF"
      ? "clearances, blocks, interceptions and tackles"
      : "clearances, blocks, interceptions, tackles and recoveries";
  const rate = perNinety(defensiveContribution, minutes);
  const paid = defcon.hits > 0;
  const hit = new Set(defcon.roundsHit);

  // The tracker's segments are the rounds he played. If the history sweep and
  // the DefCon read ever disagree on how many that is, fall back to a plain
  // filled meter rather than draw segments that contradict the count above.
  const played = history.filter(
    (g) => g.minutes > 0 && g.round >= defcon.fromRound && g.round <= defcon.toRound,
  );
  const segments =
    played.length === defcon.apps
      ? played.map((g) => ({
          key: String(g.round),
          on: hit.has(g.round),
        }))
      : Array.from({ length: defcon.apps }, (_, i) => ({
          key: String(i),
          on: i < defcon.hits,
        }));

  return (
    // The whole box is one target: the strip's segments are too thin to tap
    // one at a time, so the tip explains the rule and the strip together.
    <StatTip
      as="section"
      label="Defensive contribution"
      tip={{
        term: `DefCon · ${defcon.threshold}+ ${measure}`,
        body: `Defensive contribution. FPL pays 2 points in any match where his ${measureLong} reach ${defcon.threshold}.`,
        note:
          defcon.apps === 0
            ? undefined
            : `Paid in ${defcon.hits} of the ${defcon.apps} matches he played${
                rate == null ? "" : `, averaging ${rate.toFixed(1)} per 90`
              }; his best single match was ${defcon.best}. The strip has one segment per match, filled where it paid.`,
      }}
      className="rounded-[var(--radius-badge)] bg-text-primary/[0.035] p-3"
    >
      {/* Header carries the rule on the left and the supporting rates on the
          right, so the body is one sentence and one strip. */}
      <div className="flex items-baseline justify-between gap-3">
        <h4 className={`m-0 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55 ${TIP_CUE}`}>
          DefCon · {defcon.threshold}+ {measure}
        </h4>
        {defcon.apps > 0 && (
          <span className="font-mono text-[11px] tabular-nums text-text-primary/55">
            {rate != null && <>{rate.toFixed(1)}/90 · </>}best {defcon.best}
          </span>
        )}
      </div>

      {defcon.apps === 0 ? (
        <p className="mb-0 mt-2 text-[13px] leading-relaxed text-text-primary/60">
          Hasn&apos;t played yet this season, so there is nothing to measure.
        </p>
      ) : (
        <>
          <p className="mb-0 mt-1.5 flex flex-wrap items-baseline gap-x-2 text-[14px] text-text-primary/75">
            Hit in
            <span
              className={`font-mono text-[24px] font-bold leading-none tabular-nums ${
                paid ? "text-league-secondary" : "text-text-primary/85"
              }`}
            >
              {defcon.hits}
            </span>
            of {defcon.apps} {defcon.apps === 1 ? "match" : "matches"}
            {/* The points when there are some — a "+0 pts" chip is a zero
                dressed as a return. Otherwise how close he came, because
                "0 of 12, best 9" is one clearance a week from a new income. */}
            {paid ? (
              <span className="ml-auto self-center rounded-[var(--radius-pill)] bg-league-secondary/15 px-2 py-0.5 font-mono text-[12px] font-bold tabular-nums text-league-secondary">
                +{defcon.points} pts
              </span>
            ) : (
              defcon.best < defcon.threshold && (
                <span className="ml-auto font-mono text-[12px] tabular-nums text-text-primary/60">
                  {defcon.threshold - defcon.best} short at best
                </span>
              )
            )}
          </p>

          <div className="mt-2 flex gap-[3px]" aria-hidden="true">
            {segments.map((s) => (
              <span
                key={s.key}
                className={`block h-2.5 min-w-0 flex-1 rounded-[2px] ${
                  s.on ? "bg-league-secondary" : "bg-text-primary/[0.12]"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </StatTip>
  );
}
