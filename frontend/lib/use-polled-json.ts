"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Fetch a JSON route now, then again on an interval, while the tab is visible.
 *
 * This replaces the Supabase Realtime subscriptions the World Cup widgets
 * used, which needed the database key in the browser. Polling one of our own
 * routes keeps the key on the server, and because those routes send a short
 * `s-maxage`, the CDN answers every viewer of a match from one database read
 * per window.
 *
 * `interval` may depend on the last response, so a widget can poll quickly
 * while a match is live and back off when it is not. A hidden tab does not
 * poll at all, and catches up immediately when it is shown again.
 *
 * `url` null means "nothing to fetch yet"; the data resets to null whenever
 * the url changes, so one match's data is never shown under another's.
 */
export function usePolledJson<T>(
  url: string | null,
  interval: number | ((data: T | null) => number),
): T | null {
  const [data, setData] = useState<T | null>(null);
  const [prevUrl, setPrevUrl] = useState(url);
  const intervalRef = useRef(interval);

  // Reset during render when the url changes, rather than in an effect.
  if (url !== prevUrl) {
    setPrevUrl(url);
    setData(null);
  }

  useEffect(() => {
    intervalRef.current = interval;
  });

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latest: T | null = null;

    const schedule = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      const every =
        typeof intervalRef.current === "function"
          ? intervalRef.current(latest)
          : intervalRef.current;
      timer = setTimeout(tick, every);
    };

    const tick = async () => {
      try {
        const res = await fetch(url);
        if (res.ok) {
          const json = (await res.json()) as T;
          if (!cancelled) {
            latest = json;
            setData(json);
          }
        }
      } catch {
        // A dropped request just waits for the next tick.
      }
      if (!cancelled) schedule();
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        void tick();
      } else {
        clearTimeout(timer);
      }
    };

    void tick();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [url]);

  return data;
}
