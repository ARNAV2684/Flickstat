"use client";

import Link from "next/link";
import { ChevronDown, Lock, Search, Star } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { ScrollFade } from "@/components/ui/scroll-fade";
import { setFplWatched } from "@/lib/actions/fpl-watchlist";
import type { FplPriceBoard } from "@/lib/queries/fpl-prices";
import { cn } from "@/lib/utils";
import {
  NO_PRICE_FILTERS,
  filterPriceRows,
  isPriceLocked,
  nextPriceDeadline,
  priceForecast,
  sortByLikelihood,
  type PriceFilters,
  PRICE_BATCH,
} from "@/lib/utils/fpl-prices";
import { PRICE_GRID, PriceRow } from "./price-row";
import { LinkTeamCta, PriceSummary } from "./price-summary";

/**
 * The price-change board: summary, tabs, filters and the list.
 *
 * EVERY ROW ARRIVES AT ONCE AND THIRTY ARE DRAWN. Search and the filters have
 * to reach all ~690 players, and the rows are small; what is expensive is
 * drawing them and loading their photos, so that is what "Show more" meters.
 */

const BATCH = PRICE_BATCH;
const PATH = "/fantasy/fpl-price-changes";
const POSITIONS = [
  ["GKP", "Goalkeepers"],
  ["DEF", "Defenders"],
  ["MID", "Midfielders"],
  ["FWD", "Forwards"],
] as const;

export type PriceView = "all" | "watchlist" | "squad";

/** The reader's squad, or why there isn't one. */
export type PriceSquad =
  | { state: "unlinked" }
  | { state: "unavailable"; message: string }
  | { state: "ok"; codes: number[]; gameweek: string };

export function PriceBoard({
  board,
  now,
  signedIn,
  initialWatchlist,
  squad,
  initialView,
  initial,
  readOnly = false,
}: {
  board: FplPriceBoard;
  /** The server's clock, so both renders agree on which update is next. */
  now: number;
  signedIn: boolean;
  /** Null when it could not be read. */
  initialWatchlist: number[] | null;
  squad: PriceSquad;
  initialView: PriceView;
  /** Open with these filters set and this many rows shown (the viz API's
   *  embeds, lib/viz/fpl-price-board.ts). The site never passes it. */
  initial?: { filters?: Partial<PriceFilters>; visible?: number };
  /** The viz API's board: every player, no squad block, no view tabs, no
   *  stars. Those belong to a signed-in reader, not a shared picture. */
  readOnly?: boolean;
}) {
  const [view, setView] = useState<PriceView>(initialView);
  const [filters, setFilters] = useState<PriceFilters>(() => ({ ...NO_PRICE_FILTERS, ...initial?.filters }));
  const [visible, setVisible] = useState(initial?.visible ?? BATCH);
  const [watched, setWatched] = useState(() => new Set(initialWatchlist ?? []));
  const [saveFailed, setSaveFailed] = useState(false);

  const deadline = nextPriceDeadline(board.deadlines, now);
  const cutoff = deadline ? Date.parse(deadline) : now;

  const sorted = useMemo(
    () => sortByLikelihood(board.rows, cutoff),
    [board.rows, cutoff],
  );
  const clubs = useMemo(
    () =>
      [...new Map(board.rows.map((r) => [r.clubShort, r.club]))]
        .filter(([short]) => short)
        .sort((a, b) => a[1].localeCompare(b[1])),
    [board.rows],
  );
  const squadRows = useMemo(() => {
    if (squad.state !== "ok") return [];
    const codes = new Set(squad.codes);
    return sorted.filter((r) => codes.has(r.code));
  }, [sorted, squad]);

  const lockedCount = sorted.filter((r) => isPriceLocked(r, cutoff)).length;
  const anyForecast = sorted.some((r) => priceForecast(r, cutoff) !== null);

  const inView =
    view === "squad"
      ? squadRows
      : view === "watchlist"
        ? sorted.filter((r) => watched.has(r.code))
        : sorted;
  const shown = filterPriceRows(inView, filters, cutoff);
  const hidden = Math.max(0, shown.length - visible);

  // Any change to what is listed starts again from the first thirty.
  function filter(next: Partial<PriceFilters>) {
    setFilters((f) => ({ ...f, ...next }));
    setVisible(BATCH);
  }
  function open(next: PriceView) {
    setView(next);
    setVisible(BATCH);
  }

  async function toggleWatch(code: number, on: boolean) {
    const apply = (add: boolean) =>
      setWatched((prev) => {
        const next = new Set(prev);
        if (add) next.add(code);
        else next.delete(code);
        return next;
      });
    apply(on);
    setSaveFailed(false);
    // A dropped connection rejects rather than returning { ok: false }.
    const ok = await setFplWatched(code, on).then(
      (r) => r.ok,
      () => false,
    );
    if (!ok) {
      apply(!on);
      setSaveFailed(true);
    }
  }

  const signInHref = `/login?next=${encodeURIComponent(`${PATH}?view=watchlist`)}`;

  // A tab that has nothing to list says why instead of showing an empty table.
  let notice: ReactNode = null;
  if (view === "watchlist" && !signedIn) {
    notice = (
      <p className="text-body-medium text-text-primary/70">
        <Link href={signInHref} className="text-orange-500 underline underline-offset-2">
          Sign in
        </Link>{" "}
        to track players, in your squad or not, and find them here on any device.
      </p>
    );
  } else if (view === "watchlist" && initialWatchlist === null && watched.size === 0) {
    notice = (
      <p className="text-body-medium text-text-primary/70">
        We couldn&apos;t load your watchlist. Refresh to try again.
      </p>
    );
  } else if (view === "watchlist" && watched.size === 0) {
    notice = (
      <p className="text-body-medium text-text-primary/70">
        You aren&apos;t tracking anyone yet. Tap the star beside any player to
        add him.
      </p>
    );
  } else if (view === "squad" && squad.state === "unlinked") {
    notice = <LinkTeamCta />;
  } else if (view === "squad" && squad.state === "unavailable") {
    notice = (
      <p className="text-body-medium text-text-primary/70">{squad.message}</p>
    );
  }

  const chip = (on: boolean) =>
    cn(
      "inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-label-small transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 lg:min-h-9",
      on
        ? "border-transparent bg-text-primary text-bg-primary"
        : "border-text-primary/[0.1] text-text-primary/70 hover:border-text-primary/25 hover:text-text-primary",
    );

  return (
    <div>
      <PriceSummary
        deadline={deadline}
        deadlines={board.deadlines}
        updatedAt={board.updatedAt}
        now={now}
        cutoff={cutoff}
        rows={board.rows}
        squad={readOnly ? { state: "none" } : squad.state === "ok" ? { state: "ok", rows: squadRows } : squad}
      />

      <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {readOnly ? <span /> : (
        <div
          role="group"
          aria-label="Which players"
          className="flex rounded-full border border-text-primary/[0.08] p-1"
        >
          {(
            [
              ["all", "All players"],
              ["watchlist", "Watchlist"],
              ["squad", "My squad"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => open(key)}
              className={cn(
                "inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-label-small transition-colors focus-visible:outline-2 focus-visible:outline-orange-500 md:flex-none lg:min-h-9",
                view === key
                  ? "bg-text-primary text-bg-primary"
                  : "text-text-primary/65 hover:text-text-primary",
              )}
            >
              {key === "watchlist" && (
                <Star aria-hidden="true" className="size-3.5" />
              )}
              {label}
            </button>
          ))}
        </div>
        )}

        <label className="flex min-h-11 items-center gap-2 rounded-full border border-text-primary/[0.1] px-4 focus-within:border-text-primary/30 md:w-72">
          <Search aria-hidden="true" className="size-4 shrink-0 text-text-primary/50" />
          <span className="sr-only">Search player</span>
          <input
            type="search"
            value={filters.search}
            onChange={(e) => filter({ search: e.target.value })}
            placeholder="Search player…"
            // 16px on a phone: iOS zooms the page into anything smaller.
            className="w-full min-w-0 bg-transparent text-body-large text-text-primary placeholder:text-text-primary/45 focus:outline-none md:text-body-medium"
          />
        </label>
      </div>

      {/* 4px of padding, cancelled by the margins: the scroller clips, and a
          chip's focus ring reaches 4px past its edge. */}
      <ScrollFade className="-mx-1 mt-2 -mb-1 flex gap-2 overflow-x-auto p-1 hide-scrollbar">
        {(
          [
            ["all", "All"],
            ["rising", "Rising"],
            ["falling", "Falling"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={filters.direction === key}
            onClick={() => filter({ direction: key })}
            className={chip(filters.direction === key)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={filters.likelyOnly}
          onClick={() => filter({ likelyOnly: !filters.likelyOnly })}
          className={chip(filters.likelyOnly)}
        >
          Likely tonight
        </button>
        <FilterSelect
          label="Position"
          value={filters.position}
          onChange={(position) => filter({ position })}
          all="All positions"
          options={POSITIONS}
          className={chip(filters.position !== "")}
        />
        <FilterSelect
          label="Club"
          value={filters.club}
          onChange={(club) => filter({ club })}
          all="All clubs"
          options={clubs}
          className={chip(filters.club !== "")}
        />
        <button
          type="button"
          aria-pressed={filters.lockedOnly}
          onClick={() => filter({ lockedOnly: !filters.lockedOnly })}
          className={chip(filters.lockedOnly)}
        >
          <Lock aria-hidden="true" className="size-3.5" />
          Locked ({lockedCount})
        </button>
      </ScrollFade>

      <div aria-live="polite">
        {saveFailed && (
          <p className="mt-3 text-body-medium text-red-700 dark:text-result-loss">
            That star didn&apos;t save. Please try again.
          </p>
        )}
      </div>

      {view === "squad" && squad.state === "ok" && (
        <p className="mt-4 text-body-small text-text-primary/60">
          Squad as of {squad.gameweek}. FPL only shares a squad once its deadline
          passes, so transfers you have made since aren&apos;t here yet.
        </p>
      )}
      {view === "all" && !anyForecast && (
        <p className="mt-4 text-body-small text-text-primary/60">
          Nobody is projected to change price tonight. These are the closest.
        </p>
      )}

      <div className="mt-4 overflow-hidden rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015]">
        {notice ? (
          <div className="px-4 py-8 md:px-6">{notice}</div>
        ) : shown.length === 0 ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-8 md:px-6">
            <p className="text-body-medium text-text-primary/70">
              No players match.
            </p>
            <button
              type="button"
              onClick={() => filter(NO_PRICE_FILTERS)}
              className={chip(false)}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <div
              // Every value in a row carries its own label for a screen reader.
              aria-hidden="true"
              className={cn(
                "hidden items-center py-2.5 pr-4 pl-1 text-label-small text-text-primary/55 lg:grid",
                PRICE_GRID,
              )}
            >
              <span />
              <span>Player</span>
              <span>Price</span>
              <span>Progress to change</span>
              <span>Forecast</span>
              <span className="text-right">Owned</span>
            </div>
            <ul>
              {shown.slice(0, visible).map((row) => (
                <PriceRow
                  key={row.code}
                  row={row}
                  cutoff={cutoff}
                  watched={watched.has(row.code)}
                  onToggleWatch={signedIn ? toggleWatch : null}
                  signInHref={signInHref}
                  readOnly={readOnly}
                />
              ))}
            </ul>
          </>
        )}
      </div>

      {!notice && hidden > 0 && (
        <button
          type="button"
          onClick={() => setVisible((v) => v + BATCH)}
          className="mt-3 min-h-11 w-full cursor-pointer rounded-[10px] border border-text-primary/[0.08] bg-text-primary/[0.02] text-label-small text-text-primary/70 transition-colors hover:border-text-primary/20 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
        >
          Show {Math.min(BATCH, hidden)} more · {visible} of {shown.length} shown
        </button>
      )}
    </div>
  );
}

/** A native select drawn as a filter chip. */
function FilterSelect({
  label,
  value,
  onChange,
  all,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  all: string;
  options: readonly (readonly [value: string, label: string])[];
  className: string;
}) {
  return (
    <span className="relative shrink-0">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // A browser can leave the focus ring on a select after a mouse pick,
        // unlike a button. Marked here so only keyboard focus draws it.
        onPointerDown={(e) => {
          e.currentTarget.dataset.pointer = "";
        }}
        onKeyDown={(e) => {
          delete e.currentTarget.dataset.pointer;
        }}
        onBlur={(e) => {
          delete e.currentTarget.dataset.pointer;
        }}
        className={cn(
          className,
          "appearance-none bg-transparent pr-9 data-pointer:focus-visible:outline-none",
          value && "bg-text-primary",
        )}
      >
        {/* The open list is drawn by the browser and does not inherit the
            chip's colours, so each option states its own. */}
        <option value="" className="bg-bg-primary text-text-primary">
          {all}
        </option>
        {options.map(([v, text]) => (
          <option key={v} value={v} className="bg-bg-primary text-text-primary">
            {text}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2",
          value ? "text-bg-primary" : "text-text-primary/55",
        )}
      />
    </span>
  );
}
