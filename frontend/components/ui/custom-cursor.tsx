"use client";

import { useEffect, useRef } from "react";

/**
 * Magnetic Data Dot — desktop-only custom cursor with three states.
 *
 * Idle:   8px solid coral dot, trails the mouse, gently breathes so the cursor
 *         feels alive between interactions.
 * Aware:  10px, warmer coral, brighter glow. Fires over any generic interactive
 *         element (link/button/summary/form control). No morph, no wrap — just a
 *         subtle brighten so movement across the page feels continuous.
 * Wrap:   translucent ring hugging the target's bounding box. Reserved for elite
 *         CTAs (opt-in via `data-cursor="wrap"`) so the ring stays meaningful
 *         instead of firing on every link.
 *
 * Explicit opt-out at any ancestor with `data-cursor="none"`. Skipped entirely
 * on coarse pointers; easing collapses under prefers-reduced-motion.
 *
 * While the page is actively scrolling, the dot shrinks and dims briefly so it
 * gets out of the way of what the user is reading.
 */

const IDLE_SIZE = 12;
const AWARE_SIZE = 14;
const SCROLL_SIZE = 8;
const WRAP_PAD = 6;
const LERP = 0.22;
const SCROLL_IDLE_MS = 250;

const CORAL = "#FF7B5C";
const CORAL_AWARE = "#FF9560";
const CORAL_WRAP_FILL = "rgba(255, 123, 92, 0.08)";
const GLOW_IDLE = "0 0 12px rgba(255, 123, 92, 0.45)";
const GLOW_AWARE = "0 0 18px rgba(255, 149, 96, 0.55)";
const GLOW_WRAP = "0 0 22px rgba(255, 123, 92, 0.22)";
const GLOW_QUIET = "0 0 6px rgba(255, 123, 92, 0.3)";

const AWARE_SELECTOR =
  'a, button, [role="button"], [role="link"], summary, input, select, textarea, [data-cursor="aware"]';
const WRAP_SELECTOR = '[data-cursor="wrap"]';

type CursorState = "idle" | "aware" | "wrap";

export function CustomCursor() {
  const cursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(any-pointer: fine)").matches) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lerp = reduced ? 1 : LERP;

    const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const rendered = {
      x: mouse.x,
      y: mouse.y,
      w: IDLE_SIZE,
      h: IDLE_SIZE,
      r: 999,
    };
    let wrapEl: HTMLElement | null = null;
    let state: CursorState = "idle";
    let scrolling = false;
    let scrollTimeout: ReturnType<typeof setTimeout> | null = null;
    let rafId = 0;

    document.body.classList.add("has-custom-cursor");

    const onMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };

    const onOver = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t) return;

      // Ancestor opt-out wins over everything.
      if (t.closest('[data-cursor="none"]')) {
        wrapEl = null;
        state = "idle";
        return;
      }

      const wrapTarget = t.closest(WRAP_SELECTOR) as HTMLElement | null;
      if (wrapTarget) {
        wrapEl = wrapTarget;
        state = "wrap";
        return;
      }

      wrapEl = null;
      state = t.closest(AWARE_SELECTOR) ? "aware" : "idle";
    };

    const onScroll = () => {
      scrolling = true;
      if (scrollTimeout) clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        scrolling = false;
      }, SCROLL_IDLE_MS);
    };

    const targetOf = () => {
      // Guard: wrap target got unmounted mid-hover.
      if (wrapEl && !document.body.contains(wrapEl)) {
        wrapEl = null;
        state = "idle";
      }

      if (state === "wrap" && wrapEl) {
        const rect = wrapEl.getBoundingClientRect();
        const cs = getComputedStyle(wrapEl);
        const r = parseFloat(cs.borderTopLeftRadius) || 0;
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          w: rect.width + WRAP_PAD * 2,
          h: rect.height + WRAP_PAD * 2,
          r: r + WRAP_PAD,
        };
      }

      const size = scrolling
        ? SCROLL_SIZE
        : state === "aware"
          ? AWARE_SIZE
          : IDLE_SIZE;
      return { x: mouse.x, y: mouse.y, w: size, h: size, r: 999 };
    };

    const tick = () => {
      const t = targetOf();
      rendered.x += (t.x - rendered.x) * lerp;
      rendered.y += (t.y - rendered.y) * lerp;
      rendered.w += (t.w - rendered.w) * lerp;
      rendered.h += (t.h - rendered.h) * lerp;
      rendered.r += (t.r - rendered.r) * lerp;

      const node = cursorRef.current;
      if (node) {
        node.style.transform = `translate3d(${rendered.x - rendered.w / 2}px, ${
          rendered.y - rendered.h / 2
        }px, 0)`;
        node.style.width = `${rendered.w}px`;
        node.style.height = `${rendered.h}px`;
        node.style.borderRadius = `${rendered.r}px`;

        if (state === "wrap") {
          node.style.background = CORAL_WRAP_FILL;
          node.style.borderWidth = "1px";
          node.style.boxShadow = scrolling ? GLOW_QUIET : GLOW_WRAP;
        } else if (state === "aware") {
          node.style.background = CORAL_AWARE;
          node.style.borderWidth = "0px";
          node.style.boxShadow = scrolling ? GLOW_QUIET : GLOW_AWARE;
        } else {
          node.style.background = CORAL;
          node.style.borderWidth = "0px";
          node.style.boxShadow = scrolling ? GLOW_QUIET : GLOW_IDLE;
        }
        node.dataset.state = state;
      }
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("mouseover", onOver);
    rafId = requestAnimationFrame(tick);

    return () => {
      document.body.classList.remove("has-custom-cursor");
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mouseover", onOver);
      if (scrollTimeout) clearTimeout(scrollTimeout);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={cursorRef}
      aria-hidden
      data-state="idle"
      className="cursor-overlay pointer-events-none fixed left-0 top-0 z-[9999] hidden md:block border-solid will-change-transform"
      style={{
        borderColor: CORAL,
        transition:
          "background 140ms ease-out, border-width 140ms ease-out, box-shadow 200ms ease-out",
      }}
    />
  );
}
