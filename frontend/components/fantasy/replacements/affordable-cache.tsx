"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { fetchAffordable, type AffordableResult } from "./player-replace-api";

/**
 * One in-flight-or-settled request per (player, gameweek) for the AFFORDABLE
 * band, shared by everything on the page that needs it.
 *
 * WHY THIS EXISTS. The player rail's "Suggested in" needs the affordable band
 * the moment a player is selected, and the replacements section needs the same
 * band when the reader asks for the full list. Two independent caches would
 * mean two identical requests for one click path; this hands both the same
 * promise.
 *
 * ABOVE THE SQUAD'S SUSPENSE BOUNDARY, like the selection and dossier
 * providers, so a `?gw=`/`?st=` navigation does not throw the answers away.
 *
 * A FAILURE IS NOT KEPT. `unavailable` and `signed_out` drop the entry, so the
 * next ask retries — the same rule the dossier cache and the section's own
 * band cache follow. Settled answers stay for the life of the page.
 *
 * NO ABORT. Two consumers can share one request, so neither may cancel it; a
 * superseded consumer simply ignores the answer when it lands.
 */

type Fetcher = (
  elementId: number,
  gameweek: number | null,
) => Promise<AffordableResult>;

const AffordableCacheContext = createContext<Fetcher | null>(null);

function keyOf(elementId: number, gameweek: number | null): string {
  return `${elementId}|${gameweek ?? ""}`;
}

export function FplAffordableCacheProvider({ children }: { children: ReactNode }) {
  const held = useRef(new Map<string, Promise<AffordableResult>>());

  const get = useCallback<Fetcher>((elementId, gameweek) => {
    const key = keyOf(elementId, gameweek);
    const existing = held.current.get(key);
    if (existing) return existing;

    const promise = fetchAffordable(
      elementId,
      gameweek,
      new AbortController().signal,
    )
      .catch((): AffordableResult => ({ state: "unavailable" }))
      .then((result) => {
        if (result.state === "unavailable" || result.state === "signed_out") {
          held.current.delete(key);
        }
        return result;
      });
    held.current.set(key, promise);
    return promise;
  }, []);

  return (
    <AffordableCacheContext.Provider value={get}>
      {children}
    </AffordableCacheContext.Provider>
  );
}

/** The shared fetcher. Same promise for the same (player, gameweek). */
export function useSharedAffordable(): Fetcher {
  const context = useContext(AffordableCacheContext);
  if (!context) {
    throw new Error(
      "useSharedAffordable must be used inside <FplAffordableCacheProvider>.",
    );
  }
  return context;
}

/**
 * The affordable band for one player, or null while it is on its way.
 *
 * `elementId === null` means nothing selected: no request, always null. The
 * result is matched to its key, so a slow answer for the previous player can
 * never be drawn under the next one's name.
 */
export function useAffordableBand(
  elementId: number | null,
  gameweek: number | null,
): AffordableResult | null {
  const get = useSharedAffordable();
  const [state, setState] = useState<{
    key: string;
    result: AffordableResult;
  } | null>(null);
  const key = elementId === null ? null : keyOf(elementId, gameweek);

  useEffect(() => {
    if (elementId === null || key === null) return;
    let live = true;
    get(elementId, gameweek).then((result) => {
      if (live) setState({ key, result });
    });
    return () => {
      live = false;
    };
  }, [elementId, gameweek, key, get]);

  return state !== null && state.key === key ? state.result : null;
}
