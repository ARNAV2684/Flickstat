"use client";

import { useEffect, useState } from "react";

/**
 * Kickoff time in the viewer's local timezone (it's a global tournament).
 * SSR renders a stable UTC fallback; after mount we swap to local time
 * (suppressHydrationWarning tolerates the expected text diff). The swap is
 * done in a rAF callback, not the effect body, to satisfy the
 * set-state-in-effect lint rule.
 */

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function fallbackUtc(iso: string, compact: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "TBD";
  const hh = d.getUTCHours().toString().padStart(2, "0");
  const mm = d.getUTCMinutes().toString().padStart(2, "0");
  // compact drops the weekday so the date + time fit a narrow column.
  return compact
    ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} · ${hh}:${mm} UTC`
    : `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} · ${hh}:${mm} UTC`;
}

function localString(iso: string, compact: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "TBD";
  return d.toLocaleString(undefined, {
    weekday: compact ? undefined : "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function KickoffTime({
  iso,
  className,
  compact = false,
}: {
  iso: string | null;
  className?: string;
  /** Omit the weekday so date + time fit a tight column (fixtures list). */
  compact?: boolean;
}) {
  const [local, setLocal] = useState<string | null>(null);

  useEffect(() => {
    if (!iso) return;
    const raf = requestAnimationFrame(() => setLocal(localString(iso, compact)));
    return () => cancelAnimationFrame(raf);
  }, [iso, compact]);

  if (!iso) return <span className={className}>TBD</span>;

  return (
    <time dateTime={iso} suppressHydrationWarning className={className}>
      {local ?? fallbackUtc(iso, compact)}
    </time>
  );
}
