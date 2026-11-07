"use client";

import { useEffect, useState } from "react";

/**
 * Time left until a gameweek's deadline.
 *
 * CLIENT-ONLY, AND THE VALUE IS COMPUTED AFTER MOUNT. Two separate reasons,
 * either of which alone would force it:
 *
 *   1. `Date.now()` on the server is not `Date.now()` in the browser, so a
 *      server-rendered countdown hydrates into a mismatch. Same reason
 *      components/wc/wc-countdown.tsx does it this way, and this follows that
 *      component's `undefined` (pre-mount) / `null` (passed) state shape.
 *   2. `cacheComponents` is on. Anything derived from the current time inside a
 *      cached scope is frozen at the moment the cache filled — a countdown is
 *      the worst possible thing to bake into a cache entry.
 *
 * The absolute time is rendered alongside the counter, not instead of it,
 * because a counter answers "how long have I got" and a timestamp answers "can
 * I do it after work" — and only the timestamp survives the page being left
 * open. It is formatted in the VIEWER's timezone, which is also why it cannot
 * be server-rendered: FPL publishes deadlines in UTC and a manager in Mumbai
 * needs 6.30pm UTC to read as midnight.
 */

interface Remaining {
  days: number;
  hours: number;
  mins: number;
  secs: number;
}

function remainingUntil(targetMs: number): Remaining | null {
  const ms = targetMs - Date.now();
  if (ms <= 0) return null;
  const total = Math.floor(ms / 1000);
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    mins: Math.floor((total % 3600) / 60),
    secs: total % 60,
  };
}

const pad = (n: number) => n.toString().padStart(2, "0");

function Cell({ value, label }: { value: string; label: string }) {
  return (
    <div className="min-w-[54px] rounded-[10px] border border-text-primary/[0.07] bg-text-primary/[0.02] px-3 py-2.5 text-center">
      <div className="font-mono text-[22px] font-black leading-none tabular-nums text-text-primary/90">
        {value}
      </div>
      <div className="mt-1.5 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
        {label}
      </div>
    </div>
  );
}

export interface FplDeadlineView {
  /** Null once the deadline has passed. */
  t: Remaining | null;
  /** Milliseconds left, for callers that grade urgency. 0 once passed. */
  msLeft: number;
  absolute: string;
}

/**
 * The ticking half of this component, for anything else that shows a deadline.
 *
 * Exported so `FplDeadlineStrip` counts down with exactly the same clock,
 * format and pre-mount behaviour as the full countdown here — two
 * implementations of "time until a deadline" on one page would drift by a
 * second and disagree about when it passed. Returns null before mount, for
 * both reasons in the docblock above.
 */
export function useFplDeadline(deadline: string): FplDeadlineView | null {
  const targetMs = new Date(deadline).getTime();
  // null = pre-mount (SSR and first paint). Every value lives in ONE state, set
  // from inside the rAF callback rather than the effect body — a bare
  // `setState` there is a cascading render and `react-hooks/set-state-in-effect`
  // rejects it.
  const [view, setView] = useState<FplDeadlineView | null>(null);

  useEffect(() => {
    // An empty or unparseable deadline — the strip passes "" once the season
    // has no next event, because a hook cannot be called conditionally. No
    // timer at all, and the view stays null.
    if (!Number.isFinite(targetMs)) return;
    const tick = () =>
      setView({
        t: remainingUntil(targetMs),
        msLeft: Math.max(0, targetMs - Date.now()),
        absolute: new Date(targetMs).toLocaleString(undefined, {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    // Fill immediately rather than flashing "--" for a full second.
    const raf = requestAnimationFrame(tick);
    const id = setInterval(tick, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, [targetMs]);

  return view;
}

export function FplDeadline({ deadline }: { deadline: string }) {
  const view = useFplDeadline(deadline);
  const t = view?.t;

  // The deadline passed while this page sat open. Say so rather than counting
  // down from zero — the squad is one refresh away and the user should know.
  if (view && t === null) {
    return (
      <p className="text-[14px] font-semibold text-orange-500">
        The deadline has passed — refresh to see your team.
      </p>
    );
  }

  return (
    <div>
      <div className="flex items-stretch justify-center gap-2">
        <Cell value={t ? `${t.days}` : "--"} label="Days" />
        <Cell value={t ? pad(t.hours) : "--"} label="Hrs" />
        <Cell value={t ? pad(t.mins) : "--"} label="Min" />
        <Cell value={t ? pad(t.secs) : "--"} label="Sec" />
      </div>
      {/* Reserved height even before it fills, so the card does not jump. */}
      <p className="mt-3 h-[18px] font-mono text-[12px] font-bold uppercase tracking-[1.2px] text-text-primary/55">
        {view?.absolute ?? ""}
      </p>
    </div>
  );
}
