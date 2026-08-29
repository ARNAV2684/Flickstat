"use client";

/**
 * A kickoff stamp — date, and the time when we know it — in ONE timezone.
 *
 * WHY BOTH HALVES LIVE IN HERE
 *
 * The first version of this rendered only the time and left the date to the
 * caller's server-rendered helper. That is wrong, and it is wrong in a way
 * that hides from anyone building this in Europe.
 *
 * `match_date` is the competition-local matchday, computed from a UTC date.
 * A localised time is computed in the VIEWER's zone. For a reader in London
 * those agree. For a reader in Kolkata a 19:00 UTC Saturday kickoff is 00:30,
 * which is Sunday — so the card would read "Sat 29 Aug · 00:30", pairing a
 * Saturday date with a Sunday time and being confidently wrong about both.
 *
 * So once a kickoff exists, the date and the time are BOTH derived from it.
 * They cannot disagree, because they come from the same instant.
 *
 * WHY IT SWAPS AFTER MOUNT INSTEAD OF RENDERING LOCAL IMMEDIATELY
 *
 * These pages are prerendered, so a localised string rendered on the server
 * carries the BUILD machine's timezone. React would then hydrate a different
 * string over it — a mismatch, and a silent one, since which value survives
 * is not something to depend on.
 *
 * The fix is to render exactly what the server rendered on the first client
 * pass, then swap. useIsHydrated() reports false during SSR and during
 * hydration, so the first client render produces the same UTC-derived date the
 * server did; it flips to true immediately after, and the localised date and
 * time take over. Nothing to reconcile, and the card never renders empty: it
 * shows the date at once and gains the time a moment later.
 *
 * NO TIMEZONE LABEL
 *
 * `Intl` resolves to the reader's own zone, which is the one thing they do
 * not need told. "GMT+5:30" appended to your own local clock is noise.
 */

import { useEffect, useState } from "react";

/**
 * True once hydrated, false during SSR and the first client render.
 *
 * TWO TIDIER-LOOKING ALTERNATIVES THAT DO NOT WORK, BOTH TRIED:
 *
 * useSyncExternalStore(noopSubscribe, () => true, () => false) reads well and
 * is widely posted as "the modern way", but a subscribe that never notifies
 * gives React nothing to react to: the value stays on the server snapshot and
 * the time never appears. Verified in the browser, not assumed.
 *
 * suppressHydrationWarning is what React's own docs point at for timestamps,
 * but it only silences the warning — React keeps the server-rendered text for
 * that node rather than replacing it, so the reader would be left looking at
 * the build machine's timezone with no warning that it happened.
 *
 * So: set state on mount. The lint rule below is a good default that this is a
 * genuine exception to — a mount-only flag, no dependencies, one render.
 */
function useIsHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount-only
    // flag; see the note above. Rendering the localised time during hydration
    // is precisely what causes the mismatch this component exists to avoid.
    setHydrated(true);
  }, []);
  return hydrated;
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type KickoffVariant = "weekday" | "short";

/** Server/first-client pass: the matchday, read in UTC so it is deterministic. */
function utcDate(iso: string, variant: KickoffVariant): string {
  // A bare "2026-08-29" parses as UTC midnight; noon avoids any edge where a
  // future change to this helper might shift the day.
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return variant === "weekday" ? `${DAYS[d.getUTCDay()]} ${day}` : day;
}

/** After mount: the same instant, in the reader's zone. */
function localParts(iso: string, variant: KickoffVariant) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const date = new Intl.DateTimeFormat(undefined, {
    weekday: variant === "weekday" ? "short" : undefined,
    day: "numeric",
    month: "short",
  }).format(d);
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
  return { date, time };
}

export function KickoffStamp({
  matchDate,
  kickoffUtc,
  variant = "weekday",
  timeClassName,
}: {
  /** Competition matchday, "YYYY-MM-DD". Always present; the fallback. */
  matchDate: string;
  /** Exact instant, ISO 8601 with offset. Null on rows scraped before it existed. */
  kickoffUtc?: string | null;
  /** "weekday" -> "Sat 29 Aug". "short" -> "29 Aug". */
  variant?: KickoffVariant;
  /** Applied to the time only, so callers can de-emphasise it. */
  timeClassName?: string;
}) {
  const hydrated = useIsHydrated();
  const local = hydrated && kickoffUtc ? localParts(kickoffUtc, variant) : null;

  if (!local) return <>{utcDate(matchDate, variant)}</>;

  return (
    <>
      {local.date}
      <span className={timeClassName}>{local.time}</span>
    </>
  );
}
