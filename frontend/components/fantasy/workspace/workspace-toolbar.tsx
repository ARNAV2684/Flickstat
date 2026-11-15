"use client";

import { Search, X } from "lucide-react";
import { useId } from "react";
import { STRETCH_STEPS, type StretchStep } from "@/lib/utils/fpl-replacements";
import { FplTermTrigger, FplTermNote, useFplTermTips } from "../fpl-term-tip";
import { LENSES, lensFor, type LensKey } from "./lenses";

/**
 * The workspace's controls, in the order a reader narrows a list: who (search),
 * which numbers (lens), which club, and how far past the budget to reach.
 *
 * PURE CONTROLS. Every value lives in `FplReplacementWorkspace`; this file
 * only draws them and reports changes, so the table and the counts can never
 * disagree with the controls about what is filtered.
 *
 * NO SEPARATE "AFFORDABLE ONLY" CHECKBOX. The mockup had one beside the reach
 * control, and with the reach control able to say "Exact" the two would be the
 * same switch drawn twice — one of them always contradicting the other.
 */

export type Reach = 0 | StretchStep;

export interface ClubOption {
  code: number;
  name: string;
  /** In budget — the "· N affordable" in the option text. */
  affordable: number;
}

const PILL =
  "min-h-11 cursor-pointer rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors lg:min-h-0 duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none";
const PILL_ON = "border-orange-500 bg-orange-500 text-greys-950";
const PILL_OFF =
  "border-text-primary/15 text-text-primary/65 hover:border-text-primary/30 hover:text-text-primary";

const SEGMENT =
  "min-h-11 flex-1 cursor-pointer lg:min-h-0 px-3 py-1.5 text-center font-mono text-[12px] font-bold tracking-[0.06em] transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none";

export function FplWorkspaceToolbar({
  query,
  onQuery,
  lens,
  onLens,
  club,
  onClub,
  clubs,
  reach,
  onReach,
  positionPlural,
}: {
  query: string;
  onQuery: (value: string) => void;
  lens: LensKey;
  onLens: (value: LensKey) => void;
  /** Club code, or null for every club. */
  club: number | null;
  onClub: (value: number | null) => void;
  clubs: ClubOption[];
  reach: Reach;
  onReach: (value: Reach) => void;
  positionPlural: string;
}) {
  const searchId = useId();
  const clubId = useId();
  const reachLabelId = useId();
  const tips = useFplTermTips();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {/* ── Search ── */}
        <div className="relative min-w-[200px] flex-1">
          <label htmlFor={searchId} className="sr-only">
            Search {positionPlural} by name or club
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-primary/40"
          />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder={`Search ${positionPlural} or clubs`}
            autoComplete="off"
            className="h-11 w-full rounded-[10px] lg:h-10 border border-text-primary/10 bg-text-primary/[0.03] pl-9 pr-9 text-[14px] text-text-primary placeholder:text-text-primary/40 focus-visible:border-orange-500/60 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-orange-500/40 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 cursor-pointer lg:size-7 items-center justify-center rounded-[7px] text-text-primary/50 hover:bg-text-primary/[0.06] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-orange-500"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>

        {/* ── Club ── */}
        <div className="flex items-center gap-2">
          <label
            htmlFor={clubId}
            className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55"
          >
            Team
          </label>
          <select
            id={clubId}
            value={club ?? ""}
            onChange={(e) =>
              onClub(e.target.value === "" ? null : Number(e.target.value))
            }
            className="h-11 max-w-[220px] cursor-pointer lg:h-10 rounded-[10px] border border-text-primary/10 bg-bg-primary px-3 text-[13px] text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 dark:bg-greys-900"
          >
            <option value="">All clubs</option>
            {clubs.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} · {c.affordable} affordable
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {/* ── Lens ── */}
        <div role="group" aria-label="Columns to show" className="flex flex-wrap items-center gap-1.5">
          {LENSES.map((l) => (
            <button
              key={l.key}
              type="button"
              aria-pressed={lens === l.key}
              onClick={() => onLens(l.key)}
              className={`${PILL} ${lens === l.key ? PILL_ON : PILL_OFF}`}
            >
              {l.label}
            </button>
          ))}
        </div>

        {/* ── Reach ── */}
        <div className="flex items-center gap-2">
          <FplTermTrigger
            tips={tips}
            term="stretch"
            className="font-mono text-[11px] font-bold uppercase tracking-[1.5px]"
          >
            <span id={reachLabelId}>Stretch</span>
          </FplTermTrigger>
          <div
            role="group"
            aria-labelledby={reachLabelId}
            className="flex overflow-hidden rounded-[10px] border border-text-primary/10 divide-x divide-text-primary/10"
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
                  className={`${SEGMENT} ${
                    on
                      ? "bg-orange-500 text-greys-950"
                      : "text-text-primary/60 hover:bg-text-primary/[0.05] hover:text-text-primary"
                  }`}
                >
                  {step === 0 ? "Exact" : `+${step.toFixed(1)}`}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-[12px] text-text-primary/55">{lensFor(lens).description}</p>
      <FplTermNote tips={tips} />
    </div>
  );
}
