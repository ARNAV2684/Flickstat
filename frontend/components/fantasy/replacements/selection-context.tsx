"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";

/**
 * Which of your fifteen is selected — in React state, on purpose, and not in
 * the URL.
 *
 * THE BUG THIS FIXES. The selection used to be `?sel=<element id>`, which made
 * it part of every link anyone copied out of the address bar. Two managers can
 * own the same player, so a URL shared from one team opens on the other with a
 * player already ringed and a replacement list already open — a choice the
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
 * the server through `/api/fantasy/player-replace` instead: one request per
 * band, against caches the page has already warmed — see that route.
 *
 * THE PROVIDER SITS ABOVE THE SQUAD'S SUSPENSE BOUNDARY, which is what keeps
 * the selection alive across a `gw` or `st` navigation. Mount it inside
 * `<Suspense>` and every reach-step click would silently clear the selection
 * when the boundary re-suspended and remounted its subtree.
 *
 *
 * IT ALSO HOLDS WHETHER THE REPLACEMENT LIST HAS BEEN ASKED FOR, AND THAT IS
 * A SECOND, SEPARATE ACT.
 *
 * Selecting a player used to load the replacement list immediately — one
 * click bought a squad merge, a baseline read and two band queries. Most
 * selections are someone poking at their own fifteen rather than committing to
 * a transfer, so the list now waits behind the dossier panel's "See transfer
 * replacements" button, and `replacementsRequested` is the gate.
 *
 * IT BELONGS HERE, NOT IN A THIRD PROVIDER, because it is a property OF THE
 * SELECTION: it means "for this player", and it has to die with him.
 */
interface FplSelection {
  /** The selected FPL element id, or null when nothing is selected. */
  selectedElementId: number | null;
  /** Select him, or clear the selection if he is already the selected one. */
  toggle: (elementId: number) => void;
  /**
   * Has the user asked for replacements FOR THE CURRENT SELECTION?
   *
   * False on every new selection — see `toggle`. Nothing below the chip rail
   * renders or fetches until this is true.
   */
  replacementsRequested: boolean;
  /**
   * HOW MANY TIMES they have asked, for the current selection. 0 before the
   * first press.
   *
   * WHY A COUNT AND NOT JUST THE BOOLEAN ABOVE. The boolean gates the fetch,
   * which only needs to happen once. The SCROLL needs to happen on every
   * press — the table is already open and off-screen by the time someone
   * presses the button a second time, and taking them back down to it is the
   * only reason that press exists. A boolean cannot express "asked again",
   * because it has not changed.
   *
   * Both are derived from one piece of state; see the provider.
   */
  replacementsRequestId: number;
  /** Ask for them. Fetches once; scrolls every time. */
  requestReplacements: () => void;
  /**
   * The candidate being compared head-to-head with the selected player, or
   * null. Set from the rail's "Suggested in"; while set, the rail shows the
   * comparison and the pitch shows him in the selected player's slot.
   *
   * THE ROW ITSELF, NOT AN ID. The pitch card that draws the preview has no
   * band to look an id up in, and giving it one would mean every one of the
   * fifteen cards subscribing to a fetch. The rail, which does hold the band,
   * swaps in the fresh row when the band changes under it (a gameweek
   * switch) and clears it if he is no longer there.
   */
  compare: FplCandidate | null;
  setCompare: (candidate: FplCandidate | null) => void;
  /**
   * Compare one of the "Suggested in" avatars. Not `setCompare`: he was not
   * chosen from the replacement list, so whatever filters it was left with
   * must not decide who "Next candidate" goes to.
   */
  compareSuggested: (candidate: FplCandidate) => void;
  /** Called by the replacement list whenever its rows change. */
  setCompareList: (list: CompareList) => void;
  /**
   * A candidate under the pointer or keyboard focus in "Suggested in" — a
   * lighter, momentary preview on the pitch. Wins over `compare` while set,
   * so running a finger along the avatars previews each in turn.
   */
  hover: FplCandidate | null;
  setHover: (candidate: FplCandidate | null) => void;
  /**
   * The desktop replacements workspace is showing in place of the team view.
   *
   * NOT RESET BY `toggle`, unlike everything above it. Picking another player
   * on the workspace's strip of pitch is how the reader moves the list to his
   * position and budget; closing the workspace on that click would defeat it.
   */
  workspaceOpen: boolean;
  /** Open it. Remembers focus and scroll, so closing can hand both back. */
  openWorkspace: () => void;
  closeWorkspace: () => void;
  /** What had focus (the rail's CTA, normally) and where the page was
   *  scrolled when the workspace opened. Read by `FplTeamViews` on close. */
  workspaceReturnRef: RefObject<WorkspaceReturn | null>;
}

export interface WorkspaceReturn {
  focus: HTMLElement | null;
  scrollY: number;
}

/**
 * The replacement list as the reader has it: searched, filtered and sorted.
 * "Next candidate" walks it, so the card and the list agree on who is next.
 *
 * KEPT AFTER THE LIST CLOSES. The desktop workspace unmounts on "Back to team"
 * while the rail goes on comparing whoever was chosen in it.
 */
export interface CompareList {
  /** Whose replacements, in which gameweek. See `compareSubject`. */
  subject: string;
  rows: FplCandidate[];
}

/** A list only counts for the player and gameweek it was drawn for. */
export function compareSubject(
  elementId: number | null,
  gameweek: number | null,
): string {
  return `${elementId ?? ""}|${gameweek ?? ""}`;
}

const FplSelectionContext = createContext<FplSelection | null>(null);

// ITS OWN CONTEXT, because it changes with every search keystroke and only the
// two head-to-head cards read it. In the one above, all fifteen pitch cards
// would re-render each time.
const FplCompareListContext = createContext<CompareList | null>(null);

export function FplSelectionProvider({ children }: { children: ReactNode }) {
  const [selectedElementId, setSelectedElementId] = useState<number | null>(
    null,
  );
  // ONE PIECE OF STATE, TWO VALUES READ OFF IT. `> 0` is the gate and the
  // number itself is what the scroll effect watches. Keeping them as separate
  // state would let them disagree.
  const [replacementsRequestId, setReplacementsRequestId] = useState(0);
  const [compare, setCompare] = useState<FplCandidate | null>(null);
  const [compareList, setCompareList] = useState<CompareList | null>(null);
  const [hover, setHover] = useState<FplCandidate | null>(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const workspaceReturnRef = useRef<WorkspaceReturn | null>(null);

  const compareSuggested = useCallback((candidate: FplCandidate) => {
    setCompareList(null);
    setCompare(candidate);
  }, []);

  const openWorkspace = useCallback(() => {
    const active = document.activeElement;
    workspaceReturnRef.current = {
      focus: active instanceof HTMLElement ? active : null,
      scrollY: window.scrollY,
    };
    // A hover preview belongs to the rail's avatars, which are about to be
    // hidden — it would otherwise stick with nothing under the pointer.
    setHover(null);
    setWorkspaceOpen(true);
  }, []);
  const closeWorkspace = useCallback(() => {
    setHover(null);
    setWorkspaceOpen(false);
  }, []);

  // Toggling lives here rather than at the call site because "clicking the
  // selected player clears the selection" is a property of the selection
  // itself, and a card that had to work out whether it was the selected one
  // before deciding what to do would need to know about the other fourteen.
  const toggle = useCallback((elementId: number) => {
    setSelectedElementId((current) =>
      current === elementId ? null : elementId,
    );

    // THE RESET IS NOT OPTIONAL, AND IT IS UNCONDITIONAL.
    //
    // Two bugs live in the version of this function that forgets it. Leaving
    // the flag true would keep player A's replacement list on screen
    // underneath player B's dossier — a page stating something false about
    // what the reader just clicked. It would also fetch B's list without
    // being asked, which is the eager load the gate exists to remove.
    //
    // The cost, stated plainly: someone comparing two players presses the
    // button once per player. That is the trade — see §4.1 of
    // FPL_PLAYER_DOSSIER_PLAN.md, where keeping it sticky is logged as a
    // question worth revisiting once the flow has had some use.
    setReplacementsRequestId(0);
    // A comparison is against ONE outgoing player. Carrying it onto the next
    // selection would put A's candidate in B's slot on the pitch.
    setCompare(null);
    setHover(null);
  }, []);

  // Increments rather than setting true, so a second press is distinguishable
  // from the first. The fetch ignores the difference; the scroll does not.
  const requestReplacements = useCallback(() => {
    setReplacementsRequestId((n) => n + 1);
  }, []);

  const value = useMemo<FplSelection>(
    () => ({
      selectedElementId,
      toggle,
      replacementsRequested: replacementsRequestId > 0,
      replacementsRequestId,
      requestReplacements,
      compare,
      setCompare,
      compareSuggested,
      setCompareList,
      hover,
      setHover,
      workspaceOpen,
      openWorkspace,
      closeWorkspace,
      workspaceReturnRef,
    }),
    [
      selectedElementId,
      toggle,
      replacementsRequestId,
      requestReplacements,
      compare,
      compareSuggested,
      hover,
      workspaceOpen,
      openWorkspace,
      closeWorkspace,
    ],
  );

  return (
    <FplSelectionContext.Provider value={value}>
      <FplCompareListContext.Provider value={compareList}>
        {children}
      </FplCompareListContext.Provider>
    </FplSelectionContext.Provider>
  );
}

/** The list the comparison came from, or null: "Suggested in", or none yet. */
export function useCompareList(): CompareList | null {
  return useContext(FplCompareListContext);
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
