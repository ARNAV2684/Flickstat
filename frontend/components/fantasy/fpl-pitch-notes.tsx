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
 * It also explains the other way an older squad gets here: FPL is not
 * answering, so the newest gameweek we have saved stands in for `awaiting`.
 *
 * `FplSubsTip` is the bench's "How subs work" disclosure, from the glossary.
 * Inline, not a hover bubble — see `fpl-term-tip.tsx`.
 */

export function FplSquadAsOfNote({
  gameweek,
  latest,
  nextDeadline,
  awaiting,
  plain = false,
}: {
  gameweek: number;
  latest: number;
  nextDeadline: { id: number; name: string } | null;
  /** The gameweek FPL would not give us. See `FplSquad.awaiting`. */
  awaiting: string | null;
  /** One quiet line instead of a box, for a header that has room beside it. */
  plain?: boolean;
}) {
  let why: string;
  if (awaiting !== null) {
    why = `FPL isn't answering right now, so ${awaiting} will show here once it's back.`;
  } else if (gameweek === latest && nextDeadline !== null && nextDeadline.id > gameweek) {
    why = `Transfers you make now show here after the ${nextDeadline.name} deadline.`;
  } else {
    return null;
  }
  if (plain) {
    return (
      <p className="text-body-small text-text-primary/65">
        Squad as of Gameweek {gameweek}. {why}
      </p>
    );
  }
  return (
    <p className="mb-3 flex items-start gap-2.5 rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-3 py-2 text-body-medium text-text-primary/70">
      <Clock aria-hidden="true" className="mt-[2px] size-4 shrink-0 text-text-primary/50" />
      <span>
        Squad as of{" "}
        <span className="text-label-medium text-text-primary">Gameweek {gameweek}</span>.{" "}
        {why}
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
