"use client";

import { ChevronDown, Search, X } from "lucide-react";
import { useId, type ReactNode } from "react";
import {
  STRETCH_STEPS,
  type ReplacementSort,
  type StretchStep,
} from "@/lib/utils/fpl-replacements";
import { FplTermNote, FplTermTrigger, useFplTermTips } from "../fpl-term-tip";
import { bestFirst, SUGGESTED_SORT } from "../replacements/sort";
import {
  appliesTo,
  findStat,
  FPL_STATS,
  STAT_GROUPS,
} from "../replacements/stats";

/**
 * The replacement list's controls: who (search), which club, how far past the
 * budget to look, and in what order.
 *
 * PURE CONTROLS. Every value lives in `useReplacementList`; this file only
 * draws them and reports changes, so the list and its counts can never
 * disagree with the controls about what is filtered.
 *
 * THE SORT MENU HOLDS EVERY STAT. The list shows four of them, so the menu is
 * how a reader reaches the rest; the chosen one then takes a column.
 */

export type Reach = 0 | StretchStep;

export interface ClubOption {
  code: number;
  name: string;
  /** In budget: the "· 3 affordable" in the option text. */
  affordable: number;
}

const FIELD =
  "h-11 rounded-[10px] border border-text-primary/[0.14] text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 lg:h-9";

export function FplWorkspaceToolbar({
  query,
  onQuery,
  club,
  onClub,
  clubs,
  reach,
  onReach,
  sort,
  onSort,
  position,
  positionPlural,
}: {
  query: string;
  onQuery: (value: string) => void;
  /** Club code, or null for every club. */
  club: number | null;
  onClub: (value: number | null) => void;
  clubs: ClubOption[];
  reach: Reach;
  onReach: (value: Reach) => void;
  sort: ReplacementSort;
  onSort: (sort: ReplacementSort) => void;
  /** "MID": leaves out the stats his position does not have. */
  position: string;
  positionPlural: string;
}) {
  const searchId = useId();
  const reachLabelId = useId();
  const tips = useFplTermTips();

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap gap-2">
        {/* ── Search ── */}
        <div className="relative min-w-[180px] flex-1">
          <label htmlFor={searchId} className="sr-only">
            Search {positionPlural} by name or club
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-primary/60"
          />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            // Escape empties the box first. Only an empty box lets it through
            // to close the view around it.
            onKeyDown={(e) => {
              if (e.key !== "Escape" || query === "") return;
              e.preventDefault();
              e.stopPropagation();
              onQuery("");
            }}
            placeholder={`Search ${positionPlural} or clubs`}
            autoComplete="off"
            className={`${FIELD} w-full bg-text-primary/[0.03] pl-9 pr-9 text-body-medium placeholder:text-text-primary/60 [&::-webkit-search-cancel-button]:hidden`}
          />
          {query && (
            <button
              type="button"
              onClick={() => onQuery("")}
              aria-label="Clear search"
              className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[7px] text-text-primary/65 hover:bg-text-primary/[0.06] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-orange-500 lg:size-7"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>

        {/* ── Club ── */}
        <Menu
          label="Club"
          value={club === null ? "" : String(club)}
          onChange={(v) => onClub(v === "" ? null : Number(v))}
          className="max-w-[9.5rem]"
        >
          <option value="">All clubs</option>
          {clubs.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} · {c.affordable} affordable
            </option>
          ))}
        </Menu>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-2">
        {/* ── How far past the budget ── */}
        <div className="flex items-center gap-1.5">
          <FplTermTrigger
            tips={tips}
            term="stretch"
            className="min-h-11 text-body-small lg:min-h-0"
          >
            <span id={reachLabelId}>Over budget by</span>
          </FplTermTrigger>
          <div
            role="group"
            aria-labelledby={reachLabelId}
            className="flex divide-x divide-text-primary/[0.14] overflow-hidden rounded-[10px] border border-text-primary/[0.14]"
          >
            {([0, ...STRETCH_STEPS] as Reach[]).map((step) => {
              const on = step === reach;
              return (
                <button
                  key={step}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onReach(step)}
                  title={
                    step === 0
                      ? "Only players within your budget"
                      : `Also show players up to £${step.toFixed(1)}m above your budget`
                  }
                  className={`min-h-11 min-w-10 cursor-pointer px-2 text-label-small lg:min-w-8 lg:px-1.5 xl:min-w-10 transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-500 lg:min-h-8 motion-reduce:transition-none ${
                    on
                      ? "bg-orange-500 text-greys-950 focus-visible:outline-greys-950"
                      : "text-text-primary/75 hover:bg-text-primary/[0.05] hover:text-text-primary"
                  }`}
                >
                  {step === 0 ? "£0" : step.toFixed(1)}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Order ── */}
        <Menu
          label="Sort by"
          value={sort.key}
          onChange={(key) => {
            const stat = findStat(key);
            onSort(stat ? bestFirst(stat) : SUGGESTED_SORT);
          }}
          className="max-w-[13rem]"
        >
          <option value={SUGGESTED_SORT.key}>Suggested first</option>
          {STAT_GROUPS.map((group) => (
            <optgroup key={group.key} label={group.label}>
              {FPL_STATS.filter(
                (s) => s.group === group.key && appliesTo(s, position),
              ).map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </optgroup>
          ))}
        </Menu>
      </div>

      {/* Always in the markup, so it is announced when it fills. Empty, it must
          not leave a gap behind. */}
      <FplTermNote tips={tips} className="empty:-mt-2.5" />
    </div>
  );
}

/** The browser's own menu, drawn as one of our fields. */
function Menu({
  label,
  value,
  onChange,
  className = "",
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className="relative inline-flex">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${FIELD} field-sizing-content cursor-pointer appearance-none truncate bg-bg-primary pl-3 pr-7 text-label-medium dark:bg-greys-900 ${className}`}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-text-primary/65"
      />
    </span>
  );
}
