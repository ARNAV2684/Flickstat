"use client";

import { useEffect, useState } from "react";
import { WC_KICKOFF_UTC } from "@/lib/constants/wc";

/**
 * Live countdown to the next kick-off. Client-only: the value is computed in
 * an effect after mount to avoid a server/client hydration mismatch — the
 * first paint shows the cells with placeholder dashes, then the ticking value
 * fills in. `target` defaults to the tournament opener but the hub passes the
 * next upcoming fixture's kickoff so it keeps counting through the tournament.
 * Once the target has passed (and there's no next match) it renders nothing —
 * no "underway" placeholder.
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

function Cell({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.07] bg-text-primary/[0.02] px-3.5 py-3 md:px-5 md:py-4 text-center min-w-[68px] md:min-w-[84px]">
      <div className="font-mono text-[30px] md:text-[40px] font-black text-text-primary leading-none tabular-nums">
        {value}
      </div>
      <div className="font-mono text-[11px] md:text-[12px] uppercase tracking-[2px] text-text-primary/35 mt-2">
        {label}
      </div>
    </div>
  );
}

const pad = (n: number) => n.toString().padStart(2, "0");

export function WcCountdown({ target }: { target?: string | null }) {
  const targetMs = new Date(target ?? WC_KICKOFF_UTC).getTime();
  // undefined = pre-mount (SSR + first paint); null = target already passed.
  const [t, setT] = useState<Remaining | null | undefined>(undefined);

  useEffect(() => {
    const tick = () => setT(remainingUntil(targetMs));
    // Immediate first fill (in a rAF callback, not the effect body) so we
    // don't flash the "--" placeholder for a full second after mount.
    const raf = requestAnimationFrame(tick);
    const id = setInterval(tick, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, [targetMs]);

  // Target passed (and no next match supplied) → render nothing.
  if (t === null) return null;

  return (
    <div className="flex items-stretch justify-center gap-2.5 md:gap-3.5">
      <Cell value={t ? `${t.days}` : "--"} label="Days" />
      <Cell value={t ? pad(t.hours) : "--"} label="Hrs" />
      <Cell value={t ? pad(t.mins) : "--"} label="Min" />
      <Cell value={t ? pad(t.secs) : "--"} label="Sec" />
    </div>
  );
}
