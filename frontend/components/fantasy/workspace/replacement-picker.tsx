"use client";

import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { overBudgetBy } from "@/lib/utils/fpl-suggest";
import { FplReplacementList } from "../replacements/replacement-list";
import { FplReplacementTable } from "../replacements/replacement-table";
import { positionPlural, type ReplacementList } from "./use-replacement-list";
import { FplWorkspaceToolbar } from "./workspace-toolbar";

/**
 * The controls, the list and its counts: the half of the replacements view the
 * desktop and the phone share. The desktop puts the chosen player beside it;
 * the phone opens him in a layer on top.
 *
 * `layout` IS THE ONE DIFFERENCE. The desktop draws the short list. The phone
 * draws the table of every stat, which is wider than the screen and swipes
 * sideways inside the drawer. Everything around the table is `STILL`, so it
 * stays where it is meanwhile.
 */

/** Beside a sideways scroll: as wide as the screen, and not going with it. */
export const STILL = "sticky left-0 w-[100cqw] px-3";
/** The parent of `STILL` blocks. They only hold within its width. */
export const STILL_WITHIN = "flex w-max min-w-full flex-col gap-3";

export function FplReplacementPicker({
  list,
  position,
  selectedId,
  onSelect,
  layout = "list",
}: {
  list: ReplacementList;
  /** "MID", known before the list has loaded where the caller has it. */
  position: string | null;
  selectedId: number | null;
  onSelect: (row: FplCandidate) => void;
  layout?: "list" | "table";
}) {
  const { band, ok, rows } = list;
  const plural = positionPlural(position);
  const isTable = layout === "table";
  const block = isTable ? STILL : "";
  const Rows = isTable ? FplReplacementTable : FplReplacementList;

  if (band !== null && !ok) {
    return (
      <div className={block}>
        <Notice>
          {band.state === "unknown_player"
            ? "We don’t hold a profile for this player yet. FPL added him more recently than our last import."
            : "We couldn’t load replacements just now. Pick him again in a moment."}
        </Notice>
      </div>
    );
  }

  return (
    <div className={isTable ? STILL_WITHIN : "flex min-w-0 flex-col gap-3"}>
      <div className={block}>
        <FplWorkspaceToolbar
          query={list.query}
          onQuery={list.setQuery}
          club={list.club}
          onClub={list.setClub}
          clubs={list.clubs}
          reach={list.reach}
          onReach={list.changeReach}
          sort={list.sort}
          onSort={list.setSort}
          position={position ?? ""}
          positionPlural={plural}
        />
      </div>

      {list.stretchFailed && (
        <p
          role="status"
          className={`text-body-small text-text-primary/70 ${block}`}
        >
          We couldn’t load the players up to £{list.reach.toFixed(1)}m over
          budget just now. Pick it again in a moment.
        </p>
      )}

      {/* The cut-off column shows that the table moves. This says it. */}
      {isTable && rows.length > 0 && (
        <p
          aria-hidden="true"
          className={`-mb-2 flex items-center gap-1 text-body-small text-text-primary/65 ${block}`}
        >
          Swipe sideways for every stat
          <ArrowRight className="size-3.5" />
        </p>
      )}

      {!ok ? (
        <div className={block}>
          <ListSkeleton />
        </div>
      ) : rows.length === 0 ? (
        <div className={block}>
          <EmptyList list={list} budget={ok.budget} plural={plural} />
        </div>
      ) : (
        <div
          aria-busy={list.stretchStale}
          className={`transition-opacity duration-150 motion-reduce:transition-none ${
            list.stretchStale ? "opacity-70" : ""
          }`}
        >
          <Rows
            rows={rows}
            visible={list.visible}
            onShowMore={list.showMore}
            sort={list.sort}
            onSort={list.setSort}
            outgoing={ok.outgoingRow}
            budget={ok.budget}
            positionPlural={plural}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        </div>
      )}

      {ok && (
        <div className={block}>
          <Counts list={list} budget={ok.budget} />
        </div>
      )}
    </div>
  );
}

function Counts({ list, budget }: { list: ReplacementList; budget: number }) {
  const inBudget = list.rows.filter((r) => overBudgetBy(r, budget) <= 0).length;
  return (
    <p className="text-body-small text-text-primary/65">
      {inBudget} in budget
      {list.reach !== 0 &&
        ` · ${list.rows.length - inBudget} up to £${list.reach.toFixed(1)}m over`}
      {list.hiddenByFilters > 0 &&
        ` · ${list.hiddenByFilters} hidden by search or club`}
    </p>
  );
}

function EmptyList({
  list,
  budget,
  plural,
}: {
  list: ReplacementList;
  budget: number;
  plural: string;
}) {
  const { cheapest, club, needle, query, reach } = list;
  const clubName = list.clubs.find((c) => c.code === club)?.name ?? null;
  const limit = `£${(budget + reach).toFixed(1)}m`;
  const button =
    "min-h-11 cursor-pointer rounded-[10px] border px-3.5 text-label-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 lg:min-h-9 motion-reduce:transition-none";
  return (
    <div className="flex flex-col items-center gap-4 rounded-[12px] border border-dashed border-text-primary/[0.14] px-4 py-10 text-center">
      <p className="max-w-[48ch] text-body-medium text-text-primary/75">
        No {plural}
        {clubName ? ` at ${clubName}` : ""}
        {needle ? ` matching “${query.trim()}”` : ""} within {limit}.
        {cheapest &&
          overBudgetBy(cheapest, budget) > 0 &&
          ` Cheapest is ${cheapest.web_name} at £${cheapest.price.toFixed(1)}m.`}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {reach !== 0.5 && (
          <button
            type="button"
            onClick={() => list.changeReach(0.5)}
            className={`${button} border-orange-500/40 bg-orange-500/[0.08] text-orange-700 hover:bg-orange-500/[0.14] dark:text-orange-400`}
          >
            Show up to £0.5m over budget
          </button>
        )}
        {(club !== null || needle) && (
          <button
            type="button"
            onClick={() => {
              list.setQuery("");
              list.setClub(null);
            }}
            className={`${button} border-text-primary/[0.14] text-text-primary/85 hover:bg-text-primary/[0.06]`}
          >
            Clear search and club
          </button>
        )}
      </div>
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[12px] border border-dashed border-text-primary/[0.14] px-4 py-10 text-center text-body-medium text-text-primary/70">
      {children}
    </p>
  );
}

/** Rows the height of the real ones, so the list arrives without a jump. */
function ListSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading replacements"
      className="flex animate-pulse flex-col motion-reduce:animate-none"
    >
      <div className="mb-10 mt-8 h-12 rounded-[10px] bg-text-primary/[0.05]" />
      {Array.from({ length: 10 }, (_, i) => (
        <div
          key={i}
          className="flex h-12 items-center gap-2.5 border-t border-text-primary/[0.07] px-3"
        >
          <span className="size-9 shrink-0 rounded-full bg-text-primary/[0.06]" />
          <span className="h-3 w-28 rounded bg-text-primary/[0.06]" />
          <span className="ml-auto h-3 w-40 rounded bg-text-primary/[0.05]" />
        </div>
      ))}
    </div>
  );
}
