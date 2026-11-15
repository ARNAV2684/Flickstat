"use client";

import { ArrowLeft, ChevronDown, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { buyableInSuggestedOrder } from "@/lib/utils/fpl-suggest";
import { FplH2hCard } from "../compare/fpl-h2h-card";
import { useAffordableBand } from "../replacements/affordable-cache";
import { parseGameweek } from "../replacements/replacements-section";
import { useFplSelection } from "../replacements/selection-context";

/**
 * The client half of the workspace's left pane. The mini pitch itself is
 * server-rendered (`fpl-mini-pitch.tsx`); these are the parts that read the
 * selection.
 */

// ─── Back to the team view ───────────────────────────────────────────────────

export function FplWorkspaceBack() {
  const { closeWorkspace } = useFplSelection();
  return (
    <button
      type="button"
      onClick={closeWorkspace}
      className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-[8px] font-mono text-[12px] font-bold uppercase tracking-[1.5px] text-text-primary/65 transition-colors duration-150 hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      Back to team
      <kbd className="rounded-[4px] border border-text-primary/15 px-1 font-mono text-[11px] font-bold normal-case tracking-normal text-text-primary/50">
        Esc
      </kbd>
    </button>
  );
}

// ─── One player on the mini pitch ────────────────────────────────────────────

/**
 * A kit-colour dot with his name: the workspace's way to switch whose
 * replacements are listed.
 *
 * SELECTS, NEVER DESELECTS. On the team view a second click clears the
 * selection; here that would leave the workspace describing nobody, so a
 * click on the selected player does nothing.
 *
 * While a candidate is compared, the selected dot shows HIM — dashed green
 * ring and his name — the same preview the full pitch draws.
 */
export function FplMiniDot({
  elementId,
  name,
  colour,
  isCaptain,
  flagText,
  flagOut,
}: {
  elementId: number;
  name: string;
  /** Already lifted with `lightenIfVisible` on the server. */
  colour: string | null;
  isCaptain: boolean;
  flagText: string | null;
  flagOut: boolean;
}) {
  const { selectedElementId, toggle, compare } = useFplSelection();
  const selected = selectedElementId === elementId;
  const preview = selected ? compare : null;

  return (
    <button
      type="button"
      onClick={() => {
        if (!selected) toggle(elementId);
      }}
      aria-pressed={selected}
      aria-label={
        preview
          ? `${name}, selected. Previewing ${preview.web_name} in his place.`
          : selected
            ? `${name}, selected`
            : `List replacements for ${name}`
      }
      className="group flex w-[64px] cursor-pointer flex-col items-center gap-1 rounded-[10px] py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
    >
      <span className="relative">
        <span
          aria-hidden="true"
          className={`block size-8 rounded-full border-2 transition-transform duration-150 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
            preview
              ? "border-dashed border-result-win"
              : selected
                ? "border-orange-500 ring-2 ring-orange-500/40"
                : "border-bg-primary/70"
          } ${colour ? "" : "bg-text-primary/30"}`}
          style={colour ? { backgroundColor: colour } : undefined}
        />
        {isCaptain && (
          <span
            aria-hidden="true"
            className="absolute -left-1 -top-1 flex size-4 items-center justify-center rounded-full bg-orange-500 font-mono text-[11px] font-black leading-none text-greys-950"
          >
            C
          </span>
        )}
        {flagText && (
          <span
            aria-hidden="true"
            className={`absolute -right-2 -top-1 rounded-full px-1 font-mono text-[12px] font-black leading-[15px] text-greys-950 ${
              flagOut ? "bg-result-loss" : "bg-result-draw"
            }`}
          >
            {flagText}
          </span>
        )}
      </span>
      <span
        className={`max-w-full truncate rounded-[4px] px-1 text-[12px] font-semibold leading-tight ${
          preview
            ? "bg-result-win/15 text-text-primary"
            : selected
              ? "bg-orange-500 text-greys-950"
              : "bg-bg-primary/60 text-text-primary/85"
        }`}
      >
        {preview ? preview.web_name : name}
      </span>
    </button>
  );
}

// ─── The bench, folding away while comparing ─────────────────────────────────

/**
 * Folds while a comparison is open, so the head-to-head card below it is not
 * pushed out of view — the mockup's "bench tucks away". The reader can still
 * open it; the fold is a default, not a lock.
 */
export function FplWorkspaceBench({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  const { compare } = useFplSelection();
  // Null = follow the comparison; true/false = the reader chose.
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = choice ?? compare === null;

  return (
    <div className="rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.015]">
      <button
        type="button"
        onClick={() => setChoice(!open)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/60 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
      >
        Bench · {count}
        <ChevronDown
          aria-hidden="true"
          className={`size-4 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden" inert={!open}>
          <div className="flex justify-center gap-1 px-2 pb-2">{children}</div>
        </div>
      </div>
    </div>
  );
}

// ─── The head-to-head, under the mini pitch ──────────────────────────────────

/**
 * The same card the rail draws, fed from the same shared band. "Next
 * candidate" walks every buyable player in the default "Suggested" order —
 * the rail's walk, so the two never disagree.
 */
export function FplWorkspaceCompare() {
  const { selectedElementId, compare, setCompare } = useFplSelection();
  const searchParams = useSearchParams();
  const gameweek = parseGameweek(searchParams.get("gw"));
  const band = useAffordableBand(selectedElementId, gameweek);
  const ok = band !== null && band.state === "ok" ? band.data : null;

  const walk = useMemo(
    () =>
      ok && selectedElementId !== null
        ? buyableInSuggestedOrder(ok.band.rows, selectedElementId)
        : [],
    [ok, selectedElementId],
  );

  if (!compare || !ok || !ok.outgoingRow) {
    return (
      <p className="rounded-[12px] border border-dashed border-text-primary/[0.12] px-3 py-4 text-center text-[12px] leading-relaxed text-text-primary/55">
        Press <span className="font-semibold text-text-primary/80">Compare</span>{" "}
        on any row to put him head-to-head with your player here.
      </p>
    );
  }

  const index = walk.findIndex(
    (r) => r.fpl_element_id === compare.fpl_element_id,
  );
  const next =
    walk.length > 1 || (walk.length === 1 && index === -1)
      ? walk[(index + 1 + walk.length) % walk.length]
      : null;

  return (
    <div className="flex flex-col gap-2 animate-fade-in motion-reduce:animate-none">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
          Head to head
        </p>
        <button
          type="button"
          onClick={() => setCompare(null)}
          aria-label="Close the comparison"
          className="flex size-7 cursor-pointer items-center justify-center rounded-[7px] text-text-primary/55 hover:bg-text-primary/[0.06] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-orange-500"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <FplH2hCard
        outgoing={ok.outgoingRow}
        candidate={compare}
        budget={ok.budget}
        onNext={next ? () => setCompare(next) : undefined}
        position={index >= 0 ? { index: index + 1, total: walk.length } : undefined}
      />
      <p aria-live="polite" className="text-[12px] text-text-primary/55">
        The mini pitch shows {compare.web_name} in your player’s place as a
        preview.
      </p>
    </div>
  );
}
