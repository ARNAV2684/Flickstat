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
 * It owns the six things neither consumer should implement twice:
 *
 *   1. a portal to `document.body`
 *   2. a backdrop that closes on click
 *   3. dialog semantics — `role="dialog"`, `aria-modal`, a real label
 *   4. focus: in on open, trapped while open, RETURNED TO THE TRIGGER on close
 *   5. Escape, handled by the topmost panel only
 *   6. body scroll lock that survives two panels and restores the exact
 *      scroll position
 *
 * WHAT IT DELIBERATELY DOES NOT OWN: a close button, a grabber, a header, drag
 * gestures. Those differ per consumer — the sheet has a grabber, the drawer a
 * back chevron — and a primitive that guesses at them ends up with six props
 * to turn each one off.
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
 * THE ANDROID BACK GESTURE DOES NOT CLOSE THESE, AND THAT IS A DECISION WITH A
 * REASON RATHER THAN AN OVERSIGHT. §5.3 of FPL_MOBILE_TEAM_FLOW_PLAN.md asked
 * for it; Phase 6 traced it and declined.
 *
 * The standard implementation is a marker history entry — `pushState` on open,
 * close on `popstate`, and `history.back()` in the cleanup to pop the marker
 * when the panel is closed some other way. That last step is what makes it
 * unsafe HERE, specifically:
 *
 *   · The dossier sheet is mounted INSIDE the page's `<Suspense>` boundary, so
 *     any `?gw=`/`?st=` navigation unmounts it. Its cleanup would fire
 *     `history.back()` and undo the navigation the reader just asked for —
 *     tapping the reach toggle inside the drawer would bounce the URL back.
 *   · React gives no reliable way to tell "this effect is re-running" from
 *     "this component is going away", so the cleanup cannot simply skip the
 *     unmount case. The declaration-order trick that nearly works leaks the
 *     marker instead, which swallows the reader's next back press.
 *   · Next's App Router owns this history stack. A marker pushed underneath it
 *     is not something to validate by reading code.
 *
 * So: Escape, the backdrop, and each panel's own control. If the gesture is
 * wanted it needs a real device, and it probably needs the sheet mounted
 * OUTSIDE the Suspense boundary first — which in turn needs the resolved
 * gameweek to reach it from somewhere other than the squad render.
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

function useIsTopmost(id: string, layer: number, active: boolean): boolean {
  useEffect(() => {
    if (!active) return;
    stack.push({ id, layer, seq: seqCounter++ });
    notifyStack();
    return () => {
      const i = stack.findIndex((e) => e.id === id);
      if (i >= 0) stack.splice(i, 1);
      notifyStack();
    };
  }, [id, layer, active]);

  return useSyncExternalStore(
    subscribeStack,
    () => topId === id,
    // Nothing is topmost on the server, where nothing is open.
    () => false,
  );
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

/* ── Motion ──────────────────────────────────────────────────────────────── */

/** Enter and exit both. Long enough to read as a surface arriving, short
 *  enough that a double-tap does not queue behind it. */
const MOTION_MS = 220;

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
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [open, mounted]);

  useEffect(() => {
    if (open || !mounted) return;
    const timer = setTimeout(() => setMounted(false), exitMs);
    return () => clearTimeout(timer);
  }, [open, mounted, exitMs]);

  const isTopmost = useIsTopmost(id, layer, mounted);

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

  if (!canPortal || !mounted) return null;

  const backdropZ = BACKDROP_Z + layer * LAYER_STEP;
  const panelZ = PANEL_Z + layer * LAYER_STEP;

  const closed = side === "bottom" ? "translate-y-full" : "translate-x-full";
  const opened = side === "bottom" ? "translate-y-0" : "translate-x-0";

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
        className={`fixed inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-220 ease-out motion-reduce:transition-none ${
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
        style={{
          zIndex: panelZ,
          ...(side === "bottom" ? { height } : { width }),
        }}
        className={`fixed ${position} box-border flex flex-col overflow-hidden border border-text-primary/[0.08] bg-bg-card shadow-[0_-8px_40px_rgba(0,0,0,0.28)] outline-none transition-transform duration-220 ease-out motion-reduce:transition-none pb-[env(safe-area-inset-bottom)] ${
          entered ? opened : closed
        } ${className}`}
      >
        {children}
      </div>
    </>,
    document.body,
  );
}
