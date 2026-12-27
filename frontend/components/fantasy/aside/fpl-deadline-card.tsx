"use client";

import { ArrowRight, Flag } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { FplFace } from "../fpl-face";
import type { FplFlaggedStarter } from "../fpl-squad-signals";
import { useFplSelection } from "../replacements/selection-context";

/**
 * "Before the deadline": everything a manager can still act on, in one panel.
 *
 * THE LEFT COLUMN IS SPLIT BY TENSE, INTO TWO PANELS. This one is what is
 * still to do (doubts, money, chips); the gameweek panel under it is what
 * already happened (scores, transfers). They were four equal boxes in a 220px
 * column, which gave a spent chip the same weight as an injured starter.
 *
 * ORDER IS URGENCY. A flagged starter costs points if nobody acts, so he comes
 * first and is the only thing here with a face. The bank and the chips are
 * plain rows.
 *
 * ONE BUTTON PER FLAGGED STARTER, each opening that player in the rail:
 * `select`, not `toggle`, so pressing the one already open does not close him.
 * The line under the name is FPL's own news ("Knock - 75% chance of playing"),
 * allowed two lines because "Expected back 17 Jan" is the half that gets cut.
 *
 * FREE TRANSFERS ARE NOT HERE, deliberately: the public API does not state
 * them and a guessed number on the panel people act on is worse than none. See
 * the docblock on `fpl-transfers-panel.tsx`.
 */
export function FplDeadlineCard({
  flagged,
  bank,
  chips,
}: {
  /** Flagged starters in pitch order. See `flaggedStarters`. */
  flagged: FplFlaggedStarter[];
  /** In the bank, £m. */
  bank: number;
  /** The chip list. A slot, so it can stay a server component. */
  chips?: ReactNode;
}) {
  return (
    <section
      aria-labelledby="fpl-before-deadline"
      className="rounded-[14px] border border-text-primary/[0.1] bg-text-primary/[0.015] p-4 pb-2.5"
    >
      <h2 id="fpl-before-deadline" className="text-title-xs text-text-primary">
        Before the deadline
      </h2>

      {flagged.length > 0 ? (
        // Pulled out by the rows' own padding, so the faces line up with the
        // heading while the hover fill still has room around them.
        <ul className="-mx-2 mt-2 flex flex-col gap-1">
          {flagged.map((f) => (
            <li key={f.elementId}>
              <FlaggedRow starter={f} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-body-medium text-text-primary/65">
          Nobody in your XI is flagged.
        </p>
      )}

      <div className="mt-3 border-t border-text-primary/[0.08] pt-2">
        <p
          className="flex min-h-9 items-center justify-between gap-3 text-body-medium text-text-primary/75"
          title="Money in the bank, available for transfers"
        >
          In the bank
          <span className="text-stat-small text-text-primary">
            £{bank.toFixed(1)}m
          </span>
        </p>
        {/* Beside the money because that is what it changes. Below `xl` this
            panel sits under the pitch, so the page shows the link up top. */}
        <Link
          href="/fantasy/fpl-price-changes?view=squad"
          className="group hidden min-h-9 items-center justify-between gap-3 rounded-[4px] text-body-medium text-text-primary/75 transition-colors duration-150 ease-out hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none xl:flex"
        >
          Tonight&apos;s price changes
          <ArrowRight
            aria-hidden="true"
            className="size-4 shrink-0 text-text-primary/50 transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
          />
        </Link>
      </div>

      {chips && (
        <div className="mt-2 border-t border-text-primary/[0.08] pt-3">{chips}</div>
      )}
    </section>
  );
}

function FlaggedRow({ starter: f }: { starter: FplFlaggedStarter }) {
  const { selectedElementId, toggle } = useFplSelection();
  const out = f.flag.level === "out";
  const open = f.elementId === selectedElementId;

  return (
    <button
      type="button"
      onClick={() => {
        if (!open) toggle(f.elementId);
      }}
      aria-pressed={open}
      className={`group flex w-full cursor-pointer items-center gap-3 rounded-[10px] px-2 py-2 text-left transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none ${
        open
          ? "bg-text-primary/[0.06] ring-2 ring-inset ring-orange-500"
          : "hover:bg-text-primary/[0.06]"
      }`}
    >
      <FplFace
        fplCode={f.fplCode}
        photoUrl={f.photoUrl}
        positionShort={f.positionShort}
        teamColour={f.teamColour}
        size="size-10"
      >
        <span
          className={`absolute -bottom-0.5 -right-1 flex size-[18px] items-center justify-center rounded-full text-greys-950 ring-2 ring-bg-primary ${
            out ? "bg-result-loss" : "bg-result-draw"
          }`}
        >
          <Flag className="size-[11px]" strokeWidth={2.5} />
        </span>
      </FplFace>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-label-medium text-text-primary">
          {f.name}
        </span>
        <span
          className={`line-clamp-2 text-balance text-body-small ${
            out
              ? "text-red-700 dark:text-result-loss"
              : "text-amber-700 dark:text-amber-300"
          }`}
        >
          {f.detail}
        </span>
      </span>
      <ArrowRight
        aria-hidden="true"
        className="size-4 shrink-0 text-text-primary/50 transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
      />
    </button>
  );
}
