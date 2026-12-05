"use client";

import { Clock } from "lucide-react";
import { FplTermNote, FplTermTrigger, useFplTermTips } from "./fpl-term-tip";

/**
 * Two small notes that belong to the pitch rather than to any panel.
 *
 * `FplSquadAsOfNote` answers the question every manager has after making a
 * transfer on FPL and opening this page: "why isn't he here?". The squad is
 * the one FPL published at the last deadline; a transfer made since shows up
 * after the next one. Only shown when that is actually the situation — the
 * latest published gameweek, with a next deadline still to come.
 *
 * `FplSubsTip` is the bench's "How subs work" disclosure, from the glossary.
 * Inline, not a hover bubble — see `fpl-term-tip.tsx`.
 */

export function FplSquadAsOfNote({
  gameweek,
  latest,
  nextDeadline,
}: {
  gameweek: number;
  latest: number;
  nextDeadline: { id: number; name: string } | null;
}) {
  if (gameweek !== latest || nextDeadline === null || nextDeadline.id <= gameweek) {
    return null;
  }
  return (
    <p className="mb-3 flex items-start gap-2.5 rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-3 py-2 text-[13px] leading-snug text-text-primary/70">
      <Clock aria-hidden="true" className="mt-[2px] size-4 shrink-0 text-text-primary/50" />
      <span>
        Squad as of{" "}
        <span className="font-semibold text-text-primary">Gameweek {gameweek}</span>.
        Transfers you make now show here after the {nextDeadline.name} deadline.
      </span>
    </p>
  );
}

export function FplSubsTip() {
  const tips = useFplTermTips();
  return (
    <div className="mt-2 flex flex-col items-center gap-2">
      <FplTermTrigger tips={tips} term="subs">
        How subs work
      </FplTermTrigger>
      <FplTermNote tips={tips} className="w-full" />
    </div>
  );
}
