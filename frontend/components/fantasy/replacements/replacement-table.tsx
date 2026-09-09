"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import {
  COLUMN_GROUPS,
  REPLACEMENT_COLUMNS,
  defaultCell,
  type ReplacementColumn,
} from "./columns";

/**
 * The replacement table: one row per candidate, every column sortable.
 *
 * THE ONLY CLIENT COMPONENT IN THE SET. It receives rows as props and fetches
 * nothing — sorting is a `useMemo` over an array that is already in memory, so
 * a click reorders eighty rows without touching the network or the URL. The
 * band around it, the panel above it and every cell's contents are rendered on
 * the server.
 *
 *
 * SORTING IS WINDOWS-EXPLORER SORTING, AND THAT IS A SPECIFIC CHOICE.
 *
 * Click a header, the table orders by it, best end first. Click the same one
 * again, it reverses. TWO states, not three: a third "back to default" state
 * means every third click appears to do nothing, and nobody has ever wanted it.
 *
 * "Best first" is not "descending". The first click on Price puts the cheapest
 * on top, because a list of transfer targets is a list of things you are
 * deciding whether to afford. The first click on Form puts the best form on
 * top. Both are the useful end, and `higherIsBetter` in the registry is where
 * each column says which end that is. The arrow shows the real direction of
 * the data, so nothing is hidden by this.
 *
 *
 * THE PINNED BASELINE ROW IS THE POINT OF THE WHOLE TABLE.
 *
 * The player being replaced sits at the top, under a heavier rule, and never
 * moves when the sort changes. Every column below him is then a comparison
 * rather than a list — the reason to sort by xG is to see who beats HIS xG,
 * and a baseline that sorted itself into the middle of the results would
 * answer a different question.
 *
 *
 * TWO STICKY COLUMNS, LEFT AND RIGHT.
 *
 * Thirty columns do not fit on any screen, so the body scrolls sideways inside
 * its own container — never the page. The identity cell sticks left so you
 * always know whose row you are reading, and Compare sticks right so acting on
 * a row never requires scrolling back. Both need an opaque background: a
 * translucent sticky cell shows the scrolling cells sliding underneath it.
 */

type SortDirection = "asc" | "desc";

interface SortState {
  key: string;
  direction: SortDirection;
}

/** Total points, best first — the same order the RPC returns. */
const DEFAULT_SORT: SortState = { key: "total_points", direction: "desc" };

/**
 * How many rows render before "show all".
 *
 * NOT VIRTUALISATION. The house guidance is to virtualise past ~50 items, and
 * a windowing library would be the answer if this were an unbounded feed. It
 * is not: a position's candidate list is 60–100 rows, the answer is in the
 * first fifty of a sorted list, and a virtualiser would add a dependency, break
 * ctrl-F over the table and complicate the sticky columns to save one render of
 * fifty simple rows.
 */
const INITIAL_ROWS = 50;

/** Opaque, because the scrolling body passes underneath these. */
const STICKY_CELL = "bg-bg-primary";

function SortArrow({ direction }: { direction: SortDirection }) {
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
}: {
  outgoingSlug: string | null;
  candidateSlug: string | null;
  candidateName: string;
}) {
  const base =
    "inline-flex h-7 items-center rounded-[7px] border px-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em] transition-colors motion-reduce:transition-none";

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
      className={`${base} cursor-pointer border-text-primary/15 text-text-primary/70 hover:border-accent/60 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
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

function IdentityCell({ row }: { row: FplCandidate }) {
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
              className="ml-1 text-result-loss"
            >
              · 3 max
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

export function FplReplacementTable({
  rows,
  outgoingRow,
  outgoingSlug,
  caption,
}: {
  rows: FplCandidate[];
  /** The pinned baseline. Null only if the ingest lost him mid-render. */
  outgoingRow: FplCandidate | null;
  outgoingSlug: string | null;
  /** Describes the table for screen readers — the band's own heading. */
  caption: string;
}) {
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [showAll, setShowAll] = useState(false);

  const columnsByKey = useMemo(
    () => new Map(REPLACEMENT_COLUMNS.map((c) => [c.key, c])),
    [],
  );

  const sorted = useMemo(() => {
    const column = columnsByKey.get(sort.key);
    if (!column) return rows;

    const factor = sort.direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = column.value(a);
      const bv = column.value(b);

      // NULLS LAST IN BOTH DIRECTIONS. A player with no xG recorded must never
      // top an xG sort — ascending OR descending. Sorting them as 0 or as
      // -Infinity would do exactly that at one end or the other, so absence is
      // taken out of the comparison entirely.
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;

      if (typeof av === "string" || typeof bv === "string") {
        return String(av).localeCompare(String(bv)) * factor;
      }
      return (av - bv) * factor;
    });
  }, [rows, sort, columnsByKey]);

  const visible = showAll ? sorted : sorted.slice(0, INITIAL_ROWS);
  const hidden = sorted.length - visible.length;

  function toggleSort(column: ReplacementColumn) {
    setSort((current) => {
      if (current.key === column.key) {
        return {
          key: column.key,
          direction: current.direction === "desc" ? "asc" : "desc",
        };
      }
      // First click on a new column sorts BEST-first, which is descending for
      // most columns and ascending for price, cards and goals conceded.
      return {
        key: column.key,
        direction: column.higherIsBetter === false ? "asc" : "desc",
      };
    });
  }

  const sortedColumn = columnsByKey.get(sort.key);

  return (
    <div>
      {/* The sort is a visual change with no other announcement, so it gets
          one. Polite, not assertive: it is confirmation, not an alert. */}
      <p className="sr-only" aria-live="polite">
        {sortedColumn
          ? `Sorted by ${sortedColumn.title}, ${
              sort.direction === "desc" ? "highest" : "lowest"
            } first.`
          : ""}
      </p>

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
              {COLUMN_GROUPS.map((group) => {
                const span = REPLACEMENT_COLUMNS.filter(
                  (c) => c.group === group.key,
                ).length;
                if (span === 0) return null;
                return (
                  <th
                    key={group.key}
                    colSpan={span}
                    className="border-b border-l border-text-primary/[0.06] px-2 pb-1 pt-2 text-left text-[11px] font-bold uppercase tracking-[0.14em] text-text-primary/30"
                  >
                    {group.label}
                  </th>
                );
              })}
              <th className={`sticky right-0 z-20 ${STICKY_CELL}`} />
            </tr>

            <tr className="border-b border-text-primary/10">
              <th
                scope="col"
                className={`sticky left-0 z-20 min-w-[168px] px-3 py-2 text-left text-[11px] font-bold uppercase tracking-[0.14em] text-text-primary/45 ${STICKY_CELL}`}
              >
                Player
              </th>

              {COLUMN_GROUPS.flatMap((group) =>
                REPLACEMENT_COLUMNS.filter((c) => c.group === group.key),
              ).map((column) => {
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
                        arrow. */}
                    <button
                      type="button"
                      onClick={() => toggleSort(column)}
                      title={`${column.title} — click to sort`}
                      className={`inline-flex w-full cursor-pointer items-center rounded-[4px] text-[11px] font-bold uppercase tracking-[0.1em] transition-colors duration-150 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none ${
                        column.align === "right" ? "justify-end" : "justify-start"
                      } ${active ? "text-accent" : "text-text-primary/45"}`}
                    >
                      {column.label}
                      {active && <SortArrow direction={sort.direction} />}
                    </button>
                  </th>
                );
              })}

              <th
                scope="col"
                className={`sticky right-0 z-20 px-3 py-2 text-right text-[11px] font-bold uppercase tracking-[0.14em] text-text-primary/45 ${STICKY_CELL}`}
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
                    <span className="rounded-[4px] bg-accent px-1.5 py-0.5 text-[10px] font-black uppercase tracking-[0.08em] text-[#1A1819]">
                      Now
                    </span>
                    <IdentityCell row={outgoingRow} />
                  </div>
                </th>
                {COLUMN_GROUPS.flatMap((group) =>
                  REPLACEMENT_COLUMNS.filter((c) => c.group === group.key),
                ).map((column) => (
                  <Cell key={column.key} column={column} row={outgoingRow} />
                ))}
                <td
                  className={`sticky right-0 z-10 px-3 py-2 text-right ${STICKY_CELL}`}
                >
                  {/* He is the thing being compared against, so there is
                      nothing here to compare him to. */}
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-text-primary/25">
                    Baseline
                  </span>
                </td>
              </tr>
            )}

            {visible.map((row) => (
              <tr
                key={row.fpl_element_id}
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
                  <IdentityCell row={row} />
                </th>
                {COLUMN_GROUPS.flatMap((group) =>
                  REPLACEMENT_COLUMNS.filter((c) => c.group === group.key),
                ).map((column) => (
                  <Cell key={column.key} column={column} row={row} />
                ))}
                <td
                  className={`sticky right-0 z-10 px-3 py-1.5 text-right ${STICKY_CELL}`}
                >
                  <CompareCell
                    outgoingSlug={outgoingSlug}
                    candidateSlug={row.slug}
                    candidateName={row.web_name}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="mt-2 w-full cursor-pointer rounded-[10px] border border-text-primary/[0.08] bg-text-primary/[0.02] py-2 font-mono text-[12px] font-bold uppercase tracking-[0.12em] text-text-primary/55 transition-colors duration-150 hover:border-text-primary/20 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none"
        >
          Show all {sorted.length} — {hidden} more
        </button>
      )}
    </div>
  );
}
