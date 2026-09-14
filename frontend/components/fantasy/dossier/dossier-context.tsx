"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { loadFplPlayerDossier } from "@/lib/actions/fpl-dossier";
import type { FplPlayerDossier } from "@/lib/queries/fpl-team";

/**
 * Who has been looked up, and what came back. THE CACHE, NOT THE VIEW.
 *
 * WHY THIS PROVIDER EXISTS AT ALL — and it is a structural requirement, not a
 * tidiness preference.
 *
 * The dossier panel has to render in the right-hand column of the pitch grid,
 * and that column is built by `Squad` in app/fantasy/team/page.tsx, which sits
 * INSIDE the page's `<Suspense>` boundary. Any `?gw=` or `?st=` navigation
 * re-suspends that boundary, unmounts its whole subtree and remounts it. A
 * panel holding its own fetched state in there would throw the dossier away on
 * every gameweek step and fetch it again on the way back.
 *
 * So the state lives here, mounted ABOVE the boundary beside
 * `FplSelectionProvider`, and the panel below is a pure reader. Unmount and
 * remount costs a render; it does not cost a request.
 *
 *
 * KEYED ON (PLAYER, GAMEWEEK), NOT ON PLAYER.
 *
 * The same player has a different dossier in GW3 than in GW7 — both trend
 * series stop at the gameweek being viewed, and the "this gameweek" price and
 * transfer figures are that gameweek's. Keying on the element id alone would
 * show GW7 ownership under a GW3 heading after a single step backwards, which
 * is the exact class of bug this file's structure is otherwise designed to
 * avoid.
 *
 *
 * ONE REQUEST PER KEY, EVER — except after a failure.
 *
 * `requested` is a ref rather than state because nothing renders from it: it
 * answers "have we already asked?" for the fetch path only. Settled keys stay
 * in it, which is what makes re-selecting a player instant. A key is REMOVED
 * from it when the read fails, so choosing him again retries rather than
 * showing the same error until reload — an FPL timeout is transient and the
 * user's instinct after seeing one is to click again.
 *
 * It also makes the effect that calls `request` safe to run twice, which
 * React's development double-invoke guarantees it will.
 */

/** What we hold for one (player, gameweek) pair. */
export type FplDossierEntry =
  /** Asked, nothing back yet. */
  | { status: "loading" }
  | { status: "ok"; dossier: FplPlayerDossier }
  /** Not one of the fifteen, or no manager linked. The panel renders nothing. */
  | { status: "none" }
  /** In the squad, but our ingest has never met him. Gets a sentence. */
  | { status: "unknown_player" }
  /** FPL didn't answer. Gets a sentence, and a retry on re-selection. */
  | { status: "unavailable" };

interface FplDossierApi {
  /**
   * What we hold for this pair, or null if it has never been asked for.
   *
   * NULL IS THE FIRST-RENDER STATE AND THE PANEL MUST TREAT IT AS LOADING.
   * `request` is called from an effect, and effects run after paint — so the
   * render in which a selection first appears sees null here. Rendering
   * nothing for it would make the click visibly do nothing for a frame, which
   * is the bug `FplReplacementsSection` documents at length.
   */
  get: (elementId: number, gameweek: number) => FplDossierEntry | null;
  /** Fetch this pair unless it is already held or in flight. Idempotent. */
  request: (elementId: number, gameweek: number) => void;
}

const FplDossierContext = createContext<FplDossierApi | null>(null);

function keyOf(elementId: number, gameweek: number): string {
  return `${elementId}|${gameweek}`;
}

export function FplDossierProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Map<string, FplDossierEntry>>(
    () => new Map(),
  );
  const requested = useRef<Set<string>>(new Set());

  const request = useCallback((elementId: number, gameweek: number) => {
    const key = keyOf(elementId, gameweek);
    if (requested.current.has(key)) return;
    requested.current.add(key);

    // Synchronously marked loading so a second caller in the same tick is a
    // no-op and the panel has something better than null on its next render.
    setEntries((prev) => new Map(prev).set(key, { status: "loading" }));

    const settle = (entry: FplDossierEntry) => {
      // A failed read is forgotten, so re-selecting him tries again.
      if (entry.status === "unavailable") requested.current.delete(key);
      setEntries((prev) => new Map(prev).set(key, entry));
    };

    loadFplPlayerDossier({ elementId, gameweek })
      .then((result) => {
        settle(
          result.state === "ok"
            ? { status: "ok", dossier: result.dossier }
            : { status: result.state },
        );
      })
      // The action already turns a failed FPL read into `unavailable`; this
      // catches the network under it — a call that never landed at all.
      .catch(() => settle({ status: "unavailable" }));
  }, []);

  const get = useCallback(
    (elementId: number, gameweek: number) =>
      entries.get(keyOf(elementId, gameweek)) ?? null,
    [entries],
  );

  const value = useMemo<FplDossierApi>(() => ({ get, request }), [get, request]);

  return (
    <FplDossierContext.Provider value={value}>
      {children}
    </FplDossierContext.Provider>
  );
}

export function useFplDossier(): FplDossierApi {
  const context = useContext(FplDossierContext);
  if (!context) {
    throw new Error("useFplDossier must be used inside <FplDossierProvider>.");
  }
  return context;
}

/**
 * What the two failure statuses SAY, in one place.
 *
 * THERE ARE TWO SURFACES READING THIS CACHE NOW — the desktop panel beside the
 * pitch and the mobile bottom sheet — and this is the wording a reader sees
 * when something has gone wrong. Two copies of it is how, in six months, the
 * phone apologises differently from the laptop for the same failure. The
 * statuses are declared a few lines up; the prose for each belongs beside them.
 *
 * `loading` and `none` have no copy on purpose: the first draws a skeleton and
 * the second renders nothing at all.
 */
export const DOSSIER_STATUS_COPY: Record<
  "unknown_player" | "unavailable",
  string
> = {
  unknown_player:
    "We don’t hold a profile for this player yet — FPL added him more recently than our last import. His stats will appear once he is in.",
  unavailable:
    "We couldn’t read his stats just now — the squad behind them didn’t come back. Choose him again in a moment.",
};

/**
 * Ask for a (player, gameweek) pair and read back what we hold.
 *
 * EXTRACTED SO THE PANEL AND THE SHEET CANNOT DRIFT. Both surfaces run the
 * identical sequence — request in an effect, read from the cache during render
 * — and both depend on the same subtlety: `request` is called from an effect,
 * effects run after paint, so THE FIRST RENDER AFTER A CLICK SEES `null`. That
 * null means "asked, nothing back yet", not "nothing to show". A second
 * hand-written copy of this is a second chance to get that backwards, and the
 * symptom (a click that visibly does nothing for a frame) is the bug this
 * whole area is arranged to avoid.
 *
 * `elementId` IS NULLABLE and a null short-circuits the fetch. Callers keep the
 * "nothing is selected" branch themselves, because the two surfaces answer it
 * differently: the panel renders nothing, the sheet stays closed.
 */
export function useDossierEntry(
  elementId: number | null,
  gameweek: number,
): FplDossierEntry | null {
  const { get, request } = useFplDossier();

  useEffect(() => {
    if (elementId === null) return;
    request(elementId, gameweek);
  }, [elementId, gameweek, request]);

  return elementId === null ? null : get(elementId, gameweek);
}
