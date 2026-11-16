"use client";

import { ArrowRight } from "lucide-react";
import { useFplSelection } from "../replacements/selection-context";
import type { FplFlaggedStarter } from "../fpl-squad-signals";

/**
 * "Before the deadline" — the left aside's first card on a desktop.
 *
 * WHAT MOVED HERE FROM THE DEADLINE STRIP: the flagged starters and the bank.
 * The countdown itself went up into the summary bar (`FplDeadlineBox`). Below
 * `lg` the strip is unchanged and still carries all of it.
 *
 * ONE BUTTON PER FLAGGED STARTER, not a "3 flagged →" counter. In a column
 * this narrow the names fit, and naming the player with his chance of playing
 * says what the counter only promised. Each opens that player in the rail —
 * `select`, not `toggle`, so pressing the one already open does not close him.
 *
 * FREE TRANSFERS ARE NOT HERE, deliberately: the public API does not state
 * them and a guessed number on the card people act on is worse than none. See
 * the docblock on `fpl-transfers-panel.tsx`.
 */
export function FplDeadlineCard({
  flagged,
  bank,
}: {
  /** Flagged starters in pitch order. See `flaggedStarters`. */
  flagged: FplFlaggedStarter[];
  /** In the bank, £m. */
  bank: number;
}) {
  const { selectedElementId, toggle } = useFplSelection();

  return (
    <section
      aria-label="Before the deadline"
      className="flex flex-col gap-3 rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3"
    >
      <h2 className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
        Before the deadline
      </h2>

      {flagged.length > 0 && (
        <ul className="flex flex-col gap-2">
          {flagged.map((f) => {
            const out = f.flag.level === "out";
            const open = f.elementId === selectedElementId;
            return (
              <li key={f.elementId}>
                <button
                  type="button"
                  onClick={() => {
                    if (!open) toggle(f.elementId);
                  }}
                  aria-pressed={open}
                  className={`group flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2 text-left transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none ${
                    out
                      ? "border-result-loss/35 bg-result-loss/[0.06] hover:bg-result-loss/[0.12]"
                      : "border-amber-500/35 bg-amber-500/[0.06] hover:bg-amber-500/[0.12]"
                  } ${open ? "ring-2 ring-orange-500" : ""}`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-2 shrink-0 rounded-full ${out ? "bg-result-loss" : "bg-result-draw"}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-text-primary/90">
                      {f.name}{" "}
                      <span className="font-normal text-text-primary/70">
                        {out ? "is out" : "is a doubt"}
                      </span>
                    </span>
                    <span className="block truncate text-[12px] text-text-primary/60">
                      {f.flag.text === "Out" || f.flag.text === "Doubt"
                        ? f.flag.label
                        : `${f.flag.text} chance of playing`}
                    </span>
                  </span>
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-text-primary/40 transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div
        className="rounded-[10px] bg-text-primary/[0.04] px-3 py-2"
        title="Money in the bank, available for transfers"
      >
        <span className="block font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
          Bank
        </span>
        <span className="mt-1 block font-mono text-[17px] font-semibold leading-none tabular-nums text-text-primary/90">
          £{bank.toFixed(1)}m
        </span>
      </div>
    </section>
  );
}
