"use client";

import { useEffect, useRef, useState } from "react";
import type { FplStretchReplacements } from "@/lib/queries/fpl-team";
import type { StretchStep } from "@/lib/utils/fpl-replacements";
import { fetchStretch, type StretchResult } from "../replacements/player-replace-api";

/**
 * The workspace's stretch band — players above the budget, up to one reach
 * step — for one (player, gameweek, step).
 *
 * `step === 0` IS "EXACT": no stretch rows, no request.
 *
 * EVERY ANSWER IS KEPT for the life of the workspace, so stepping back to a
 * rung already seen is a render rather than a request. Failures are not kept;
 * the next ask retries. A superseded request is aborted — unlike the shared
 * affordable band, nobody else is waiting on this one.
 *
 * THE PREVIOUS RUNG STAYS ON SCREEN WHILE THE NEXT LOADS, but only for the
 * same player and gameweek: another player's over-budget rows under this
 * player's heading would be the wrong list, stated confidently.
 */

export interface StretchBandState {
  /** The rows to draw, or null (exact, or nothing usable yet). */
  data: FplStretchReplacements | null;
  /** `data` belongs to a different rung than the one asked for. */
  isStale: boolean;
  /** The asked-for rung failed. */
  failed: boolean;
}

export function useStretchBand(
  elementId: number | null,
  gameweek: number | null,
  step: 0 | StretchStep,
): StretchBandState {
  const base = elementId === null ? null : `${elementId}|${gameweek ?? ""}`;
  const key = base === null || step === 0 ? null : `${base}|${step}`;

  const held = useRef(new Map<string, StretchResult>());
  const [cache, setCache] = useState<ReadonlyMap<string, StretchResult>>(
    () => new Map(),
  );
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [lastShown, setLastShown] = useState<string | null>(null);

  useEffect(() => {
    if (key === null || elementId === null || step === 0) return;
    if (held.current.has(key)) return;
    const controller = new AbortController();
    fetchStretch(elementId, gameweek, step, controller.signal)
      .then((result) => {
        if (result.state === "unavailable" || result.state === "signed_out") {
          setFailedKey(key);
          return;
        }
        held.current.set(key, result);
        setCache(new Map(held.current));
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailedKey(key);
      });
    return () => controller.abort();
  }, [key, elementId, gameweek, step]);

  if (key === null) return { data: null, isStale: false, failed: false };

  const current = cache.get(key) ?? null;
  // Adjusted during render, so the frame a rung lands is already the frame it
  // becomes the fallback for the next one.
  if (current !== null && lastShown !== key) setLastShown(key);

  const failed = current === null && failedKey === key;
  const fallback =
    !failed && lastShown !== null && lastShown.startsWith(`${base}|`)
      ? (cache.get(lastShown) ?? null)
      : null;
  const shown = current ?? fallback;

  return {
    data: shown !== null && shown.state === "ok" ? shown.data : null,
    isStale: current === null && !failed,
    failed: failed || (current !== null && current.state !== "ok"),
  };
}
