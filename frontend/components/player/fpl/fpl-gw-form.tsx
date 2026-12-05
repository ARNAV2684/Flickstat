import {
  consistency,
  gwTier,
  HAUL_AT,
  RECENT_ROUNDS,
  RETURN_AT,
  type FormGw,
  type GwTier,
  type Tip,
} from "./fpl-insights";
import { SectionLabel, TIP_CUE } from "./fpl-section-label";
import { StatTip } from "./fpl-stat-tip";

/**
 * Recent form and season consistency, in one block.
 *
 * WHY TILES AND NOT BARS. The bars this replaced drew five points totals as
 * heights inside a 56px track. On a 360px phone that is about fourteen pixels
 * of difference between a blank and a haul, and the number that mattered sat
 * in 11px type above a shape that could not carry it. A manager reads a
 * gameweek as a NUMBER — "he got 13" — so each tile prints the number at a
 * size you can read from arm's length, and the colour only says which bucket
 * it falls in.
 *
 * WHY A SEASON STRIP UNDER THEM. Total points flatter a player who hauled
 * twice and blanked the rest. The strip is every round of the season in one
 * line, coloured by the same four buckets, so streakiness is visible at a
 * glance — and the sentence under it says the same thing in words.
 *
 * A ROUND HE DID NOT PLAY IS NOT A ZERO. `minutes === 0` is "DNP", drawn as an
 * outline, never as a 0-point blank. A goalless ninety and a game on the bench
 * are different facts about a player.
 */

/** Tile surface per bucket. Mint is spent on hauls only: it means "this paid". */
const TILE: Record<GwTier, string> = {
  haul: "bg-league-secondary text-greys-950",
  return: "bg-league-primary text-white",
  blank: "bg-text-primary/[0.07] text-text-primary/85",
  negative: "bg-result-loss/25 text-text-primary",
  dnp: "border border-dashed border-text-primary/20 text-text-primary/50",
  pending: "border border-dashed border-text-primary/20 text-text-primary/50",
};

/** The strip's cells: the same buckets, as colour alone (the tiles carry numbers). */
const CELL: Record<GwTier, string> = {
  haul: "bg-league-secondary",
  return: "bg-league-primary",
  blank: "bg-text-primary/20",
  negative: "bg-result-loss/70",
  dnp: "bg-text-primary/[0.06]",
  pending: "border border-dashed border-text-primary/30",
};

function describe(gw: FormGw, defconHit: boolean): string {
  if (gw.pending) return `Gameweek ${gw.round}: stats not in yet`;
  const base =
    gw.minutes === 0
      ? `Gameweek ${gw.round}: did not play`
      : `Gameweek ${gw.round}: ${gw.totalPoints} points, ${gw.minutes} minutes`;
  return defconHit ? `${base}, defensive contribution bonus` : base;
}

/** What one tile's score means, in the bucket's own words. */
function gwTip(gw: FormGw, defconHit: boolean): Tip {
  const tier = gwTier(gw);
  const scored = `${gw.totalPoints} ${gw.totalPoints === 1 ? "point" : "points"} in ${gw.minutes} minutes`;
  const body: Record<GwTier, string> = {
    haul: `${scored} — a haul, ${HAUL_AT} or more.`,
    return: `${scored} — a return: ${RETURN_AT} or more, beyond what turning up alone earns.`,
    blank: `${scored} — a blank: under ${RETURN_AT}, little beyond the appearance points.`,
    negative: `${scored} — cards or an own goal cost more than he earned.`,
    dnp: "His club played, but he did not get on the pitch.",
    pending:
      "This gameweek's stats have not reached our weekly update yet. His season totals above already count it.",
  };
  return {
    term: `Gameweek ${gw.round}`,
    body: body[tier],
    note: defconHit ? "Includes 2 points from the DefCon bonus." : undefined,
  };
}

export function FplGwForm({
  history,
  roundsHit,
}: {
  /** Every finished round this season, oldest first, from `formHistory`. */
  history: FormGw[];
  /** Rounds that paid a DefCon bonus. Empty for a keeper. */
  roundsHit: number[];
}) {
  // No history means the weekly sweep has not met him yet — say nothing rather
  // than draw an empty axis.
  if (history.length === 0) return null;

  const hit = new Set(roundsHit);
  const recent = history.slice(-RECENT_ROUNDS);
  const c = consistency(history);
  const anyDefcon = recent.some((gw) => hit.has(gw.round));

  return (
    <section aria-label="Form and consistency" className="min-w-0">
      <SectionLabel
        aside={
          anyDefcon ? (
            <span className="flex items-center gap-1.5">
              <span className="block size-1.5 rounded-full bg-league-secondary" />
              DefCon paid
            </span>
          ) : null
        }
      >
        Last {recent.length} gameweeks
      </SectionLabel>

      <ol className="mt-2 grid list-none gap-1.5 p-0" style={{ gridTemplateColumns: `repeat(${RECENT_ROUNDS}, minmax(0, 1fr))` }}>
        {recent.map((gw) => {
          const tier = gwTier(gw);
          const paid = hit.has(gw.round);
          return (
            <StatTip
              as="li"
              key={gw.round}
              tip={gwTip(gw, paid)}
              className={`flex h-[54px] flex-col items-center justify-center rounded-[var(--radius-badge)] ${TILE[tier]}`}
            >
              <span className="font-mono text-[11px] font-semibold leading-none opacity-70">
                GW{gw.round}
              </span>
              {tier === "pending" ? (
                // Not a score: the sweep has not brought this round in yet.
                <span aria-hidden="true" className="mt-1.5 font-mono text-[12px] leading-none">
                  pending
                </span>
              ) : (
                <span className="mt-1 font-mono text-[20px] font-bold leading-none tabular-nums">
                  {tier === "dnp" ? "–" : gw.totalPoints}
                </span>
              )}
              {paid && (
                <span
                  aria-hidden="true"
                  className={`absolute right-1.5 top-1.5 block size-1.5 rounded-full ${
                    tier === "haul" ? "bg-greys-950" : "bg-league-secondary"
                  }`}
                />
              )}
              <span className="sr-only">{describe(gw, paid)}</span>
            </StatTip>
          );
        })}
      </ol>

      {/* The season, one cell per round. The whole block is one target: its
          cells are too thin to tap one by one, and what they need explaining
          is the rule, which is the same for all of them. The margins give the
          hover wash room without moving anything. */}
      <StatTip
        tip={{
          term: "Consistency",
          body: `A return is ${RETURN_AT}+ points in a match — the first score turning up alone cannot reach. A haul is ${HAUL_AT}+. Counted over the games he played; the strip is every gameweek this season, oldest first.`,
          note:
            c.played === 0
              ? undefined
              : `${c.returns} returns from ${c.played} games played${
                  c.hauls > 0 ? `, ${c.hauls} of them ${c.hauls === 1 ? "a haul" : "hauls"}` : ""
                }${c.missed > 0 ? `. Did not play in ${c.missed}.` : "."}`,
        }}
        className="-mx-1.5 -mb-1.5 mt-1.5 rounded-[var(--radius-badge)] p-1.5"
      >
        <div className="flex items-baseline justify-between gap-3">
          <p className="m-0 text-[13px] leading-snug text-text-primary/80">
            {c.played === 0 ? (
              "Hasn't played yet this season."
            ) : (
              <>
                <span className={TIP_CUE}>Returned in</span>{" "}
                <strong className="font-mono font-bold tabular-nums text-text-primary">
                  {c.returns} of {c.played}
                </strong>{" "}
                games
                {c.hauls > 0 && (
                  <span className="text-text-primary/55">
                    {" "}
                    · {c.hauls} {c.hauls === 1 ? "haul" : "hauls"}
                  </span>
                )}
              </>
            )}
          </p>
          {c.returnRate != null && (
            <span className="font-mono text-[13px] font-bold tabular-nums text-text-primary/80">
              {Math.round(c.returnRate * 100)}%
            </span>
          )}
        </div>
        <div className="mt-2 flex gap-[2px]" aria-hidden="true">
          {history.map((gw) => (
            <span
              key={gw.round}
              className={`block h-2.5 min-w-0 flex-1 rounded-[2px] ${CELL[gwTier(gw)]}`}
            />
          ))}
        </div>
        {/* The key. Colour is never the only carrier — the tiles print the
            numbers and the sentence above says the count — but the strip is
            colour alone, so it gets a legend. */}
        <ul className="mt-2 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 font-mono text-[11px] text-text-primary/50">
          <li className="flex items-center gap-1.5">
            <span className={`block size-2 rounded-[2px] ${CELL.haul}`} />
            {HAUL_AT}+
          </li>
          <li className="flex items-center gap-1.5">
            <span className={`block size-2 rounded-[2px] ${CELL.return}`} />
            {RETURN_AT}+
          </li>
          <li className="flex items-center gap-1.5">
            <span className={`block size-2 rounded-[2px] ${CELL.blank}`} />
            Blank
          </li>
          {history.some((g) => g.pending) && (
            <li className="flex items-center gap-1.5">
              <span className={`block size-2 rounded-[2px] ${CELL.pending}`} />
              Pending
            </li>
          )}
          {c.missed > 0 && (
            <li className="flex items-center gap-1.5">
              <span className={`block size-2 rounded-[2px] ${CELL.dnp}`} />
              Didn&apos;t play
            </li>
          )}
        </ul>
        <p className="sr-only">
          Season so far: returned {RETURN_AT} or more points in {c.returns} of{" "}
          {c.played} games played, {c.hauls} of them {HAUL_AT} or more;{" "}
          {c.missed} gameweeks without playing.
        </p>
      </StatTip>
    </section>
  );
}
