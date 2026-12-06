"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";

/**
 * Shows `before` until kickoff, `after` from then on, on a page whose HTML is
 * cached forever.
 *
 * WHY THE CLOCK IS READ IN THE BROWSER. Every query behind the match page is
 * `cacheLife("max")`, refreshed only when the scrape pipeline revalidates the
 * "match" tag, which happens after the final whistle. A server-side
 * `Date.now()` would freeze at whenever the page was first rendered (and
 * Cache Components refuses one without `connection()`, which would make every
 * match page dynamic). So the server renders both branches and the browser
 * picks one.
 *
 * NO FLASH OF THE WRONG BRANCH, on either way in:
 *   - Hard load: an inline script runs while the HTML is still parsing and
 *     sets `data-ko` before the first paint. It is rendered only during SSR
 *     and hydration, never on a client render: React 19 logs an error for a
 *     <script> it has to create itself, and would not run it anyway.
 *   - Client navigation: the clock is read during render, so the first
 *     render is already the right branch.
 * After hydration React re-reads the clock before paint, and a reader
 * sitting on the page across kickoff is flipped by a timer.
 *
 * Crawlers and no-JS readers get `before`, which is the right page for a
 * fixture.
 */

const noop = () => () => {};

/** setTimeout clamps anything longer than this (~24.8 days) to 0. */
const MAX_TIMEOUT = 2 ** 31 - 1;

export function KickoffGate({
  kickoffMs,
  before,
  after,
}: {
  kickoffMs: number;
  before: ReactNode;
  after: ReactNode;
}) {
  // True on the server and during hydration, false on client renders.
  const hydrating = useSyncExternalStore(noop, () => false, () => true);

  // The clock as an external store: one timer, firing at kickoff.
  const subscribe = useCallback(
    (onChange: () => void) => {
      const wait = kickoffMs - Date.now();
      if (wait <= 0 || wait > MAX_TIMEOUT) return () => {};
      const t = setTimeout(onChange, wait);
      return () => clearTimeout(t);
    },
    [kickoffMs],
  );
  const started = useSyncExternalStore(
    subscribe,
    () => Date.now() >= kickoffMs,
    () => false,
  );

  return (
    <div
      className="group/ko"
      data-ko={started ? "after" : "before"}
      // The inline script may already have set data-ko="after".
      suppressHydrationWarning
    >
      {hydrating && (
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(s){if(Date.now()>=${kickoffMs})s.parentElement.setAttribute("data-ko","after")})(document.currentScript)`,
          }}
        />
      )}
      <div className="group-data-[ko=after]/ko:hidden">{before}</div>
      <div className="hidden group-data-[ko=after]/ko:block">{after}</div>
    </div>
  );
}
