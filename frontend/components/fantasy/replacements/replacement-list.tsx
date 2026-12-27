"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { memo } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import type { ReplacementSort } from "@/lib/utils/fpl-replacements";
import { AheadMark } from "../compare/ahead-mark";
import { FplFixturePill } from "../fpl-fixture-pill";
import {
  candidateNote,
  FlagChip,
  Identity,
  print,
  replacementRuns,
  ShowMore,
  SortStatus,
} from "./list-parts";
import { bestFirst, isSuggestedSort } from "./sort";
import { better, findStat, fplStat, nextThree, type FplStat } from "./stats";

/**
 * Everyone who could replace your player, one 48px row each, with your player
 * on top. The desktop's list; a phone has `replacement-table.tsx`.
 *
 * A LIST TO CHOOSE FROM, NOT A TABLE TO READ (December 2026). It used to be a
 * table of 34 columns that scrolled sideways inside its own box, with the
 * fixtures at the far end. A row now carries what a choice starts from: who he
 * is, what he costs, his next three, his form and his points. Choosing him
 * shows every stat beside the list. A phone has no room for that second half,
 * so there the table is how every stat is read.
 *
 * SORTING BY ANY OTHER STAT PUTS THAT STAT IN THE ROW, in place of form, so
 * the order on screen can always be checked against a number on screen.
 *
 * EVERY COLUMN IS A COMPARISON. A number that beats your player's is brighter
 * and has a green triangle; one that does not is quieter.
 *
 * ARIA ROLES ON DIVS, NOT A `<table>`: the whole row is the button, and it
 * needs a rounded selected state and a layout that drops a column when the
 * container is narrow. The roles keep it a table to a screen reader.
 */

/**
 * Five columns from 460px. Four below, on a small laptop: see
 * `hiddenWhenNarrow`.
 */
const COLS =
  "grid grid-cols-[minmax(0,1fr)_2.25rem_5.75rem_3.75rem] items-center gap-x-2 px-2.5 @min-[460px]:grid-cols-[minmax(0,1fr)_2.25rem_6.25rem_3.75rem_2.75rem] @min-[460px]:gap-x-3 @min-[460px]:px-3";
const NARROW_HIDE = "hidden @min-[460px]:flex";

const PRICE = fplStat("price");
const FIXTURES = fplStat("fixtures_next3");
const FORM = fplStat("form");
const POINTS = fplStat("total_points");

/**
 * The two number columns. The second is always points; the first is form until
 * the list is sorted by something no column shows.
 */
function numberColumns(sort: ReplacementSort): [FplStat, FplStat] {
  const sorted = isSuggestedSort(sort) ? undefined : findStat(sort.key);
  const shown =
    !sorted ||
    [PRICE, FIXTURES, FORM, POINTS].some((s) => s.key === sorted.key);
  return [shown ? FORM : sorted, POINTS];
}

export function FplReplacementList({
  rows,
  visible,
  onShowMore,
  sort,
  onSort,
  outgoing,
  budget,
  positionPlural,
  selectedId,
  onSelect,
}: {
  /** The whole list, filtered and in order. Drawn 25 at a time. */
  rows: FplCandidate[];
  visible: number;
  onShowMore: () => void;
  sort: ReplacementSort;
  onSort: (sort: ReplacementSort) => void;
  /** Your player, as a candidate row. Null only if the ingest lost him. */
  outgoing: FplCandidate | null;
  budget: number;
  positionPlural: string;
  /** The row the comparison is showing. */
  selectedId: number | null;
  onSelect: (row: FplCandidate) => void;
}) {
  const [first, second] = numberColumns(sort);
  // Narrow, one number column is left: the one the list is sorted by.
  const hiddenWhenNarrow = sort.key === POINTS.key ? first : second;
  const narrow = (stat: FplStat) =>
    stat === hiddenWhenNarrow ? NARROW_HIDE : "flex";

  const shown = rows.slice(0, visible);
  const runs = replacementRuns(rows, shown, sort, budget, positionPlural);

  return (
    <div className="@container">
      <SortStatus sort={sort} shown={shown.length} total={rows.length} />

      <div role="table" aria-label={`Possible ${positionPlural}`}>
        {/* ── Headers, and your player under them ── */}
        <div role="rowgroup">
          <div role="row" className={`${COLS} h-8`}>
            <span
              role="columnheader"
              className="text-label-small text-text-primary"
            >
              <span aria-hidden="true">Your player</span>
              <span className="sr-only">Player</span>
            </span>
            <SortHeader stat={PRICE} sort={sort} onSort={onSort} />
            <SortHeader
              stat={FIXTURES}
              sort={sort}
              onSort={onSort}
              className="justify-center"
            />
            <SortHeader
              stat={first}
              sort={sort}
              onSort={onSort}
              hide={narrow(first)}
            />
            <SortHeader
              stat={second}
              sort={sort}
              onSort={onSort}
              hide={narrow(second)}
            />
          </div>

          {outgoing && (
            <div
              role="row"
              className={`${COLS} h-12 rounded-[10px] bg-text-primary/[0.05]`}
            >
              <span role="rowheader" className="min-w-0">
                <Identity row={outgoing} mine>
                  <span className="sr-only">Your player: </span>
                  {outgoing.web_name}
                </Identity>
              </span>
              <Price row={outgoing} />
              <NextThree row={outgoing} />
              {[first, second].map((stat) => (
                <span
                  key={stat.key}
                  role="cell"
                  className={`${narrow(stat)} justify-end text-stat-xs font-bold text-text-primary`}
                >
                  {print(stat, stat.value(outgoing))}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* ── Everyone else ── */}
        {runs.map((run) => (
          <div key={run.title} role="rowgroup">
            <div role="row" className="px-2 pb-2 pt-4 @min-[460px]:px-3">
              <span
                role="rowheader"
                className="text-label-small text-text-primary"
              >
                {run.title}{" "}
                <span className="text-text-primary/60">· {run.count}</span>
              </span>
            </div>
            {run.rows.map((row) => (
              <Row
                key={row.fpl_element_id}
                row={row}
                outgoing={outgoing}
                budget={budget}
                first={first}
                second={second}
                hidden={hiddenWhenNarrow}
                selected={row.fpl_element_id === selectedId}
                onSelect={onSelect}
              />
            ))}
          </div>
        ))}
      </div>

      <ShowMore
        shown={shown.length}
        total={rows.length}
        onShowMore={onShowMore}
      />
    </div>
  );
}

// ─── One candidate ───────────────────────────────────────────────────────────

/**
 * Memoised: a choice re-renders the list, and only two rows change.
 *
 * THE NAME IS THE BUTTON AND IT COVERS THE ROW (`after:inset-0`), so the whole
 * 48px is the target while the row stays a row of cells.
 */
const Row = memo(function Row({
  row,
  outgoing,
  budget,
  first,
  second,
  hidden,
  selected,
  onSelect,
}: {
  row: FplCandidate;
  outgoing: FplCandidate | null;
  budget: number;
  first: FplStat;
  second: FplStat;
  hidden: FplStat;
  selected: boolean;
  onSelect: (row: FplCandidate) => void;
}) {
  return (
    <div
      role="row"
      data-row-id={row.fpl_element_id}
      className={`${COLS} relative h-12 scroll-mb-6 scroll-mt-[calc(var(--spacing-header-desktop)+1rem)] rounded-[10px] transition-colors duration-150 motion-reduce:transition-none ${
        selected
          ? "bg-orange-500/[0.12] ring-1 ring-inset ring-orange-500/60"
          : // The rule between rows is drawn inside the row, so it can vanish
            // under a selected one without moving anything.
            "before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-text-primary/[0.07] hover:bg-text-primary/[0.04]"
      }`}
    >
      <span role="rowheader" className="min-w-0">
        <Identity row={row} note={candidateNote(row, budget)}>
          <button
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(row)}
            className="min-w-0 cursor-pointer truncate text-left after:absolute after:inset-0 after:rounded-[10px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-orange-500"
          >
            {row.web_name}
          </button>
          <FlagChip row={row} />
        </Identity>
      </span>
      <Price row={row} />
      <NextThree row={row} />
      {[first, second].map((stat) => {
        const value = stat.value(row);
        const ahead =
          outgoing !== null &&
          better(stat, stat.value(outgoing), value) === "b";
        return (
          <span
            key={stat.key}
            role="cell"
            className={`${stat === hidden ? NARROW_HIDE : "flex"} items-center justify-end gap-1 text-stat-xs ${
              ahead ? "font-bold text-text-primary" : "text-text-primary/65"
            }`}
          >
            {ahead && <AheadMark lower={stat.lowerIsBetter} />}
            {print(stat, value)}
            {ahead && <span className="sr-only"> (better than yours)</span>}
          </span>
        );
      })}
    </div>
  );
});

function Price({ row }: { row: FplCandidate }) {
  return (
    <span
      role="cell"
      className="text-right text-stat-xs font-bold text-text-primary"
    >
      {row.price.toFixed(1)}
    </span>
  );
}

function NextThree({ row }: { row: FplCandidate }) {
  return (
    <span role="cell">
      <FplFixturePill fixtures={nextThree(row)} fit="row" />
    </span>
  );
}

// ─── Headers ─────────────────────────────────────────────────────────────────

/**
 * A header sorts by its column, best end first, and a second click reverses
 * it. The sort menu above the list reaches every stat; these are the four a
 * reader can already see.
 */
function SortHeader({
  stat,
  sort,
  onSort,
  hide = "flex",
  className = "justify-end",
}: {
  stat: FplStat;
  sort: ReplacementSort;
  onSort: (sort: ReplacementSort) => void;
  hide?: string;
  className?: string;
}) {
  const active = sort.key === stat.key;
  const Arrow = sort.direction === "desc" ? ArrowDown : ArrowUp;
  return (
    <span
      role="columnheader"
      aria-sort={
        active
          ? sort.direction === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
      className={`${hide} ${className}`}
    >
      <button
        type="button"
        title={`${stat.label}. Click to sort.`}
        onClick={() =>
          onSort(
            active
              ? {
                  key: stat.key,
                  direction: sort.direction === "desc" ? "asc" : "desc",
                }
              : bestFirst(stat),
          )
        }
        className={`inline-flex min-h-8 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-[4px] text-label-small transition-colors duration-150 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none ${
          active ? "text-orange-700 dark:text-orange-500" : "text-text-primary/65"
        }`}
      >
        {stat.short}
        {active && <Arrow aria-hidden="true" className="size-3" />}
      </button>
    </span>
  );
}
