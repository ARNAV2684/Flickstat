"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Mobile horizontal-scroll wrapper for the key-stats cards. Breaks out of the
 * page's px-4 gutter (-mx-4) so scrolled content reaches the screen edge, and
 * shows edge fade hints on whichever side still has hidden cards — the right
 * fade disappears at the end of the row, the left one only appears once the
 * row has been scrolled away from the start. On md+ it falls back to the
 * normal padded, wrapping layout (the fades are md:hidden anyway).
 */
export function KeyStatsScroller({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [showLeftFade, setShowLeftFade] = useState(false);
  const [showRightFade, setShowRightFade] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const canScroll = el.scrollWidth > el.clientWidth + 1;
      // At the end when scrollLeft has reached its max (1px tolerance for
      // sub-pixel rounding). Fade only while there's more to reveal.
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      // Same tolerance at the start: nothing hidden to the left until the row
      // has actually moved.
      const atStart = el.scrollLeft <= 1;
      setShowLeftFade(canScroll && !atStart);
      setShowRightFade(canScroll && !atEnd);
    };

    update();
    el.addEventListener("scroll", update, { passive: true });
    // Recompute when the container resizes (orientation change, font load,
    // content reflow).
    const ro = new ResizeObserver(update);
    ro.observe(el);

    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="relative -mx-4 md:mx-0">
      {/* Left fade hint — mobile only, hidden at the start of the row and
          revealed once cards have scrolled off the left edge. */}
      <div
        className="absolute left-0 top-0 bottom-0 w-6 z-10 pointer-events-none md:hidden transition-opacity duration-200"
        style={{
          background: "linear-gradient(to left, transparent, var(--color-bg-primary))",
          opacity: showLeftFade ? 1 : 0,
        }}
      />

      {/* Right fade hint for scroll — mobile only, pinned to the screen edge,
          fades out smoothly once the row is scrolled to the end. */}
      <div
        className="absolute right-0 top-0 bottom-0 w-6 z-10 pointer-events-none md:hidden transition-opacity duration-200"
        style={{
          background: "linear-gradient(to right, transparent, var(--color-bg-primary))",
          opacity: showRightFade ? 1 : 0,
        }}
      />

      <div
        ref={ref}
        className="flex gap-2.5 overflow-x-auto hide-scrollbar pb-1 pl-4 pr-8 md:px-0 md:flex-wrap md:overflow-x-visible"
      >
        {children}
      </div>
    </div>
  );
}
