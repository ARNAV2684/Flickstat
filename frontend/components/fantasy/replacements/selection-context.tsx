"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * Which of your fifteen is selected — in React state, on purpose, and not in
 * the URL.
 *
 * THE BUG THIS FIXES. The selection used to be `?sel=<element id>`, which made
 * it part of every link anyone copied out of the address bar. Two managers can
 * own the same player, so a URL shared from one team opens on the other with a
 * player already ringed and a replacement table already open — a choice the
 * second manager never made, and one they cannot tell from their own. It is
 * not a leak (the id is public, and it is *their* squad being described) but it
 * is a lie about what they clicked.
 *
 * `gw` and `st` stay in the URL because they describe the VIEW: which gameweek
 * and how far past budget to reach are the same question whoever is asking, so
 * they survive a share, a refresh and the back button correctly. A selection is
 * per-person and per-session, which is what component state is.
 *
 * THE COST, STATED PLAINLY: the replacement panel can no longer be a server
 * component, because the server no longer knows what is selected. It reaches
 * the server through `loadFplReplacements` instead. That is one action call per
 * selection against caches the page has already warmed — see that file.
 *
 * THE PROVIDER SITS ABOVE THE SQUAD'S SUSPENSE BOUNDARY, which is what keeps
 * the selection alive across a `gw` or `st` navigation. Mount it inside
 * `<Suspense>` and every reach-step click would silently clear the selection
 * when the boundary re-suspended and remounted its subtree.
 */
interface FplSelection {
  /** The selected FPL element id, or null when nothing is selected. */
  selectedElementId: number | null;
  /** Select him, or clear the selection if he is already the selected one. */
  toggle: (elementId: number) => void;
}

const FplSelectionContext = createContext<FplSelection | null>(null);

export function FplSelectionProvider({ children }: { children: ReactNode }) {
  const [selectedElementId, setSelectedElementId] = useState<number | null>(
    null,
  );

  // Toggling lives here rather than at the call site because "clicking the
  // selected player clears the selection" is a property of the selection
  // itself, and a card that had to work out whether it was the selected one
  // before deciding what to do would need to know about the other fourteen.
  const toggle = useCallback((elementId: number) => {
    setSelectedElementId((current) =>
      current === elementId ? null : elementId,
    );
  }, []);

  const value = useMemo<FplSelection>(
    () => ({ selectedElementId, toggle }),
    [selectedElementId, toggle],
  );

  return (
    <FplSelectionContext.Provider value={value}>
      {children}
    </FplSelectionContext.Provider>
  );
}

export function useFplSelection(): FplSelection {
  const context = useContext(FplSelectionContext);
  if (!context) {
    throw new Error(
      "useFplSelection must be used inside <FplSelectionProvider>.",
    );
  }
  return context;
}
