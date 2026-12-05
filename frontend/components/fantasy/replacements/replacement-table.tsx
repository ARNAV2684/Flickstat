"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import {
  DEFAULT_REPLACEMENT_SORT,
  REPLACEMENT_BATCH_SIZE,
  type ReplacementSort,
} from "@/lib/utils/fpl-replacements";
import {
  compareSuggestedOrder,
  overBudgetBy,
  suggestGroup,
  type SuggestGroup,
} from "@/lib/utils/fpl-suggest";
import {
  COLUMN_GROUPS,
  REPLACEMENT_COLUMNS,
  defaultCell,
  type ReplacementColumn,
} from "./columns";

/**
 * The replacement table: the WHOLE band in memory, 25 rows drawn at a time,
 * every column sortable — with no request behind any of it.
 *
 * IT HOLDS EVERY ROW NOW, AND THAT REVERSES 0124 FOR THIS TABLE. Between 0124
 * and `/api/fantasy/player-replace` it held one page of twenty and asked the
 * server for the next page, and for every re-sort, because a client holding
 * twenty of eighty rows cannot order the eighty. It now receives the whole
 * band in one response, so both questions are answered here: the sort is a
 * `useMemo` over every row, and "show more" draws the next 25 of an array that
 * is already in hand. The top of an xG sort is the real top, because nothing is
 * left unfetched.
 *
 * THE SORT MATCHES THE RPC'S, CLAUSE FOR CLAUSE: the column's own `value`
 * accessor, nulls LAST in BOTH directions, then total points (best first),
 * price (cheapest first) and name. Same tie-break as the SQL in 0124, so the
 * order a reader saw under server sorting is the order they see now.
 *
 * SORTING IS STILL WINDOWS-EXPLORER SORTING. Click a header, the table orders
 * by it, best end first. Click the same one again, it reverses. TWO states,
 * not three: a third "back to default" state means every third click appears
 * to do nothing, and nobody has ever wanted it.
 *
 * "Best first" is not "descending". The first click on Price puts the cheapest
 * on top, because a list of transfer targets is a list of things you are
 * deciding whether to afford. The first click on Form puts the best form on
 * top. Both are the useful end, and `higherIsBetter` in the registry is where
 * each column says which end that is. The arrow shows the real direction of
 * the data, so nothing is hidden by this.
 *
 *
 * NOTHING MORE IS DRAWN UNTIL IT IS ASKED FOR.
 *
 * No scroll sentinel, no IntersectionObserver: the next 25 rows appear when the
 * button under the table is clicked, and never otherwise. Reaching the bottom
 * of a list is something people do by accident on the way somewhere else;
 * clicking a button is not. A re-sort goes back to the first 25 — row 60 of a
 * points sort has nothing to do with row 60 of a price sort.
 *
 *
 * THE PINNED BASELINE ROW IS THE POINT OF THE WHOLE TABLE.
 *
 * The player being replaced sits at the top, under a heavier rule, and never
 * moves when the sort changes — he arrives beside the band rather than in it,
 * so no order and no batch can lose him. Every column below him is then a
 * comparison rather than a list: the reason to sort by xG is to see who beats
 * HIS xG.
 *
 *
 * TWO STICKY COLUMNS, LEFT AND RIGHT.
 *
 * Thirty columns do not fit on any screen, so the body scrolls sideways inside
 * its own container — never the page. The identity cell sticks left so you
 * always know whose row you are reading, and Compare sticks right so acting on
 * a row never requires scrolling back. Both need an opaque background: a
 * translucent sticky cell shows the scrolling cells sliding underneath it.
 *
 * COMPARE IS STICKY FROM `lg` ONLY. On a phone the table lives in a drawer
 * barely wider than the screen, and a pinned right column spends scarce width
 * on an action rather than on the numbers the reader opened the drawer to
 * read — with the identity column pinned left as well, the scrolling middle is
 * what is left of ~390px minus two pinned columns. The identity column stays
 * pinned at every width because "whose row is this" is not optional; Compare
 * scrolls into view with the rest of the row.
 *
 * ITS OPAQUE BACKGROUND IS SCOPED THE SAME WAY, and that pairing is the point:
 * `bg-bg-primary` exists so scrolling cells do not show through a pinned one.
 * A static cell with nothing passing underneath it does not need it, and
 * keeping it would draw a differently-coloured column down the right of every
 * row for no reason.
 */

/** Opaque, because the scrolling body passes underneath these. */
const STICKY_CELL = "bg-bg-primary dark:bg-greys-900";

/** The Compare column: pinned, and therefore opaque, only from `lg`. */
const COMPARE_CELL = "lg:sticky lg:bg-bg-primary dark:lg:bg-greys-900";

function SortArrow({ direction }: { direction: ReplacementSort["direction"] }) {
  return (
    <svg
      viewBox="0 0 12 12"
      aria-hidden="true"
      className="ml-1 inline-block h-2.5 w-2.5 shrink-0"
    >
      <path
        d={direction === "desc" ? "M3 4.5l3 3 3-3" : "M3 7.5l3-3 3 3"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Compare against the outgoing player.
 *
 * Inert rather than absent when either player has no `slug`: the academy
 * players Transfermarkt does not carry have no profile to compare, and a
 * column that loses its control on some rows makes the table look broken. A
 * `<span>` with the reason in its title says what happened.
 */
function CompareCell({
  outgoingSlug,
  candidateSlug,
  candidateName,
  row,
  onCompare,
  comparing,
}: {
  outgoingSlug: string | null;
  candidateSlug: string | null;
  candidateName: string;
  row: FplCandidate;
  /** Set in the workspace: compare in place (head-to-head card), no link. */
  onCompare?: (row: FplCandidate) => void;
  comparing: boolean;
}) {
  const base =
    "inline-flex h-7 items-center rounded-[7px] border px-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em] transition-colors motion-reduce:transition-none";

  if (onCompare) {
    // A FOURTH FROM ONE CLUB IS SHOWN BUT CANNOT BE ACTED ON (§10: shown, and
    // marked). Disabled with the reason in its title, never removed — a row
    // missing its action reads as a rendering fault.
    if (row.isClubBlocked) {
      return (
        <button
          type="button"
          disabled
          title={`You already have three ${row.club} players. He would be your 4th.`}
          className={`${base} cursor-not-allowed border-text-primary/[0.06] text-text-primary/35 max-lg:min-h-11 max-lg:px-3`}
        >
          Blocked
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => onCompare(row)}
        aria-pressed={comparing}
        aria-label={`Compare ${candidateName} with your player`}
        className={`${base} cursor-pointer max-lg:min-h-11 max-lg:px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
          comparing
            ? "border-orange-500 bg-orange-500 text-greys-950"
            : "border-text-primary/15 text-text-primary/70 hover:border-orange-300 hover:text-text-primary dark:hover:border-orange-500/60"
        }`}
      >
        {comparing ? "Comparing" : "Compare"}
      </button>
    );
  }

  if (!outgoingSlug || !candidateSlug) {
    return (
      <span
        title="We don't hold a full profile for one of these two players, so there is nothing to compare."
        className={`${base} cursor-not-allowed border-text-primary/[0.06] text-text-primary/25`}
      >
        Compare
      </span>
    );
  }

  return (
    <Link
      href={`/compare/${outgoingSlug}/${candidateSlug}`}
      title={`Compare ${candidateName} against your current pick`}
      className={`${base} cursor-pointer border-text-primary/15 text-text-primary/70 hover:border-orange-300 dark:hover:border-orange-500/60 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500`}
    >
      Compare
    </Link>
  );
}

/** `#RRGGBB` → the 2px club edge on the identity cell. */
function clubEdge(hex: string | null): string | undefined {
  if (!hex) return undefined;
  return lightenIfVisible(hex);
}

function IdentityCell({
  row,
  budget,
}: {
  row: FplCandidate;
  /** When set, a row priced above it says by how much. */
  budget?: number;
}) {
  const over = budget === undefined ? 0 : overBudgetBy(row, budget);
  return (
    <div className="flex items-center gap-2">
      {/* CLUB COLOUR AS AN EDGE, NOT A ROW WASH. Fifteen washes worked on a
          pitch of fifteen cards; eighty would be a rainbow with no signal in
          it. Through lightenIfVisible() because four clubs ship #FFFFFF. */}
      <span
        aria-hidden="true"
        className="h-7 w-[2px] shrink-0 rounded-full bg-text-primary/15"
        style={
          clubEdge(row.team_colour)
            ? { backgroundColor: clubEdge(row.team_colour) }
            : undefined
        }
      />
      {/* THE BADGE, NOT THE HEADSHOT. A headshot is unreadable at row height,
          and a hundred unique portraits is a hundred image requests where
          twenty badges are twenty — cached across every row of the club. It is
          also what FPL's own transfer list shows, for the same reasons. */}
      {row.badge_url ? (
        /* Twenty distinct 18px badges across ~100 rows. next/image would add
           an optimizer request per row for an asset that is already tiny and
           already cached across every row of the same club. */
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={row.badge_url}
          alt=""
          width={18}
          height={18}
          loading="lazy"
          className="h-[18px] w-[18px] shrink-0 object-contain"
        />
      ) : (
        <span className="h-[18px] w-[18px] shrink-0" />
      )}
      <span className="min-w-0">
        <span className="block truncate font-semibold text-text-primary/90">
          {row.web_name}
        </span>
        <span className="block truncate font-mono text-[11px] uppercase tracking-[0.08em] text-text-primary/40">
          {row.club_short}
          {row.isClubBlocked && (
            <span
              title={`You already have three players from ${row.club}. A fourth is not allowed.`}
              className="ml-1 text-red-700 dark:text-result-loss"
            >
              · would be 4th
            </span>
          )}
          {over > 0 && (
            <span className="ml-1 normal-case tracking-normal text-text-primary/60">
              · needs +£{over.toFixed(1)}m
            </span>
          )}
        </span>
      </span>
    </div>
  );
}

function Cell({
  column,
  row,
}: {
  column: ReplacementColumn;
  row: FplCandidate;
}) {
  return (
    <td
      className={`px-2 py-1.5 ${
        column.align === "right" ? "text-right" : "text-left"
      } ${column.widthClass ?? ""}`}
    >
      {column.render ? column.render(row) : defaultCell(column, row)}
    </td>
  );
}

/** Every column, flattened into render order once instead of per row. */
const ORDERED_COLUMNS: ReplacementColumn[] = COLUMN_GROUPS.flatMap((group) =>
  REPLACEMENT_COLUMNS.filter((c) => c.group === group.key),
);

/** Group key → its band label. */
const GROUP_LABEL = new Map<string, string>(
  COLUMN_GROUPS.map((g) => [g.key, g.label]),
);

/** Column lookup for the sort, built once. */
const COLUMNS_BY_KEY = new Map(REPLACEMENT_COLUMNS.map((c) => [c.key, c]));

/**
 * The group band above the headers: consecutive columns of one group share a
 * cell. Built once — every column is always shown, so it never changes.
 */
const BANDS: { key: string; label: string; span: number }[] = (() => {
  const out: { key: string; label: string; span: number }[] = [];
  for (const column of ORDERED_COLUMNS) {
    const last = out[out.length - 1];
    if (last && last.key === column.group) last.span += 1;
    else
      out.push({
        key: column.group,
        label: GROUP_LABEL.get(column.group) ?? column.group,
        span: 1,
      });
  }
  return out;
})();

/**
 * A `value` as something comparable, or null.
 *
 * `numeric` columns arrive from PostgREST as strings often enough that
 * `lib/queries/fpl.ts` carries a helper for it, so a numeric-looking string is
 * compared as a number — "10.5" must not sort before "9.0". NaN is treated as
 * missing, which puts it last with the nulls rather than wherever `<` decides.
 */
function sortable(value: number | string | null): number | string | null {
  if (value === null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : trimmed;
}

function compareValues(a: number | string, b: number | string): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

/**
 * The full order, mirroring the RPC's `order by` in 0124:
 *
 *   <key> <dir> NULLS LAST, total_points DESC, price ASC, web_name ASC
 *
 * NULLS LAST IN BOTH DIRECTIONS is the clause that matters: a player with no
 * xG recorded must never top an xG sort, whichever way it is pointing. The
 * tie-break makes the order total, so two renders of the same sort never
 * disagree about who is twenty-fifth — the batch boundary depends on that.
 */
/**
 * THE DEFAULT ORDER IS "SUGGESTED", NOT A COLUMN.
 *
 * Every player in the position who can replace him is listed — never only the
 * top few — with the "Suggested in" picks (the composite in
 * `lib/utils/fpl-suggest.ts`) ranked first, then everyone else who can be
 * bought, then those ruled out or over the club limit. Clicking any column
 * header re-sorts the whole list by that column and drops the grouping; the
 * "Suggested" control restores it. The score itself is never shown.
 */
const SUGGESTED_SORT: ReplacementSort = { key: "suggested", direction: "desc" };

function sortRows(
  rows: FplCandidate[],
  sort: ReplacementSort,
  budget?: number,
): FplCandidate[] {
  if (sort.key === SUGGESTED_SORT.key) {
    return [...rows].sort(
      (a, b) =>
        compareSuggestedOrder(a, b, budget) ||
        (b.total_points ?? 0) - (a.total_points ?? 0) ||
        a.price - b.price ||
        a.web_name.localeCompare(b.web_name),
    );
  }

  const column =
    COLUMNS_BY_KEY.get(sort.key) ?? COLUMNS_BY_KEY.get(DEFAULT_REPLACEMENT_SORT.key);
  const sign = sort.direction === "asc" ? 1 : -1;

  // Each value read once, not once per comparison: `value` can walk a
  // 38-point trend series, and a sort calls the comparator n·log n times.
  const keyed = rows.map((row) => ({
    row,
    key: column ? sortable(column.value(row)) : null,
  }));

  keyed.sort((x, y) => {
    if (x.key !== y.key) {
      if (x.key === null) return 1;
      if (y.key === null) return -1;
      const primary = compareValues(x.key, y.key);
      if (primary !== 0) return primary * sign;
    }
    return (
      (y.row.total_points ?? 0) - (x.row.total_points ?? 0) ||
      x.row.price - y.row.price ||
      x.row.web_name.localeCompare(y.row.web_name)
    );
  });

  return keyed.map((k) => k.row);
}

export function FplReplacementTable({
  rows,
  outgoingRow,
  outgoingSlug,
  caption,
  groupLabels,
  budget,
  onCompare,
  comparingId = null,
  resetKey,
}: {
  /** The WHOLE band, in the RPC's default order. Sorted and batched here. */
  rows: FplCandidate[];
  /** The pinned baseline. Null only if the ingest lost him mid-render. */
  outgoingRow: FplCandidate | null;
  outgoingSlug: string | null;
  /** Describes the table for screen readers — the band's own heading. */
  caption: string;
  /**
   * Divider labels for the three "Suggested" groups (see `suggestGroup`).
   * Omitted for the stretch band, which keeps the suggested ORDER but has no
   * "can be bought" block to divide — every row there needs more money.
   */
  groupLabels?: readonly [string, string, string];
  /**
   * The manager's budget, when the rows include players above it (the
   * workspace merges the stretch band in). Over-budget rows then fall into
   * the last group and say by how much.
   */
  budget?: number;
  /** Compare in place rather than linking to /compare. The workspace's. */
  onCompare?: (row: FplCandidate) => void;
  /** The row currently being compared, for its pressed state. */
  comparingId?: number | null;
  /**
   * When this changes, the sort and paging go back to the default. Defaults
   * to the rows themselves — right for a band, wrong for a list the reader is
   * FILTERING, where every keystroke is a new array and resetting the sort on
   * each one would undo the column they just clicked.
   */
  resetKey?: unknown;
}) {
  const [sort, setSort] = useState<ReplacementSort>(SUGGESTED_SORT);
  const [visible, setVisible] = useState(REPLACEMENT_BATCH_SIZE);

  // BACK TO THE DEFAULT ORDER AND THE FIRST BATCH WHEN THE ROWS CHANGE. New
  // rows mean a new selection, gameweek or reach step — a different list of
  // players — and opening it at row 75 of the last player's xG sort would be
  // somebody else's view of somebody else's list.
  //
  // Adjusted during render rather than in an effect, which is the documented
  // way to reset state on a prop change: the new list's first paint is
  // already its first batch. An effect would paint the old state over it once.
  const reset = resetKey === undefined ? rows : resetKey;
  const [resetSeen, setResetSeen] = useState<unknown>(reset);
  if (reset !== resetSeen) {
    setResetSeen(reset);
    setSort(SUGGESTED_SORT);
    setVisible(REPLACEMENT_BATCH_SIZE);
  }
  const isSuggested = sort.key === SUGGESTED_SORT.key;

  const sorted = useMemo(
    () => sortRows(rows, sort, budget),
    [rows, sort, budget],
  );

  // EVERY COLUMN, ALWAYS — the whole registry in group order, as the table
  // drew it before the workspace's lenses cut it to seven. On a phone the
  // middle scrolls sideways; the hint above the table says so.
  const columns = ORDERED_COLUMNS;
  const bands = BANDS;

  function toggleSort(column: ReplacementColumn) {
    setSort((current) =>
      current.key === column.key
        ? {
            key: column.key,
            direction: current.direction === "desc" ? "asc" : "desc",
          }
        : // First click on a new column sorts BEST-first, which is descending
          // for most columns and ascending for price, cards and goals conceded.
          {
            key: column.key,
            direction: column.higherIsBetter === false ? "asc" : "desc",
          },
    );
    // Back to the top of the list: row 60 of a points sort has nothing to do
    // with row 60 of a price sort.
    setVisible(REPLACEMENT_BATCH_SIZE);
  }

  const total = sorted.length;
  const shownRows = sorted.slice(0, visible);
  const hidden = Math.max(0, total - shownRows.length);
  const nextBatch = Math.min(REPLACEMENT_BATCH_SIZE, hidden);
  const sortedColumn = COLUMNS_BY_KEY.get(sort.key);

  return (
    <div>
      {/* The sort and the row count are visual changes with no other
          announcement, so they get one. Polite, not assertive: this is
          confirmation, not an alert. */}
      <p className="sr-only" aria-live="polite">
        {isSuggested
          ? "Suggested players first, then everyone else in the position."
          : sortedColumn
            ? `Sorted by ${sortedColumn.title}, ${
                sort.direction === "desc" ? "highest" : "lowest"
              } first.`
            : ""}{" "}
        {`Showing ${shownRows.length} of ${total}.`}
      </p>

      {/* The way back to the default order once a column has been clicked.
          A real control rather than a column: "suggested" has no value to
          show, only an order. */}
      <div className="mb-2 flex items-center gap-2">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
          Order
        </span>
        <button
          type="button"
          aria-pressed={isSuggested}
          onClick={() => {
            setSort(SUGGESTED_SORT);
            setVisible(REPLACEMENT_BATCH_SIZE);
          }}
          className={`cursor-pointer rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none ${
            isSuggested
              ? "border-orange-500 bg-orange-500 text-greys-950"
              : "border-text-primary/15 text-text-primary/60 hover:text-text-primary"
          }`}
        >
          Suggested first
        </button>
        {!isSuggested && sortedColumn && (
          <span className="text-[12px] text-text-primary/55">
            or by {sortedColumn.title.toLowerCase()} — click a header to change
          </span>
        )}
      </div>

      {/* SAY, ON PHONES ONLY, THAT THE TABLE SCROLLS SIDEWAYS. Thirty-odd
          columns with the player pinned left: nothing on screen says the
          middle moves, and a reader who does not discover it sees four
          columns and concludes we show less than FPL does. Restored from the
          pre-workspace band, where it was the mobile flow's highest risk. */}
      {total > 0 && (
        <p
          aria-hidden="true"
          className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[1px] text-text-primary/55 lg:hidden"
        >
          <span>Scroll the table sideways for every stat</span>
          <span>&rarr;</span>
        </p>
      )}

      {/* THE ONLY HORIZONTAL SCROLLER ON THE PAGE. The body never scrolls
          sideways; this container does. */}
      <div className="overflow-x-auto rounded-[12px] border border-text-primary/[0.07] bg-text-primary/[0.012]">
        <table className="w-full border-collapse text-[12px] font-mono tabular-nums">
          <caption className="sr-only">{caption}</caption>

          <thead>
            {/* Group band. Decorative grouping only — `aria-hidden` because a
                screen reader gets the full column name from each header's own
                title instead, and reading a merged band row aloud before every
                header is noise. */}
            <tr aria-hidden="true">
              <th className={`sticky left-0 z-20 ${STICKY_CELL}`} />
              {bands.map((group, i) => {
                return (
                  <th
                    key={`${group.key}-${i}`}
                    colSpan={group.span}
                    className="border-b border-l border-text-primary/[0.06] px-2 pb-1 pt-2 text-left text-[11px] font-bold uppercase tracking-[0.14em] text-text-primary/30"
                  >
                    {group.label}
                  </th>
                );
              })}
              <th className={`right-0 z-20 ${COMPARE_CELL}`} />
            </tr>

            <tr className="border-b border-text-primary/10">
              <th
                scope="col"
                className={`sticky left-0 z-20 min-w-[168px] px-3 py-2 text-left text-[11px] font-bold uppercase tracking-[0.14em] text-text-primary/45 ${STICKY_CELL}`}
              >
                Player
              </th>

              {columns.map((column) => {
                const active = sort.key === column.key;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    // The machine-readable half of the sort state. Only the
                    // active column gets a direction; the rest are "none".
                    aria-sort={
                      active
                        ? sort.direction === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className={`whitespace-nowrap px-2 py-2 ${
                      column.align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    {/* A REAL BUTTON, not a div with an onClick. Keyboard
                        activation, focus and the announced role all come free,
                        and the whole header is the hit target rather than the
                        arrow. Never disabled: the sort is in memory, so there
                        is no request for a second click to queue behind. */}
                    <button
                      type="button"
                      onClick={() => toggleSort(column)}
                      title={`${column.title} — click to sort`}
                      className={`inline-flex w-full cursor-pointer items-center rounded-[4px] text-[11px] font-bold uppercase tracking-[0.1em] transition-colors duration-150 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none ${
                        column.align === "right" ? "justify-end" : "justify-start"
                      } ${active ? "text-orange-500" : "text-text-primary/45"}`}
                    >
                      {column.label}
                      {active && <SortArrow direction={sort.direction} />}
                    </button>
                  </th>
                );
              })}

              <th
                scope="col"
                className={`right-0 z-20 px-3 py-2 text-right text-[11px] font-bold uppercase tracking-[0.14em] text-text-primary/45 ${COMPARE_CELL}`}
              >
                <span className="sr-only">Compare</span>
              </th>
            </tr>
          </thead>

          <tbody>
            {/* ── The baseline. Heavier rule, inverted tint, never sorted. ── */}
            {outgoingRow && (
              <tr className="border-b-2 border-text-primary/20 bg-text-primary/[0.04]">
                <th
                  scope="row"
                  className={`sticky left-0 z-10 px-3 py-2 text-left font-normal ${STICKY_CELL}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-[4px] bg-orange-500 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-[0.08em] text-[#1A1819]">
                      Now
                    </span>
                    <IdentityCell row={outgoingRow} />
                  </div>
                </th>
                {columns.map((column) => (
                  <Cell key={column.key} column={column} row={outgoingRow} />
                ))}
                <td
                  className={`right-0 z-10 px-3 py-2 text-right ${COMPARE_CELL}`}
                >
                  {/* He is the thing being compared against, so there is
                      nothing here to compare him to. */}
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-text-primary/25">
                    Baseline
                  </span>
                </td>
              </tr>
            )}

            {shownRows.map((row, i) => {
              // A divider before the first row of each "Suggested" group, only
              // while that order is on. Computed per drawn row, so a group that
              // starts in the next batch gets its divider when it appears.
              const group: SuggestGroup | null =
                isSuggested && groupLabels ? suggestGroup(row, budget) : null;
              const previous =
                group !== null && i > 0 ? suggestGroup(shownRows[i - 1], budget) : null;
              const divider =
                group !== null && (i === 0 || previous !== group)
                  ? groupLabels![group]
                  : null;
              return (
              <Fragment key={row.fpl_element_id}>
              {divider && (
                <tr>
                  <th
                    scope="rowgroup"
                    colSpan={columns.length + 2}
                    className={`px-3 pb-1.5 pt-3 text-left font-mono text-[11px] font-bold uppercase tracking-[1.5px] ${
                      group === 0
                        ? "text-orange-500"
                        : "text-text-primary/55"
                    }`}
                  >
                    <span className="sticky left-3">{divider}</span>
                  </th>
                </tr>
              )}
              <tr
                /* Hover changes BACKGROUND ONLY — never size or weight. A row
                   that grows on hover in a table this dense moves the reader's
                   eye line and shifts every row below it. */
                className={`border-b border-text-primary/[0.05] transition-colors duration-150 hover:bg-text-primary/[0.04] motion-reduce:transition-none ${
                  row.isClubBlocked ? "text-text-primary/40" : ""
                }`}
              >
                <th
                  scope="row"
                  className={`sticky left-0 z-10 px-3 py-1.5 text-left font-normal ${STICKY_CELL}`}
                >
                  <IdentityCell row={row} budget={budget} />
                </th>
                {columns.map((column) => (
                  <Cell key={column.key} column={column} row={row} />
                ))}
                <td
                  className={`right-0 z-10 px-3 py-1.5 text-right ${COMPARE_CELL}`}
                >
                  <CompareCell
                    outgoingSlug={outgoingSlug}
                    candidateSlug={row.slug}
                    candidateName={row.web_name}
                    row={row}
                    onCompare={onCompare}
                    comparing={comparingId === row.fpl_element_id}
                  />
                </td>
              </tr>
              </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {hidden > 0 && (
        <button
          type="button"
          // ONE BATCH PER CLICK, never "the rest". Someone who wants everything
          // clicks a few times; someone who wanted a look at row twenty-six is
          // not handed a hundred rows to scroll past to reach the reach band
          // below. The count in the label says how far the click goes. No
          // request behind it — the rows are already here.
          onClick={() => setVisible((v) => v + REPLACEMENT_BATCH_SIZE)}
          className="mt-2 w-full cursor-pointer rounded-[10px] border border-text-primary/[0.08] bg-text-primary/[0.02] py-2 font-mono text-[12px] font-bold uppercase tracking-[0.12em] text-text-primary/55 transition-colors duration-150 hover:border-text-primary/20 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
        >
          {`Show ${nextBatch} more — ${shownRows.length} of ${total} shown`}
        </button>
      )}
    </div>
  );
}
