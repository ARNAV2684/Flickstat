"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import {
  loadFplReplacementPage,
  type FplReplacementRequest,
} from "@/lib/actions/fpl-replacements";
import type { FplCandidate, FplCandidatePage } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import {
  REPLACEMENT_PAGE_SIZE,
  type ReplacementBand,
  type ReplacementSort,
} from "@/lib/utils/fpl-replacements";
import {
  COLUMN_GROUPS,
  REPLACEMENT_COLUMNS,
  defaultCell,
  type ReplacementColumn,
} from "./columns";

/**
 * The replacement table: twenty candidates at a time, every column sortable.
 *
 * IT FETCHES NOW, AND THAT IS THE 0124 CHANGE. It used to receive every
 * candidate for the position — sixty to a hundred rows, each carrying two
 * full-season trend series — and do all of its work in memory: sort with a
 * `useMemo`, slice to fifty, reveal the rest on a click. Now it receives one
 * page and asks `loadFplReplacementPage` for the next one when the reader asks
 * for it.
 *
 *
 * WHY THE SORT WENT TO THE SERVER WITH THE PAGING.
 *
 * The two are one decision. A client holding twenty of eighty rows cannot
 * order the eighty: sorting what it has by xG puts the best xG among THOSE
 * twenty on top and leaves the actual leader unfetched on page four. So the
 * order is a parameter of the request, the RPC applies it before the limit,
 * and a header click costs a round trip. That is the price of not lying about
 * the top of the list.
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
 * NOTHING LOADS UNTIL IT IS ASKED FOR.
 *
 * No scroll sentinel, no IntersectionObserver, no prefetch of page two in the
 * background: rows are requested when the button under the table is clicked,
 * and never otherwise. Reaching the bottom of a list is something people do by
 * accident on the way somewhere else; clicking a button is not.
 *
 * THE ROWS ON SCREEN SURVIVE THE WAIT. A re-sort keeps the previous page
 * visible under `aria-busy` until the new one lands, which reads as the table
 * updating rather than as the page reloading — the same choice the section
 * above makes for the same reason. A failed request keeps them too, and says
 * so underneath: throwing away rows the reader was reading is the one thing a
 * failure must not do.
 *
 *
 * THE PINNED BASELINE ROW IS THE POINT OF THE WHOLE TABLE.
 *
 * The player being replaced sits at the top, under a heavier rule, and never
 * moves when the sort changes — he is fetched by id (see `fetchBaseline`),
 * separately from the page, precisely so that paging can never lose him. Every
 * column below him is then a comparison rather than a list: the reason to sort
 * by xG is to see who beats HIS xG.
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

/** Every column, flattened into render order once instead of per row. */
const ORDERED_COLUMNS: ReplacementColumn[] = COLUMN_GROUPS.flatMap((group) =>
  REPLACEMENT_COLUMNS.filter((c) => c.group === group.key),
);

export function FplReplacementTable({
  page,
  band,
  request,
  outgoingRow,
  outgoingSlug,
  caption,
}: {
  /** The first page, rendered on the server. Later ones are fetched here. */
  page: FplCandidatePage;
  /** Which of the two tables this is — half of what a later page asks for. */
  band: ReplacementBand;
  /** The other half: which player, which gameweek, which reach step. */
  request: FplReplacementRequest;
  /** The pinned baseline. Null only if the ingest lost him mid-render. */
  outgoingRow: FplCandidate | null;
  outgoingSlug: string | null;
  /** Describes the table for screen readers — the band's own heading. */
  caption: string;
}) {
  const [rows, setRows] = useState<FplCandidate[]>(page.rows);
  // THE ORDER `rows` ARE ACTUALLY IN, which is not the same as the order that
  // has been asked for. A header click is a round trip that can fail, and a
  // header showing "sorted by xG" over rows still in points order is a table
  // lying about itself. `pendingSort` is what is in flight; it is what the
  // headers show while it is, and it is dropped rather than kept on a failure,
  // so the arrow snaps back to the order the reader is actually looking at.
  const [sort, setSort] = useState<ReplacementSort>(page.sort);
  const [pendingSort, setPendingSort] = useState<ReplacementSort | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  // BACK TO THE SERVER'S FIRST PAGE WHEN THE SECTION FETCHES A NEW ONE. A new
  // `page` object means a new selection, gameweek or reach step — a different
  // list of players — and carrying sixty loaded rows of the last player onto
  // it would show somebody else's replacements under his name.
  //
  // Adjusted during render rather than in an effect, which is the documented
  // way to reset state on a prop change: React re-runs this component before
  // committing, so the new list's first paint is already its first page. An
  // effect would paint the previous rows once first.
  const [pageSeen, setPageSeen] = useState(page);
  if (page !== pageSeen) {
    setPageSeen(page);
    setRows(page.rows);
    setSort(page.sort);
    setPendingSort(null);
    setStatus("idle");
  }

  // A Server Action cannot be aborted, so staleness is handled on arrival:
  // three fast header clicks leave three calls in flight and only the last
  // one's rows may land. Without this the slowest response wins and the table
  // ends up in an order no header is showing as active.
  const latestRequest = useRef(0);

  const columnsByKey = useMemo(
    () => new Map(REPLACEMENT_COLUMNS.map((c) => [c.key, c])),
    [],
  );

  async function fetchPage(nextSort: ReplacementSort, offset: number) {
    const token = ++latestRequest.current;
    setStatus("loading");

    const result = await loadFplReplacementPage({
      request,
      band,
      sort: nextSort,
      offset,
    }).catch(() => ({ state: "unavailable" }) as const);

    if (token !== latestRequest.current) return;

    if (result.state !== "ok") {
      setPendingSort(null);
      setStatus("error");
      return;
    }

    setStatus("idle");
    setPendingSort(null);
    setSort(result.page.sort);
    setRows((current) =>
      // APPEND FOR A LOAD-MORE, REPLACE FOR A RE-SORT — the offset says which.
      // The dedupe is not paranoia: a price change between two requests can
      // move a player across the band boundary, and a row rendered twice with
      // the same key is a React error rather than a cosmetic one.
      offset === 0
        ? result.page.rows
        : dedupe([...current, ...result.page.rows]),
    );
  }

  function toggleSort(column: ReplacementColumn) {
    const current = pendingSort ?? sort;
    const next: ReplacementSort =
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
          };

    // Back to the top of the list: page four of a points sort has nothing to
    // do with page four of a price sort, and keeping the offset would open the
    // new order somewhere in its middle.
    setPendingSort(next);
    void fetchPage(next, 0);
  }

  const total = pageSeen.total;
  const hidden = Math.max(0, total - rows.length);
  const nextPage = Math.min(REPLACEMENT_PAGE_SIZE, hidden);
  // What the headers show: the requested order while one is in flight, the
  // real one the rest of the time.
  const shownSort = pendingSort ?? sort;
  const sortedColumn = columnsByKey.get(shownSort.key);
  const isLoading = status === "loading";

  return (
    <div>
      {/* The sort and the row count are visual changes with no other
          announcement, so they get one. Polite, not assertive: this is
          confirmation, not an alert. */}
      <p className="sr-only" aria-live="polite">
        {sortedColumn
          ? `Sorted by ${sortedColumn.title}, ${
              shownSort.direction === "desc" ? "highest" : "lowest"
            } first.`
          : ""}{" "}
        {isLoading ? "Loading." : `Showing ${rows.length} of ${total}.`}
      </p>

      {/* THE ONLY HORIZONTAL SCROLLER ON THE PAGE. The body never scrolls
          sideways; this container does. */}
      <div
        aria-busy={isLoading}
        className={`overflow-x-auto rounded-[12px] border border-text-primary/[0.07] bg-text-primary/[0.012] transition-opacity duration-150 motion-reduce:transition-none ${
          isLoading ? "opacity-60" : ""
        }`}
      >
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
              <th className={`right-0 z-20 ${COMPARE_CELL}`} />
            </tr>

            <tr className="border-b border-text-primary/10">
              <th
                scope="col"
                className={`sticky left-0 z-20 min-w-[168px] px-3 py-2 text-left text-[11px] font-bold uppercase tracking-[0.14em] text-text-primary/45 ${STICKY_CELL}`}
              >
                Player
              </th>

              {ORDERED_COLUMNS.map((column) => {
                const active = shownSort.key === column.key;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    // The machine-readable half of the sort state. Only the
                    // active column gets a direction; the rest are "none".
                    aria-sort={
                      active
                        ? shownSort.direction === "asc"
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
                        arrow. Disabled while a fetch is out: a second sort
                        queued behind the first only produces a table whose
                        order the reader did not watch happen. */}
                    <button
                      type="button"
                      onClick={() => toggleSort(column)}
                      disabled={isLoading}
                      title={`${column.title} — click to sort`}
                      className={`inline-flex w-full items-center rounded-[4px] text-[11px] font-bold uppercase tracking-[0.1em] transition-colors duration-150 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-wait motion-reduce:transition-none ${
                        isLoading ? "" : "cursor-pointer"
                      } ${
                        column.align === "right" ? "justify-end" : "justify-start"
                      } ${active ? "text-orange-500" : "text-text-primary/45"}`}
                    >
                      {column.label}
                      {active && <SortArrow direction={shownSort.direction} />}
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
                {ORDERED_COLUMNS.map((column) => (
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

            {rows.map((row) => (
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
                {ORDERED_COLUMNS.map((column) => (
                  <Cell key={column.key} column={column} row={row} />
                ))}
                <td
                  className={`right-0 z-10 px-3 py-1.5 text-right ${COMPARE_CELL}`}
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

      {status === "error" && (
        <p
          role="status"
          className="mt-2 rounded-[10px] border border-result-loss/25 bg-result-loss/[0.06] px-3 py-2 text-[12.5px] text-text-primary/60"
        >
          That didn&apos;t load — the rows above are still the ones we fetched.
          Try the button again.
        </p>
      )}

      {hidden > 0 && (
        <button
          type="button"
          // ONE PAGE PER CLICK, never "the rest". Someone who wants everything
          // clicks four times; someone who wanted a look at row twenty-one is
          // not handed eighty rows to scroll past to reach the reach band
          // below. The count in the label says how far the click goes, and the
          // offset is what we hold rather than a page number — the two agree
          // only while nothing has failed, and this one is always right.
          onClick={() => void fetchPage(sort, rows.length)}
          disabled={isLoading}
          className={`mt-2 w-full rounded-[10px] border border-text-primary/[0.08] bg-text-primary/[0.02] py-2 font-mono text-[12px] font-bold uppercase tracking-[0.12em] text-text-primary/55 transition-colors duration-150 hover:border-text-primary/20 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-wait motion-reduce:transition-none ${
            isLoading ? "" : "cursor-pointer"
          }`}
        >
          {isLoading
            ? "Loading…"
            : `Load ${nextPage} more — ${rows.length} of ${total} shown`}
        </button>
      )}
    </div>
  );
}

/** First occurrence of each element id wins. See the note at the call site. */
function dedupe(rows: FplCandidate[]): FplCandidate[] {
  const seen = new Set<number>();
  return rows.filter((row) => {
    if (seen.has(row.fpl_element_id)) return false;
    seen.add(row.fpl_element_id);
    return true;
  });
}
