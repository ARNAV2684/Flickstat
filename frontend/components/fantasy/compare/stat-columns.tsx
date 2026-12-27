import type { FplCandidate } from "@/lib/queries/fpl-team";
import {
  appliesTo,
  better,
  fplStat,
  STAT_GROUPS,
  type FplStat,
  type StatGroup,
} from "../replacements/stats";
import { FplTrendLine, type TrendKind } from "../replacements/trend-line";
import { AheadMark } from "./ahead-mark";

/**
 * Every stat we hold, your player's on the left and the candidate's on the
 * right, in groups.
 *
 * WHO IS AHEAD IS SAID THREE WAYS: the number is brighter and bolder, the
 * candidate's carries a green triangle, and a screen reader hears "ahead".
 * Only his side gets the triangle, because the question is what the swap would
 * gain. Prices and ownership have no better end, so neither side is marked.
 *
 * THE COLUMNS ARE THE CONTAINER'S, not the screen's: three from 668px, two
 * from 480px, one below. The groups flow and balance by themselves, and none
 * is split. The caller supplies the `@container`.
 */

type Row = { key: string } | { trend: TrendKind; label: string };

const ROWS: Record<StatGroup, Row[]> = {
  returns: [
    { key: "total_points" },
    { key: "form" },
    { key: "points_per_game" },
    { key: "points_last3" },
    { key: "gw_points" },
    { key: "points_per_million" },
    { key: "goals" },
    { key: "assists" },
    { key: "bonus" },
    { key: "bps" },
  ],
  minutes: [{ key: "minutes" }, { key: "starts" }],
  underlying: [
    { key: "expected_goals" },
    { key: "expected_assists" },
    { key: "expected_goal_involvements" },
    { key: "expected_goals_conceded" },
  ],
  ict: [
    { key: "influence" },
    { key: "creativity" },
    { key: "threat" },
    { key: "ict_index" },
  ],
  fixtures: [{ key: "fixtures_next3" }, { key: "fixture_avg" }],
  price: [
    { key: "price" },
    { key: "cost_change_event" },
    { key: "cost_change_start" },
    { trend: "price", label: "Price trend" },
    { key: "ownership" },
    { trend: "ownership", label: "Ownership trend" },
    { key: "transfers_in_event" },
    { key: "transfers_out_event" },
    { key: "net_transfers_event" },
  ],
  defence: [
    { key: "defensive_contribution" },
    { key: "clean_sheets" },
    { key: "goals_conceded" },
    { key: "saves" },
    { key: "penalties_saved" },
  ],
  discipline: [
    { key: "yellow_cards" },
    { key: "red_cards" },
    { key: "own_goals" },
    { key: "penalties_missed" },
  ],
};

/**
 * The registry's order, with Discipline moved up beside ICT. The groups are not
 * split, so at the end it would leave the last of the three columns a third
 * longer than the other two.
 */
const ORDER = (() => {
  const groups = STAT_GROUPS.filter((g) => g.key !== "discipline");
  const discipline = STAT_GROUPS.filter((g) => g.key === "discipline");
  const at = groups.findIndex((g) => g.key === "ict") + 1;
  return [...groups.slice(0, at), ...discipline, ...groups.slice(at)];
})();

export function FplStatColumns({
  outgoing,
  candidate,
  omit,
}: {
  outgoing: FplCandidate;
  candidate: FplCandidate;
  /** Stat keys the caller already shows above this. */
  omit?: ReadonlySet<string>;
}) {
  return (
    <div className="columns-1 gap-x-5 @min-[480px]:columns-2 @min-[668px]:columns-3 @min-[760px]:gap-x-7">
      {ORDER.map((group) => {
        const rows = ROWS[group.key].filter(
          (row) =>
            !("key" in row) ||
            (!omit?.has(row.key) &&
              appliesTo(fplStat(row.key), outgoing.position_short)),
        );
        if (rows.length === 0) return null;
        return (
          <section key={group.key} className="break-inside-avoid pt-3">
            <h3 className="pb-1.5 text-center text-label-small text-text-primary">
              {group.label}
            </h3>
            <dl>
              {rows.map((row) =>
                "key" in row ? (
                  <StatRow
                    key={row.key}
                    stat={fplStat(row.key)}
                    outgoing={outgoing}
                    candidate={candidate}
                  />
                ) : (
                  <TrendRow
                    key={`${row.trend}-trend`}
                    kind={row.trend}
                    label={row.label}
                    outgoing={outgoing}
                    candidate={candidate}
                  />
                ),
              )}
            </dl>
          </section>
        );
      })}
    </div>
  );
}

/** Value, label, value. The label is first in the markup and in the middle. */
const ROW =
  "grid h-[1.625rem] grid-cols-[3rem_minmax(0,1fr)_3rem] items-center border-t border-text-primary/[0.07]";
const LABEL =
  "col-start-2 row-start-1 truncate text-center text-body-small text-text-primary/70";
const MINE = "col-start-1 row-start-1 flex items-center";
const HIS = "col-start-3 row-start-1 flex items-center justify-end gap-1";

const AHEAD = "font-bold text-text-primary";
const LEVEL = "text-text-primary/65";

function StatRow({
  stat,
  outgoing,
  candidate,
}: {
  stat: FplStat;
  outgoing: FplCandidate;
  candidate: FplCandidate;
}) {
  const a = stat.value(outgoing);
  const b = stat.value(candidate);
  const ahead = better(stat, a, b);
  return (
    <div className={ROW}>
      <dt className={LABEL}>{stat.label}</dt>
      <dd className={`${MINE} text-stat-xs ${ahead === "a" ? AHEAD : LEVEL}`}>
        <span className="sr-only">{outgoing.web_name}: </span>
        {a === null ? "—" : stat.format(a)}
        {ahead === "a" && <span className="sr-only"> (ahead)</span>}
      </dd>
      <dd className={`${HIS} text-stat-xs ${ahead === "b" ? AHEAD : LEVEL}`}>
        <span className="sr-only">{candidate.web_name}: </span>
        {ahead === "b" && <AheadMark lower={stat.lowerIsBetter} />}
        {b === null ? "—" : stat.format(b)}
        {ahead === "b" && <span className="sr-only"> (ahead)</span>}
      </dd>
    </div>
  );
}

/** Two lines instead of two numbers. The figures are in each line's title. */
function TrendRow({
  kind,
  label,
  outgoing,
  candidate,
}: {
  kind: TrendKind;
  label: string;
  outgoing: FplCandidate;
  candidate: FplCandidate;
}) {
  const line = (row: FplCandidate) => {
    const points = kind === "price" ? row.price_series : row.ownership_series;
    return (points?.length ?? 0) < 2 ? (
      <span className={`text-stat-xs ${LEVEL}`}>—</span>
    ) : (
      <span className="block w-10 [&>svg]:h-[1.125rem] [&>svg]:w-full">
        <FplTrendLine points={points} kind={kind} playerName={row.web_name} />
      </span>
    );
  };
  return (
    <div className={ROW}>
      <dt className={LABEL}>{label}</dt>
      <dd className={MINE}>{line(outgoing)}</dd>
      <dd className={HIS}>{line(candidate)}</dd>
    </div>
  );
}
