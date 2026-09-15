"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { usePrefersReducedMotion } from "./use-media-query";

/**
 * The one modal surface the mobile fantasy flow is built out of.
 *
 * TWO CONSUMERS, ONE IMPLEMENTATION: the player dossier sheet (`side="bottom"`)
 * and the replacements drawer (`side="right"`), which STACK — the drawer opens
 * over the sheet and closing it returns to the sheet still open underneath.
 * See FPL_MOBILE_TEAM_FLOW_PLAN.md §4.1 for the brief this implements and §5.1
 * for why the stacking is a requirement rather than an accident.
 *
 * It owns the things neither consumer should implement twice:
 *
 *   1. a portal to `document.body`
 *   2. a backdrop that closes on click
 *   3. dialog semantics — `role="dialog"`, `aria-modal`, a real label
 *   4. focus: in on open, trapped while open, RETURNED TO THE TRIGGER on close
 *   5. Escape, handled by the topmost panel only
 *   6. body scroll lock that survives two panels and restores the exact
 *      scroll position
 *
 * WHAT IT DELIBERATELY DOES NOT OWN: a close button, a grabber, a header.
 * Those differ per consumer — the sheet has a grabber, the drawer a back
 * chevron — and a primitive that guesses at them ends up with six props to
 * turn each one off. The swipe gesture is the exception, and belongs here for
 * the reason everything else does: it manipulates the panel's own transform,
 * which is this file's to own.
 *
 *
 * NO LIBRARY, AND THAT IS A CONSIDERED CHOICE. The house has no dialog
 * dependency, `components/compare/player-search-modal.tsx` already hand-rolls
 * backdrop + Escape + scroll lock, and the requirement here is two panels with
 * known behaviour. This file is the version of that modal's mechanics that
 * survives a second panel opening on top of the first — which is the only
 * thing it could not do.
 *
 *
 * IT ALSO OWNS TWO DISMISSAL GESTURES, ADDED 2026-09-14 ON REQUEST:
 *
 *   7. the Android/system BACK gesture, via a marker history entry
 *   8. SWIPE DOWN, for `side="bottom"` only
 *
 * Phase 6 had declined the back gesture, and the reason it gave was real: the
 * textbook implementation consumes its marker with `history.back()` in the
 * effect cleanup, and the dossier sheet unmounts on every `?gw=`/`?st=`
 * navigation — so that cleanup would undo the navigation the reader just
 * asked for. The version here keeps the marker and the listener but NEVER
 * consumes on unmount, only on a real close. See the back-gesture block below
 * for the mechanism and for the one bounded cost that choice leaves behind.
 */

/* ── The stack ────────────────────────────────────────────────────────────
   WHO IS ON TOP, which decides three things: who answers Escape, who traps
   focus, and who goes `inert`.

   A MODULE-LEVEL REGISTRY RATHER THAN CONTEXT, because the answer has to be
   correct across panels that are not in the same React subtree — the sheet is
   mounted by the dossier column and the drawer by the replacements section,
   which are siblings under the page. A provider wrapping both would work and
   would mean every future consumer has to remember to be inside it.

   ORDERED BY `layer` FIRST, MOUNT ORDER SECOND. Mount order alone is not
   enough: React effects run child-first and mount order across two independent
   subtrees is not something either consumer should have to reason about. The
   explicit layer makes "the drawer is above the sheet" a stated fact rather
   than an emergent one. */

interface StackEntry {
  id: string;
  layer: number;
  seq: number;
  /**
   * How to dismiss this panel, read through a ref so the entry always calls
   * the CURRENT `onClose` rather than the one that was in scope when it
   * joined the stack. The back-gesture handler below is the only caller.
   */
  close: { current: () => void };
}

let seqCounter = 0;
const stack: StackEntry[] = [];
const stackListeners = new Set<() => void>();

/**
 * Cached because `useSyncExternalStore` compares snapshots with `Object.is` on
 * every render — recomputing "am I topmost?" per call is fine, but it must
 * return a stable value between notifications, and a module variable is the
 * simplest thing that does.
 */
let topId: string | null = null;

function recomputeTop(): void {
  let best: StackEntry | null = null;
  for (const entry of stack) {
    if (
      best === null ||
      entry.layer > best.layer ||
      (entry.layer === best.layer && entry.seq > best.seq)
    ) {
      best = entry;
    }
  }
  topId = best?.id ?? null;
}

function notifyStack(): void {
  recomputeTop();
  for (const listener of stackListeners) listener();
}

function subscribeStack(onStoreChange: () => void): () => void {
  stackListeners.add(onStoreChange);
  return () => {
    stackListeners.delete(onStoreChange);
  };
}

function useIsTopmost(
  id: string,
  layer: number,
  active: boolean,
  close: { current: () => void },
): boolean {
  useEffect(() => {
    if (!active) return;
    stack.push({ id, layer, seq: seqCounter++, close });
    if (stack.length === 1) window.addEventListener("popstate", onPopState);
    notifyStack();
    return () => {
      const i = stack.findIndex((e) => e.id === id);
      if (i >= 0) stack.splice(i, 1);
      if (stack.length === 0)
        window.removeEventListener("popstate", onPopState);
      notifyStack();
    };
  }, [id, layer, active, close]);

  return useSyncExternalStore(
    subscribeStack,
    () => topId === id,
    // Nothing is topmost on the server, where nothing is open.
    () => false,
  );
}

/* ── The system back gesture ──────────────────────────────────────────────
   ANDROID'S BACK IS WHAT A PHONE USER REACHES FOR TO CLOSE A THING, and
   without this it leaves the page instead — losing the squad, the selection
   and any table they had loaded.

   THE MECHANISM: one marker history entry per open panel, and a back press
   pops the marker instead of the page. One listener for the whole stack, not
   one per panel — with two panels open, a per-panel listener means one press
   is seen twice and both would close.

   `history.state` IS SPREAD, NEVER REPLACED. Next's App Router keeps its
   router tree in there; a bare `pushState({}, "")` erases it and client
   navigation stops working in ways that look nothing like this file.

   `selfPops` IS WHAT STOPS THE LOOP. Closing by backdrop, Escape or a button
   consumes the marker with `history.back()` — which fires `popstate`, which
   would otherwise close the NEXT panel down as well. The counter marks those
   as ours.

   THE ONE ROUGH EDGE, STATED PLAINLY: a panel that unmounts without closing —
   which the dossier sheet does on every `?gw=`/`?st=` navigation, because it
   lives inside the page's Suspense boundary — cannot consume its marker. It
   must not: `history.back()` there would undo the navigation the reader just
   asked for, which is the collision that made Phase 6 decline this in the
   first place. So that sequence leaves one stale marker, and one back press
   in it does nothing visible before the next one works. Bounded, rare, and
   the right way round: a swallowed press is recoverable, an undone navigation
   is not. */

/** Pops we caused ourselves, which must not read as a back press. */
let selfPops = 0;

function pushHistoryMarker(): void {
  window.history.pushState({ ...window.history.state, __fsOverlay: true }, "");
}

/** Consume the marker this panel pushed. Never call this on unmount. */
function consumeHistoryMarker(): void {
  selfPops += 1;
  window.history.back();
}

function onPopState(): void {
  if (selfPops > 0) {
    selfPops -= 1;
    return;
  }
  const top = stack.find((e) => e.id === topId);
  top?.close.current();
}

/* ── Body scroll lock ─────────────────────────────────────────────────────
   REFCOUNTED, BECAUSE TWO PANELS CAN BE OPEN AT ONCE. The naive version
   unlocks on the drawer's close while the sheet is still open, and the page
   starts scrolling behind a modal.

   `position: fixed` RATHER THAN `overflow: hidden` ALONE, because iOS Safari
   ignores the latter on `<body>` and happily rubber-bands the page behind the
   sheet. The cost of `position: fixed` is that the document jumps to the top,
   which is why the scroll offset is saved, applied as a negative `top`, and
   restored on unlock. Get the restore wrong and the symptom is the classic
   "closing the sheet teleported me to the top of the page".

   THE RESTORE IS FORCED INSTANT. If anything ever sets `scroll-behavior:
   smooth` on the document — nothing does today — an unlock would animate the
   page back to where it already looked like it was, which reads as the close
   animation being broken. */

let lockCount = 0;
let savedScrollY = 0;
let savedBodyStyle: Partial<CSSStyleDeclaration> | null = null;

function lockBodyScroll(): void {
  lockCount += 1;
  if (lockCount > 1) return;

  savedScrollY = window.scrollY;
  const { style } = document.body;
  savedBodyStyle = {
    position: style.position,
    top: style.top,
    left: style.left,
    right: style.right,
    width: style.width,
    overflow: style.overflow,
  };

  style.position = "fixed";
  style.top = `-${savedScrollY}px`;
  style.left = "0";
  style.right = "0";
  style.width = "100%";
  style.overflow = "hidden";
}

function unlockBodyScroll(): void {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount > 0 || savedBodyStyle === null) return;

  const { style } = document.body;
  style.position = savedBodyStyle.position ?? "";
  style.top = savedBodyStyle.top ?? "";
  style.left = savedBodyStyle.left ?? "";
  style.right = savedBodyStyle.right ?? "";
  style.width = savedBodyStyle.width ?? "";
  style.overflow = savedBodyStyle.overflow ?? "";
  savedBodyStyle = null;

  const root = document.documentElement;
  const previousBehaviour = root.style.scrollBehavior;
  root.style.scrollBehavior = "auto";
  window.scrollTo(0, savedScrollY);
  root.style.scrollBehavior = previousBehaviour;
}

/* ── Focus ───────────────────────────────────────────────────────────────── */

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "summary",
  "[contenteditable='true']",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    // `offsetParent === null` catches `display: none` ancestors, which is what
    // a collapsed section inside the panel looks like. It is not perfect —
    // `position: fixed` children report null too — but nothing inside either
    // consumer is fixed, and the alternative (`getClientRects`) forces layout
    // on every Tab.
    (el) => el.offsetParent !== null || el === document.activeElement,
  );
}

/* ── Motion, split in two ──
   ARRIVING AND LEAVING ARE NOT THE SAME GESTURE and were sharing one curve and
   one duration, which is what made the sheet feel heavy at the end of a close.

   ENTER DECELERATES. `cubic-bezier(0.32, 0.72, 0, 1)` is the iOS sheet curve:
   it leaves fast and settles slowly, so the surface reads as arriving under
   its own weight rather than being pushed. It is also what the EXPAND uses,
   because growing from half to full height is the same kind of motion.

   EXIT ACCELERATES. `ease-out` on the way out means the sheet crawls over the
   last few pixels — the reader has already decided, and the animation is
   making them wait for it. Accelerating away gets out of the way.

   EXIT IS ALSO SHORTER. Dismissal should feel immediate; arrival can afford to
   be graceful.

   THE CLASS STRINGS ARE WRITTEN OUT IN FULL AND THE DURATION IS REPEATED IN
   `MOTION_MS` BELOW, WHICH IS NOT AN OVERSIGHT. Tailwind reads source text, so
   a composed `duration-${EXIT_MS}` generates no CSS at all and the panel falls
   back to whatever duration it inherits — a class name has to appear
   literally. The 240 therefore lives twice and the two MUST agree. */
const ENTER_MOTION = "duration-320 ease-[cubic-bezier(0.32,0.72,0,1)]";
const EXIT_MOTION = "duration-240 ease-[cubic-bezier(0.4,0,1,1)]";

/**
 * How long a closing panel stays mounted, in milliseconds.
 *
 * MUST EQUAL THE `duration-*` IN `EXIT_MOTION` — 240 — or the node is torn out
 * from under its own animation (too short) or the page sits locked behind an
 * invisible panel (too long). They cannot be derived from one another; see the
 * note above.
 */
const MOTION_MS = 240;

/**
 * How far a sheet has to be dragged down before letting go dismisses it.
 *
 * 96px is about a thumb's comfortable travel and comfortably past the slop a
 * tap produces. Lower and the sheet closes when someone meant to scroll a list
 * that happened to be at the top; higher and the gesture stops feeling
 * connected to the sheet.
 */
const DISMISS_AFTER_PX = 96;

/* ── The z-index ladder ──────────────────────────────────────────────────
   THE SITE HEADER AND THE BOTTOM NAV ARE BOTH `z-50`
   (components/layout/header.tsx, components/layout/bottom-nav.tsx), so a
   modal at 50 is level with the nav and a backdrop at 40 sits UNDER it — the
   nav would stay lit and tappable through the dim. The ladder therefore starts
   above 50, not at it.

   Each layer takes a band of 20: backdrop at the base, panel ten above it, so
   the next layer's backdrop covers the previous layer's panel.

     layer 0 (sheet):  backdrop 60, panel 70
     layer 1 (drawer): backdrop 80, panel 90

   Both overlays COVER the bottom nav rather than sitting above it. A live
   navigation strip under a modal is how someone lands on /leagues mid-transfer
   — see §0.6 of the plan. */
const BACKDROP_Z = 60;
const PANEL_Z = 70;
const LAYER_STEP = 20;

export interface OverlayPanelProps {
  /** Whether the panel should be on screen. Exit animation is handled here. */
  open: boolean;
  /**
   * Called for every dismissal route — backdrop, Escape, or a consumer's own
   * close control. It must actually flip `open` to false; this component does
   * not close itself.
   */
  onClose: () => void;
  /** Which edge it arrives from. */
  side: "bottom" | "right";
  /**
   * The dialog's accessible name. A REAL ONE — "About Morgan Rogers", not
   * "Dialog". It is the first thing a screen reader announces and the only
   * thing distinguishing two open panels from each other.
   */
  label: string;
  /**
   * Stacking position. 0 unless something opens on top of this one.
   * See the ladder note above.
   */
  layer?: number;
  /** `side="bottom"` only. Any CSS length; use `dvh`, never `vh` (§0.6). */
  height?: string;
  /** `side="right"` only. */
  width?: string;
  /** Extra classes on the panel surface — background, radius, borders. */
  className?: string;
  children: ReactNode;
}

export function OverlayPanel({
  open,
  onClose,
  side,
  label,
  layer = 0,
  height = "60dvh",
  width = "min(560px, 96vw)",
  className = "",
  children,
}: OverlayPanelProps) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  /** Where a swipe-to-dismiss began, or null when no drag is in progress. */
  const dragStartY = useRef<number | null>(null);
  /** How far it has travelled, read on release. */
  const dragDistance = useRef(0);
  /** Who had focus when this opened, so it can be given back. */
  const triggerRef = useRef<HTMLElement | null>(null);

  const reducedMotion = usePrefersReducedMotion();
  // `null` (not yet known) is treated as "animate" — the common case, and the
  // wrong guess only costs a 220ms mount rather than any visible motion.
  const exitMs = reducedMotion === true ? 0 : MOTION_MS;

  /* ── Presence ──
     `mounted` outlives `open` by one animation so the exit can play; `entered`
     flips a frame after mount so the browser paints the off-screen transform
     BEFORE the transition to the on-screen one. Setting both in the same tick
     is the classic "it just appears" bug — there is no start value to animate
     from.

     THE `open` TRANSITION IS HANDLED DURING RENDER, NOT IN AN EFFECT. React's
     own "adjusting state when a prop changes" pattern: compare against the
     previous prop, set state, and React re-runs this component before touching
     the DOM. An effect doing the same work is what `react-hooks/
     set-state-in-effect` exists to reject, and it would be a worse
     implementation anyway — it paints one frame of the old state first, which
     on open is a frame of a fully-arrived panel with no animation. */
  /* ── Is this cleanup a close, or a teardown? ──
     The history marker below must be handed back on a CLOSE and kept on an
     UNMOUNT, and React runs the same cleanup for both. This effect is the
     sentinel that tells them apart: its cleanup runs only when the component
     is going away, and effect cleanups fire in declaration order — so DECLARED
     HERE, ABOVE THE MARKER EFFECT, it has already set the flag by the time the
     marker's cleanup reads it. Moving it below would silently invert the
     behaviour, which is the whole reason it is not sitting next to its
     reader. */
  const unmounting = useRef(false);
  useEffect(
    () => () => {
      unmounting.current = true;
    },
    [],
  );

  const [prevOpen, setPrevOpen] = useState(open);
  const [mounted, setMounted] = useState(open);
  const [entered, setEntered] = useState(false);

  if (prevOpen !== open) {
    setPrevOpen(open);
    // Opening mounts immediately and starts from the off-screen transform.
    // Closing starts the exit; `mounted` is cleared by the timer below, once
    // the transition has had its time.
    if (open) setMounted(true);
    setEntered(false);
  }

  /* `createPortal` needs a document, and the server does not have one.
     `useSyncExternalStore` is how a component reads "am I on the client?"
     without a setState in an effect: the server snapshot is `false`, the
     client's is `true`, and the subscription never fires because the answer
     cannot change. */
  const canPortal = useSyncExternalStore(
    useCallback(() => () => {}, []),
    () => true,
    () => false,
  );

  // Both setState calls below sit inside callbacks — a frame and a timer —
  // rather than in an effect body, which is what makes them legal and what
  // makes them correct: each one is a reply to something outside React.
  useEffect(() => {
    if (!open || !mounted) return;

    // WIPE ANY INLINE TRANSFORM LEFT BY A GESTURE BEFORE ANIMATING IN.
    // A swipe-dismiss parks `translateY(100%)` on the node so the exit can run
    // from where the finger left it (see `endDrag`). Normally the node then
    // unmounts and the next open builds a clean one — but re-selecting the
    // same player inside the exit's 240ms cancels the unmount timer, and the
    // panel would reopen still pinned off-screen by that leftover style. This
    // runs while the class is still the closed transform, so clearing it is
    // invisible and the entrance below starts from the right place.
    const panel = panelRef.current;
    if (panel) {
      panel.style.removeProperty("transform");
      panel.style.removeProperty("transition");
    }

    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [open, mounted]);

  useEffect(() => {
    if (open || !mounted) return;
    const timer = setTimeout(() => setMounted(false), exitMs);
    return () => clearTimeout(timer);
  }, [open, mounted, exitMs]);

  // The stack entry calls back through this, so a back press always reaches the
  // CURRENT `onClose` rather than the one captured when the panel opened.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const isTopmost = useIsTopmost(id, layer, mounted, onCloseRef);

  /* ── The back gesture's marker ──
     Pushed when the panel opens, consumed when it closes. Keyed on `open`
     rather than `mounted`, and that is the whole trick: `open` going false is
     a CLOSE and must give the marker back, while the component going away is
     an UNMOUNT and must not — `history.back()` there would undo a navigation.
     An effect keyed on `open` runs its cleanup for both, so the cleanup checks
     which happened — see the `unmounting` sentinel declared above. */
  useEffect(() => {
    if (!open) return;
    pushHistoryMarker();
    return () => {
      // Going away rather than closing: keep the marker. Giving it back here
      // is what would undo the reader's `?gw=`/`?st=` navigation.
      if (unmounting.current) return;
      consumeHistoryMarker();
    };
  }, [open]);

  /* ── Scroll lock ──
     Keyed on `mounted` rather than `open` so the page stays locked for the
     length of the exit animation. Unlocking while the panel is still sliding
     out lets the page jump behind it. */
  useEffect(() => {
    if (!mounted) return;
    lockBodyScroll();
    return () => unlockBodyScroll();
  }, [mounted]);

  /* ── Escape, topmost only ──
     The listener only exists on the topmost panel, so there is no dispatch
     logic and no chance of two panels both closing on one keypress. */
  useEffect(() => {
    if (!mounted || !isTopmost) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mounted, isTopmost, onClose]);

  /* ── Focus in, and back out ──
     THE PANEL ITSELF TAKES FOCUS, not its first button. It carries the dialog
     role and the label, so focusing it is what makes a screen reader announce
     "About Morgan Rogers, dialog" instead of reading a button out of context.
     `tabIndex={-1}` on the surface is what makes that possible.

     RESTORING ON UNMOUNT IS THE HALF PEOPLE FORGET. Without it, dismissing the
     sheet drops focus to `<body>` and the next Tab starts at the top of the
     site. Returning it to the player card also re-announces that card's
     `aria-pressed`, which is how a screen-reader user learns the selection
     cleared.

     NEITHER HALF RUNS WHILE SOMETHING IS ON TOP, AND THAT IS A FIX FOR A REAL
     SEQUENCE RATHER THAN A refinement. Found tracing Phase 6's first case:

       1. sheet open, drawer open over it
       2. the reader taps the reach toggle INSIDE the drawer, which is a
          `<Link>` to `?st=`
       3. that re-suspends the squad boundary — and the sheet is mounted inside
          it, so the sheet UNMOUNTS and remounts
       4. the old code's cleanup then handed focus to the sheet's trigger: a
          player card on the pitch, behind two modals

     So focus is moved in only when this panel is the topmost one, and handed
     back only if it still was when it went away. `wasTopmost` is a ref rather
     than the value in scope because the cleanup needs the LAST COMMITTED
     answer, and the effect that maintains it does not re-run on unmount —
     which is exactly the property that makes it correct here. */
  const wasTopmost = useRef(isTopmost);
  useEffect(() => {
    wasTopmost.current = isTopmost;
  }, [isTopmost]);

  useEffect(() => {
    if (!mounted) return;
    triggerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    return () => {
      // Something is above this panel: it owns focus, and taking it now would
      // pull the reader out of the thing they are actually looking at.
      if (!wasTopmost.current) return;
      const trigger = triggerRef.current;
      // `preventScroll`, because body scroll was restored microseconds ago and
      // the browser would otherwise scroll the trigger into view, undoing it.
      // `isConnected`, because a trigger inside a panel that has since closed
      // is no longer in the document.
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [mounted]);

  /* ONCE PER MOUNT, AND ONLY ON BECOMING TOPMOST.
     `isTopmost` is false on the very first render — the stack is joined in an
     effect — so this cannot key on `mounted` alone without racing that push.
     It also must not re-fire when a panel above closes and this one is top
     again: the closing panel has just handed focus to its own trigger, which
     is a control INSIDE this one, and that is a better place to be than this
     panel's root. `hasFocused` is what makes it once. */
  const hasFocused = useRef(false);
  useEffect(() => {
    if (!mounted) {
      hasFocused.current = false;
      return;
    }
    if (!isTopmost || hasFocused.current) return;
    hasFocused.current = true;

    const panel = panelRef.current;
    // A frame's delay: the panel is in the DOM but the enter transform is
    // still in flight, and focusing mid-transform makes some browsers scroll
    // the panel's container to chase it.
    const frame = requestAnimationFrame(() =>
      panel?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [mounted, isTopmost]);

  /* ── Focus trap ──
     Tab and Shift+Tab wrap within the panel. Only the topmost traps: the one
     underneath is `inert`, so its focusables are not reachable anyway, and two
     active traps would fight over the same keypress. */
  const onKeyDownCapture = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== "Tab" || !isTopmost) return;
      const panel = panelRef.current;
      if (!panel) return;

      const items = focusableWithin(panel);
      if (items.length === 0) {
        // Nothing to move to; keep focus on the panel rather than letting Tab
        // escape into the page behind.
        e.preventDefault();
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    },
    [isTopmost],
  );

  /* ── Swipe down to dismiss (`side="bottom"` only) ──
     THE GESTURE PEOPLE ACTUALLY USE. The grabber is a target; a flick down
     anywhere on the sheet is the reflex, and a sheet that ignores it feels
     stuck even though three other dismissals exist.

     IT ONLY STARTS WHEN THE CONTENT IS SCROLLED TO THE TOP, which is what
     stops it fighting the list inside. `dragAllowedFrom` walks up from the
     touched element to the panel looking for anything already scrolled — if
     the reader is half way down the spine, a downward drag scrolls the spine,
     exactly as it should, and the sheet does not move.

     IT WRITES THE TRANSFORM DIRECTLY RATHER THAN THROUGH STATE. A touchmove
     fires at screen rate, and a `setState` per frame on a subtree this size is
     how a drag goes janky on the mid-range Android this whole flow is for. The
     inline style is cleared on release and the class-driven transform takes
     over again — so the exit animation is untouched.

     NO VELOCITY, NO RUBBER-BANDING. A distance threshold is the whole of it;
     real gesture physics is a non-goal (§10 of the plan). */
  const dragAllowedFrom = (target: EventTarget | null): boolean => {
    let node = target instanceof HTMLElement ? target : null;
    const panel = panelRef.current;
    while (node && node !== panel) {
      if (node.scrollHeight > node.clientHeight && node.scrollTop > 0) {
        return false;
      }
      node = node.parentElement;
    }
    return true;
  };

  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (side !== "bottom" || e.touches.length !== 1) return;
    if (!dragAllowedFrom(e.target)) return;
    dragStartY.current = e.touches[0].clientY;
    dragDistance.current = 0;
  };

  const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = dragStartY.current;
    const panel = panelRef.current;
    if (start === null || !panel) return;

    // Downward only. An upward drag is the reader reaching for the content
    // above, and the sheet must not follow it off the top of the screen.
    const dy = Math.max(0, e.touches[0].clientY - start);
    dragDistance.current = dy;
    panel.style.transition = "none";
    panel.style.transform = dy > 0 ? `translateY(${dy}px)` : "";
  };

  const endDrag = () => {
    const panel = panelRef.current;
    if (dragStartY.current === null || !panel) return;
    const dy = dragDistance.current;
    dragStartY.current = null;
    dragDistance.current = 0;

    // The transition comes back either way — it is the thing the drag turned
    // off, and it is what animates whichever of the two endings follows.
    panel.style.transition = "";

    if (dy > DISMISS_AFTER_PX) {
      // CARRY ON DOWNWARD FROM WHERE THE FINGER LEFT IT.
      //
      // Clearing the inline transform here — which is what this did first —
      // hands the panel back to the `entered` class for one frame, and
      // `entered` is still true at this point because `onClose` has not been
      // called yet. So the sheet SNAPS BACK UP to its open position and only
      // then plays the exit from the top, which reads as a bounce on every
      // swipe-to-dismiss.
      //
      // Setting the end state explicitly instead lets the transition run from
      // the dragged position to off-screen, unbroken. The inline value beats
      // the class, and the class is about to say the same thing anyway.
      panel.style.transform = "translateY(100%)";
      onClose();
      return;
    }

    // Snap back: clearing the inline transform returns the panel to the
    // `entered` class, and the restored transition is what makes it spring
    // home rather than jump.
    panel.style.transform = "";
  };

  if (!canPortal || !mounted) return null;

  const backdropZ = BACKDROP_Z + layer * LAYER_STEP;
  const panelZ = PANEL_Z + layer * LAYER_STEP;

  const closed = side === "bottom" ? "translate-y-full" : "translate-x-full";
  const opened = side === "bottom" ? "translate-y-0" : "translate-x-0";

  // `entered` is the open state, so it also covers the expand — growing from
  // half to full height gets the arrival curve, which is what it is.
  const motion = entered ? ENTER_MOTION : EXIT_MOTION;

  const position =
    side === "bottom"
      ? "inset-x-0 bottom-0 rounded-t-[18px]"
      : "inset-y-0 right-0 rounded-l-[18px]";

  return createPortal(
    <>
      {/* Backdrop. A plain div rather than a button: it is decoration with a
          convenience click on it, and the dismissal routes that a keyboard or
          screen-reader user needs (Escape, and each consumer's own control)
          are real controls elsewhere. `aria-hidden` keeps it out of the
          accessibility tree entirely. */}
      <div
        aria-hidden="true"
        onClick={onClose}
        style={{ zIndex: backdropZ }}
        className={`fixed inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity ${motion} motion-reduce:transition-none ${
          entered ? "opacity-100" : "opacity-0"
        }`}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        // The panel underneath a stacked one is removed from the accessibility
        // tree and from the tab order in one attribute. React 19 takes this as
        // a boolean.
        inert={!isTopmost}
        onKeyDownCapture={onKeyDownCapture}
        // Passive by default in React, which is what we want: nothing here
        // calls `preventDefault`, so the browser keeps its own scrolling
        // behaviour for every touch this does not claim.
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={endDrag}
        onTouchCancel={endDrag}
        style={{
          zIndex: panelZ,
          ...(side === "bottom" ? { height } : { width }),
        }}
        // `height` IS IN THE TRANSITION LIST, AND THAT IS THE EXPAND FIX. The
        // sheet's two heights arrive as an inline style from its consumer, and
        // `transition-transform` alone animated the arrival but let the
        // 60dvh → 92dvh change snap. Growing a fixed element anchored to
        // `bottom: 0` moves only its top edge, and the scroll container inside
        // does not re-lay-out its children when its viewport changes height —
        // so this is far cheaper than animating a height usually is. The
        // drawer's height never changes, so it pays nothing for being here.
        className={`fixed ${position} box-border flex flex-col overflow-hidden border border-text-primary/[0.08] bg-bg-card shadow-[0_-8px_40px_rgba(0,0,0,0.28)] outline-none transition-[transform,height] ${motion} motion-reduce:transition-none pb-[env(safe-area-inset-bottom)] ${
          entered ? opened : closed
        } ${className}`}
      >
        {children}
      </div>
    </>,
    document.body,
  );
}
