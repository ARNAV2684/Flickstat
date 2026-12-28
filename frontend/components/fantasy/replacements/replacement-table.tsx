"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { memo, useEffect, useMemo, useRef } from "react";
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
import { bestFirst } from "./sort";
import {
  appliesTo,
  better,
  FPL_STATS,
  fplStat,
  nextThree,
  STAT_GROUPS,
  type FplStat,
} from "./stats";

/**
 * The phone's replacement list: every stat we hold, one row per player, the
 * name fixed on the left and the numbers swiping past it. The way FPL's own
 * app does it, so nobody has to learn ours.
 *
 * PHONES ONLY. A desktop has the short list (`replacement-list.tsx`) with every
 * stat of the chosen player beside it.
 *
 * THE DRAWER'S BODY IS THE SCROLLER, IN BOTH DIRECTIONS, and this table has
 * none of its own. That is what lets the header stick to the top and the names
 * to the left with CSS alone: `sticky` holds to the nearest scroller, so a
 * sideways one in here would take the header away from the drawer. Whoever
 * renders this supplies the scroller, marks it `data-table-scroller`, and makes
 * it the `@container` the widths below are measured from.
 *
 * WHAT IS PINNED IS OPAQUE, in the drawer's own colour. A row's tint is laid
 * over that colour (`before:`), never used instead of it, or the numbers would
 * show through as they pass underneath.
 */

/** The drawer's surface. It must match `OverlayPanel`'s. */
const SURFACE =
  "bg-bg-card shadow-bg-card dark:bg-greys-800 dark:shadow-greys-800 top-0";

/**
 * EACH PINNED CELL LAPS 1px OVER WHAT IS BESIDE IT, in the same colour. The
 * browser places every one on its own, so on a screen where a CSS pixel is not
 * a whole number of real ones (Windows at 125%, many Androids) two that touch
 * can round apart, and the rows show through the slit as they pass.
 *
 * Hard shadows, so they take no room and move nothing. A header laps up and
 * under the next one, a name to the left and under the next one. The corner is
 * drawn above both, so it stops short of the rule on its right.
 */
const HEADER_LAP = "shadow-[2px_-1px_0,1px_0_0]";
const NAME_LAP = "shadow-[-1px_1px_0,0_1px_0]";
const CORNER_LAP = "shadow-[-1px_0_0,-1px_-1px_0,1px_-1px_0]";

/** First, so what a choice starts from is on screen before any swipe. */
const LEAD = ["price", "fixtures_next3", "form", "total_points"].map(fplStat);
const FIXTURES = fplStat("fixtures_next3");
const PRICE = fplStat("price");

/**
 * THE NAME TAKES WHAT IS LEFT, SO THAT A COLUMN IS ALWAYS CUT OFF at the right
 * edge. That is what says the table moves. 240px is the four lead columns (212)
 * and a slice of the fifth; under 384px it is three of them and a slice of
 * points, because the name needs the room. From 460px the drawer is at its full
 * 560px, and 224px leaves a slice of the seventh.
 */
const NAME_WIDTH =
  "w-[max(7rem,calc(100cqw-192px))] @min-[384px]:w-[calc(100cqw-240px)] @min-[460px]:w-56";

/** The lead columns are held to these. The rest are as wide as their label. */
const WIDTH: Record<string, string> = {
  price: "min-w-[38px]",
  fixtures_next3: "min-w-[86px]",
};

/** Closer together in the lead columns: four have to share a phone's width. */
function padding(stat: FplStat): string {
  return LEAD.includes(stat) ? "pl-1 pr-1.5" : "pl-1.5 pr-2";
}

function columnsFor(position: string): FplStat[] {
  const lead = new Set(LEAD.map((s) => s.key));
  return [
    ...LEAD,
    ...STAT_GROUPS.flatMap((group) =>
      FPL_STATS.filter(
        (s) =>
          s.group === group.key && !lead.has(s.key) && appliesTo(s, position),
      ),
    ),
  ];
}

export function FplReplacementTable({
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
  /** The row the head-to-head is showing. */
  selectedId: number | null;
  onSelect: (row: FplCandidate) => void;
}) {
  const table = useRef<HTMLTableElement>(null);
  const position = rows[0]?.position_short ?? "";
  const columns = useMemo(() => columnsFor(position), [position]);
  const shown = rows.slice(0, visible);
  const runs = replacementRuns(rows, shown, sort, budget, positionPlural);

  // A NEW ORDER STARTS FROM ITS FIRST ROW, WITH ITS NUMBER ON SCREEN. A header
  // can be tapped thirty rows down, and the sort menu can name a column that is
  // two swipes away. Also on mount: clearing a search that matched nobody draws
  // a new table, still sorted.
  useEffect(() => {
    const el = table.current;
    const scroller = el?.closest<HTMLElement>("[data-table-scroller]");
    if (!el || !scroller) return;
    const view = scroller.getBoundingClientRect();
    const top = Math.min(0, el.getBoundingClientRect().top - view.top);

    let left = 0;
    const header = el.querySelector<HTMLElement>(`[data-stat="${sort.key}"]`);
    const name = el.querySelector<HTMLElement>("[data-name-header]");
    if (header && name) {
      const cell = header.getBoundingClientRect();
      const from = view.left + name.offsetWidth;
      const to = view.left + scroller.clientWidth;
      if (cell.left < from) left = cell.left - from;
      // And a little past it, so the next column still shows.
      else if (cell.right > to) left = cell.right - to + 24;
    }
    if (top === 0 && left === 0) return;
    // Sideways is a slide, so the reader sees which way the column was. Back to
    // the top is a jump: the rows have already changed underneath.
    const still =
      top !== 0 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollBy({ top, left, behavior: still ? "instant" : "smooth" });
  }, [sort.key, sort.direction]);

  return (
    <>
      <table
        ref={table}
        // Separate, not collapsed: a collapsed border belongs to the table and
        // stays behind when the cell it was drawn on is pinned.
        className="w-max min-w-full border-separate border-spacing-0 text-left"
      >
        <caption className="sr-only">Possible {positionPlural}</caption>
        <thead>
          <tr>
            <th
              scope="col"
              data-name-header
              className={`sticky left-0 top-0 z-30 border-b border-r border-text-primary/[0.09] pl-3 text-label-small text-text-primary ${SURFACE} ${CORNER_LAP}`}
            >
              Player
            </th>
            {columns.map((stat) => (
              <SortHeader
                key={stat.key}
                stat={stat}
                sort={sort}
                onSort={onSort}
              />
            ))}
          </tr>
        </thead>

        {outgoing && (
          <tbody>
            {/* The header's own rule is above him. */}
            <tr className="bg-text-primary/[0.05] *:border-t-0">
              <NameCell tint="before:bg-text-primary/[0.05]">
                <Identity row={outgoing} mine face="size-8" className="gap-2">
                  <span className="truncate">
                    <span className="sr-only">Your player: </span>
                    {outgoing.web_name}
                  </span>
                </Identity>
              </NameCell>
              {columns.map((stat) => (
                <StatCell key={stat.key} stat={stat} row={outgoing} mine />
              ))}
            </tr>
          </tbody>
        )}

        {runs.map((run) => (
          <tbody key={run.title}>
            <tr>
              <th scope="rowgroup" colSpan={columns.length + 1}>
                {/* The heading stays put while its rows swipe. */}
                <span className="sticky left-0 block w-[100cqw] px-3 pb-2 pt-4 text-label-small text-text-primary">
                  {run.title}{" "}
                  <span className="text-text-primary/60">· {run.count}</span>
                </span>
              </th>
            </tr>
            {run.rows.map((row) => (
              <Row
                key={row.fpl_element_id}
                row={row}
                columns={columns}
                outgoing={outgoing}
                budget={budget}
                selected={row.fpl_element_id === selectedId}
                onSelect={onSelect}
              />
            ))}
          </tbody>
        ))}
      </table>

      <div className="sticky left-0 w-[100cqw] px-3">
        <SortStatus sort={sort} shown={shown.length} total={rows.length} />
        <ShowMore
          shown={shown.length}
          total={rows.length}
          onShowMore={onShowMore}
        />
      </div>
    </>
  );
}

// ─── One candidate ───────────────────────────────────────────────────────────

/**
 * Memoised: a row is about forty cells, and a choice changes two of them.
 *
 * THE ROW TAKES THE TAP AND THE NAME IS THE BUTTON. The button has no handler:
 * its click, from a finger or the Enter key, rises to the row, so every cell
 * opens him and nothing opens him twice. It cannot be stretched over the row as
 * the desktop's is, because a pinned cell holds in whatever is inside it.
 */
const Row = memo(function Row({
  row,
  columns,
  outgoing,
  budget,
  selected,
  onSelect,
}: {
  row: FplCandidate;
  columns: FplStat[];
  outgoing: FplCandidate | null;
  budget: number;
  selected: boolean;
  onSelect: (row: FplCandidate) => void;
}) {
  return (
    <tr
      data-row-id={row.fpl_element_id}
      onClick={() => onSelect(row)}
      className={`cursor-pointer ${selected ? "bg-orange-500/[0.12]" : ""}`}
    >
      <NameCell tint={selected ? "before:bg-orange-500/[0.12]" : ""}>
        <Identity
          row={row}
          note={candidateNote(row, budget)}
          face="size-8"
          className="gap-2"
        >
          <button
            type="button"
            aria-pressed={selected}
            // The margin keeps a row reached by keyboard clear of the header.
            className="min-w-0 cursor-pointer scroll-mt-16 truncate text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-orange-500"
          >
            {row.web_name}
          </button>
          <FlagChip row={row} />
        </Identity>
      </NameCell>
      {columns.map((stat) => (
        <StatCell key={stat.key} stat={stat} row={row} against={outgoing} />
      ))}
    </tr>
  );
});

function NameCell({
  tint,
  children,
}: {
  /** The row's tint again, as a `before:` class. See the docblock above. */
  tint: string;
  children: React.ReactNode;
}) {
  return (
    <th
      scope="row"
      className={`sticky left-0 z-10 h-12 border-r border-t border-text-primary/[0.09] before:absolute before:inset-0 before:-z-10 ${tint} ${SURFACE} ${NAME_LAP}`}
    >
      {/* The width is here because a table cell does not hold to its own. */}
      <span className={`block pl-3 pr-1.5 ${NAME_WIDTH}`}>{children}</span>
    </th>
  );
}

function StatCell({
  stat,
  row,
  mine = false,
  against = null,
}: {
  stat: FplStat;
  row: FplCandidate;
  mine?: boolean;
  /** Your player. A number that beats his is brighter, with a triangle. */
  against?: FplCandidate | null;
}) {
  const cell = "h-12 whitespace-nowrap border-t border-text-primary/[0.09]";
  if (stat === FIXTURES) {
    return (
      <td className={`${cell} px-[3px]`}>
        <span className="block w-20">
          <FplFixturePill fixtures={nextThree(row)} fit="row" />
        </span>
      </td>
    );
  }
  const value = stat.value(row);
  const ahead =
    against !== null && better(stat, stat.value(against), value) === "b";
  return (
    <td
      className={`${cell} ${padding(stat)} text-right text-stat-xs ${
        ahead || mine || stat === PRICE
          ? "font-bold text-text-primary"
          : "text-text-primary/65"
      }`}
    >
      {ahead && (
        <span className="mr-1 inline-flex align-middle">
          <AheadMark lower={stat.lowerIsBetter} />
        </span>
      )}
      {print(stat, value)}
      {ahead && <span className="sr-only"> (better than yours)</span>}
    </td>
  );
}

// ─── Headers ─────────────────────────────────────────────────────────────────

/** Sorts by its column, best end first. A second tap reverses it. */
function SortHeader({
  stat,
  sort,
  onSort,
}: {
  stat: FplStat;
  sort: ReplacementSort;
  onSort: (sort: ReplacementSort) => void;
}) {
  const active = sort.key === stat.key;
  const Arrow = sort.direction === "desc" ? ArrowDown : ArrowUp;
  return (
    <th
      scope="col"
      data-stat={stat.key}
      aria-sort={
        active
          ? sort.direction === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
      className={`sticky top-0 z-20 border-b border-text-primary/[0.09] p-0 ${SURFACE} ${HEADER_LAP} ${WIDTH[stat.key] ?? "min-w-11"}`}
    >
      <button
        type="button"
        title={`${stat.label}. Tap to sort.`}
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
        // The margin keeps a header reached by keyboard clear of the names.
        className={`flex h-11 w-full cursor-pointer scroll-ml-52 items-center whitespace-nowrap ${padding(stat)} text-label-small focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-orange-500 ${
          stat === FIXTURES ? "justify-center" : "justify-end"
        } ${active ? "text-orange-700 dark:text-orange-500" : "text-text-primary/65"}`}
      >
        <span className="relative">
          {/* Hung outside the label, so sorting never widens the column. */}
          {active && (
            <Arrow
              aria-hidden="true"
              className="absolute right-full top-1/2 size-3 -translate-y-1/2"
            />
          )}
          <span aria-hidden="true">{stat.short}</span>
          <span className="sr-only">{stat.label}</span>
        </span>
      </button>
    </th>
  );
}
