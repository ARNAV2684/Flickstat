"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * A media query as React state — and a `null` that means "we do not know yet".
 *
 * WHAT THIS IS FOR, AND THE ONE THING IT MUST NOT BE USED FOR.
 *
 * `/fantasy/team` decides its mobile layout in CSS (`lg:hidden` /
 * `hidden lg:block`), never here. See §0.4 of FPL_MOBILE_TEAM_FLOW_PLAN.md for
 * the full argument; the short version is that this page streams its squad
 * inside a `<Suspense>` boundary, so a layout that depends on a post-mount
 * measurement would swap itself at the worst possible moment — after the
 * skeleton has already resolved into a pitch.
 *
 * This hook exists for BEHAVIOUR THAT HAS NO CSS EQUIVALENT: whether to lock
 * body scroll, whether to trap focus, whether to run a `scrollIntoView` that
 * only makes sense on a page without a drawer over it. All of those run in
 * effects, where the first-render `null` costs nothing.
 *
 * If you find yourself writing `isDesktop ? <A/> : <B/>`, the CSS seam is in
 * the wrong place. Move the seam, not this hook.
 *
 *
 * WHY `useSyncExternalStore` RATHER THAN `useState` + AN EFFECT.
 *
 * The effect version is the one everybody writes, and it renders `false`
 * before it renders the truth — so every consumer gets one frame of "not
 * matching" even on a 1440px screen. `useSyncExternalStore` lets the server
 * and the hydration pass return `null` explicitly and the client return the
 * real value on its first post-hydration render, which is one state change
 * rather than two and is honest about the gap instead of guessing across it.
 *
 * THE THREE-STATE RETURN IS THE POINT. `null` is not `false`. A caller that
 * treats them the same will lock body scroll on a desktop, or fail to lock it
 * on a phone for exactly one render. Branch on `=== true` / `=== false` and
 * let `null` mean "do nothing yet".
 */

/**
 * One `MediaQueryList` per query string, for the life of the page.
 *
 * `useSyncExternalStore` calls `getSnapshot` on every render and compares the
 * result with `Object.is`. Booleans compare fine, but building a fresh
 * `MediaQueryList` per call would also mean a fresh `subscribe` identity per
 * render, which makes React tear the subscription down and rebuild it every
 * time. Caching by query string keeps both stable, and two components watching
 * the same breakpoint share one listener.
 */
const lists = new Map<string, MediaQueryList>();

function listFor(query: string): MediaQueryList | null {
  // No `window` on the server, and no `matchMedia` in a handful of test
  // environments and very old WebViews. Both resolve to `null`, which is the
  // "we do not know" state rather than a guess.
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return null;
  }
  let list = lists.get(query);
  if (!list) {
    list = window.matchMedia(query);
    lists.set(query, list);
  }
  return list;
}

export function useMediaQuery(query: string): boolean | null {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const list = listFor(query);
      if (!list) return () => {};
      list.addEventListener("change", onStoreChange);
      return () => list.removeEventListener("change", onStoreChange);
    },
    [query],
  );

  const getSnapshot = useCallback(() => listFor(query)?.matches ?? null, [query]);

  // Server and hydration both see `null`. React re-renders with the client
  // snapshot immediately afterwards; there is no mismatch warning because
  // `useSyncExternalStore` is built for exactly this asymmetry.
  const getServerSnapshot = useCallback(() => null, []);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * The `/fantasy/team` mobile seam, written once.
 *
 * 1024px IS `lg`, AND IT IS THE SAME NUMBER THE PAGE GRID SWITCHES ON. The
 * grid in app/fantasy/team/page.tsx goes two-column at `lg`; the mobile flow
 * takes over below it. One seam, so there is no band of widths that gets half
 * of each treatment. See §0.3 of FPL_MOBILE_TEAM_FLOW_PLAN.md.
 *
 * If Tailwind's `lg` is ever re-themed, this constant has to move with it —
 * they are the same decision expressed in two languages, which is the reason
 * it is a named export rather than a string typed at four call sites.
 */
export const DESKTOP_QUERY = "(min-width: 1024px)";

export function useIsDesktop(): boolean | null {
  return useMediaQuery(DESKTOP_QUERY);
}

/**
 * Has the reader asked for less motion?
 *
 * Used by `OverlayPanel` to collapse its enter/exit transitions to nothing.
 * The CSS `motion-reduce:` variant handles the transition itself; this exists
 * because the component also has to know how long to stay mounted for an exit
 * animation that is not going to play.
 */
export function usePrefersReducedMotion(): boolean | null {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}
