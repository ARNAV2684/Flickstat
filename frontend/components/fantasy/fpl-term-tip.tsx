"use client";

import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { FPL_GLOSSARY, type FplGlossaryKey } from "@/lib/utils/fpl-glossary";

/**
 * Inline jargon explanations: a term you can press, and a note that opens in
 * the flow of the page beneath it.
 *
 * WHY INLINE AND NOT `InfoTip`. A hover bubble is invisible on touch, gone the
 * moment the pointer moves, and easy to never notice — FANTASY_UI_UX.md §11
 * calls "jargon is tooltip-only" out by name. The note here pushes content
 * down, stays open until dismissed, and is a real `role="note"` region the
 * trigger points at with `aria-controls`. `InfoTip` remains right for table
 * headers, where a note pushing the table down would be worse.
 *
 * ONE NOTE PER REGION. Several terms in a block (the rail's four stat groups)
 * share one note slot, so opening "BPS" while "xGI" is open swaps the text
 * rather than stacking two boxes. That is the job of `useFplTermTips`: each
 * region calls it once and passes the result to its triggers and its note.
 *
 * Escape closes the open note. The listener is only bound while one is open.
 */

export interface FplTermTips {
  open: FplGlossaryKey | null;
  toggle: (key: FplGlossaryKey) => void;
  close: () => void;
  /** The note's id, for every trigger's `aria-controls`. */
  noteId: string;
}

export function useFplTermTips(): FplTermTips {
  const [open, setOpen] = useState<FplGlossaryKey | null>(null);
  const noteId = useId();

  const toggle = useCallback(
    (key: FplGlossaryKey) => setOpen((cur) => (cur === key ? null : key)),
    [],
  );
  const close = useCallback(() => setOpen(null), []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Consumed here so an outer Escape handler (the workspace, a sheet) does
      // not also fire and close the whole view along with the note.
      e.stopPropagation();
      setOpen(null);
    }
    // Capture phase, so this runs before bubbling handlers on window/document.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  return { open, toggle, close, noteId };
}

function QuestionGlyph() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="h-3 w-3 shrink-0 opacity-70"
    >
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M6.4 6.2a1.7 1.7 0 1 1 2.3 1.6c-.5.2-.7.6-.7 1.1v.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="8" cy="11.4" r=".8" fill="currentColor" />
    </svg>
  );
}

/**
 * The pressable term. Renders the glossary's own spelling unless `children`
 * overrides it (e.g. "xGI / 90" opening the xGI note).
 */
export function FplTermTrigger({
  tips,
  term,
  children,
  className = "",
}: {
  tips: FplTermTips;
  term: FplGlossaryKey;
  children?: ReactNode;
  className?: string;
}) {
  const expanded = tips.open === term;
  return (
    <button
      type="button"
      onClick={() => tips.toggle(term)}
      aria-expanded={expanded}
      aria-controls={tips.noteId}
      className={`inline-flex items-center gap-1 whitespace-nowrap font-mono text-[11px] font-bold uppercase tracking-[1.5px] underline decoration-dotted decoration-text-primary/40 underline-offset-[3px] transition-colors duration-150 ease-out hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none ${
        expanded ? "text-orange-500" : "text-text-primary/70"
      } ${className}`}
    >
      {children ?? FPL_GLOSSARY[term].term}
      <QuestionGlyph />
    </button>
  );
}

/**
 * The note itself. Renders nothing while closed, but its id is stable so the
 * triggers' `aria-controls` always names it.
 */
export function FplTermNote({
  tips,
  className = "",
}: {
  tips: FplTermTips;
  className?: string;
}) {
  const entry = tips.open ? FPL_GLOSSARY[tips.open] : null;
  return (
    <div id={tips.noteId} role="note" aria-live="polite" className={className}>
      {entry && (
        <div className="flex items-start gap-2.5 rounded-[10px] border border-text-primary/10 bg-bg-elevated px-3 py-2.5 animate-fade-in motion-reduce:animate-none">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-bold text-text-primary">
              {entry.term}
              <span className="font-medium text-text-primary/55">
                {" "}
                · {entry.full}
              </span>
            </p>
            <p className="mt-1 max-w-[72ch] text-[12.5px] leading-relaxed text-text-primary/75">
              {entry.body}
            </p>
          </div>
          <button
            type="button"
            onClick={tips.close}
            aria-label="Close explanation"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-text-primary/[0.05] text-[14px] leading-none text-text-primary/60 transition-colors hover:bg-text-primary/10 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
