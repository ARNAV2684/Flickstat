"use client";

import type { ReactNode } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import {
  REPLACEMENT_BATCH_SIZE,
  type ReplacementSort,
} from "@/lib/utils/fpl-replacements";
import {
  overBudgetBy,
  suggestGroup,
  suggestReason,
  type SuggestGroup,
} from "@/lib/utils/fpl-suggest";
import { FplFace } from "../fpl-face";
import { fplFlag } from "../fpl-squad-signals";
import { isSuggestedSort } from "./sort";
import { findStat, type FplStat } from "./stats";

/**
 * What the desktop's list (`replacement-list.tsx`) and the phone's table
 * (`replacement-table.tsx`) have in common: who a row is, why he is there, how
 * the rows are grouped, and the button that draws more of them.
 *
 * The two differ in how many numbers they show and how they scroll. They must
 * never differ in what they say about a player.
 */

export function print(stat: FplStat, value: number | null): string {
  return value === null ? "—" : stat.format(value);
}

// ─── Groups ──────────────────────────────────────────────────────────────────

export interface ReplacementRun {
  title: string;
  /** In the whole list, not just the rows drawn so far. */
  count: number;
  rows: FplCandidate[];
}

/**
 * Consecutive rows of one "Suggested" group share a heading. Any other order
 * is a single run.
 */
export function replacementRuns(
  rows: FplCandidate[],
  shown: FplCandidate[],
  sort: ReplacementSort,
  budget: number,
  positionPlural: string,
): ReplacementRun[] {
  if (!isSuggestedSort(sort)) {
    return [{ title: `All ${positionPlural}`, count: rows.length, rows: shown }];
  }
  const titles: Record<SuggestGroup, string> = {
    0: "Suggested in",
    1: `All other ${positionPlural} in budget`,
    2: "Over budget, ruled out or not allowed",
  };
  const counts = [0, 0, 0];
  for (const row of rows) counts[suggestGroup(row, budget)] += 1;

  const runs: ReplacementRun[] = [];
  let last: SuggestGroup | null = null;
  for (const row of shown) {
    const group = suggestGroup(row, budget);
    if (group !== last) {
      runs.push({ title: titles[group], count: counts[group], rows: [] });
      last = group;
    }
    runs[runs.length - 1].rows.push(row);
  }
  return runs;
}

// ─── Who he is ───────────────────────────────────────────────────────────────

/** Why he is here, or why he cannot be bought. One fact, never a score. */
export function candidateNote(row: FplCandidate, budget: number): ReactNode {
  const over = overBudgetBy(row, budget);
  if (over > 0) return `needs +£${over.toFixed(1)}m`;
  if (row.isClubBlocked) {
    return (
      <span
        title={`You already have three ${row.club} players.`}
        className="text-red-700 dark:text-result-loss"
      >
        would be 4th
      </span>
    );
  }
  if (suggestGroup(row, budget) !== 0) return null;
  const reason = suggestReason(row);
  return <span title={reason}>{reason}</span>;
}

/** His injury or suspension, beside his name. Nothing for a fit player. */
export function FlagChip({ row }: { row: FplCandidate }) {
  const flag = fplFlag(row);
  if (!flag) return null;
  return (
    <span
      title={row.news ?? flag.label}
      className={`shrink-0 rounded-[4px] px-1 text-stat-xs font-bold text-greys-950 ${
        flag.level === "out" ? "bg-result-loss" : "bg-result-draw"
      }`}
    >
      <span className="sr-only">{flag.label}: </span>
      {flag.text}
    </span>
  );
}

/** Face, name, club and note. The caller supplies the cell and the name. */
export function Identity({
  row,
  mine = false,
  note = null,
  face = "size-9",
  className = "gap-2.5",
  children,
}: {
  row: FplCandidate;
  mine?: boolean;
  /** After the club code, in the same quiet line. */
  note?: ReactNode;
  /** A Tailwind size class for the photo. */
  face?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={`flex min-w-0 items-center ${className}`}>
      <FplFace
        fplCode={row.fpl_code}
        photoUrl={row.photo_url}
        positionShort={row.position_short}
        teamColour={row.team_colour}
        size={face}
        sizes="56px"
        ring={mine ? "ring-2 ring-orange-500" : undefined}
      />
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-1.5 text-label-medium text-text-primary">
          {children}
        </span>
        <span className="flex min-w-0 items-center gap-1 text-body-small leading-4 text-text-primary/65">
          {row.badge_url && (
            // Twenty badges, already cached across the page. next/image would
            // add an optimizer request for each.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={row.badge_url}
              alt=""
              width={14}
              height={14}
              loading="lazy"
              className="size-3.5 shrink-0 object-contain"
            />
          )}
          <span className="truncate">
            {/* Narrow, the crest says the club and the reason needs the room. */}
            <span className={note ? "@max-[459px]:sr-only" : ""}>
              {row.club_short}
              {note && " · "}
            </span>
            {note}
          </span>
        </span>
      </span>
    </span>
  );
}

// ─── Around the rows ─────────────────────────────────────────────────────────

/** A sort changes what is on screen and nothing else says so. */
export function SortStatus({
  sort,
  shown,
  total,
}: {
  sort: ReplacementSort;
  shown: number;
  total: number;
}) {
  const stat = isSuggestedSort(sort) ? undefined : findStat(sort.key);
  return (
    <p className="sr-only" aria-live="polite">
      {stat
        ? `Sorted by ${stat.label.toLowerCase()}, ${
            sort.direction === "desc" ? "highest" : "lowest"
          } first.`
        : "Suggested players first, then everyone else in the position."}{" "}
      {`Showing ${shown} of ${total}.`}
    </p>
  );
}

/**
 * One batch per press, never "the rest". The rows are already here, so there
 * is no request behind it.
 */
export function ShowMore({
  shown,
  total,
  onShowMore,
}: {
  shown: number;
  total: number;
  onShowMore: () => void;
}) {
  const hidden = total - shown;
  if (hidden <= 0) return null;
  return (
    <button
      type="button"
      onClick={onShowMore}
      className="mt-3 flex min-h-11 w-full cursor-pointer items-center justify-center rounded-[10px] border border-text-primary/[0.12] text-label-medium text-text-primary/80 transition-colors duration-150 hover:bg-text-primary/[0.05] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
    >
      Show {Math.min(REPLACEMENT_BATCH_SIZE, hidden)} more · {shown} of {total}{" "}
      shown
    </button>
  );
}
