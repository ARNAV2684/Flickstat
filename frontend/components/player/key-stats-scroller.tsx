"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Mobile horizontal-scroll wrapper for the key-stats cards. Breaks out of the
 * page's px-4 gutter (-mx-4) so scrolled content reaches the screen edge, and
 * shows a right-edge fade hint that disappears once there's nothing left to
 * scroll. On md+ it falls back to the normal padded, wrapping layout (the fade
 * is md:hidden anyway).
 */
export function KeyStatsScroller({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [showRightFade, setShowRightFade] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const canScroll = el.scrollWidth > el.clientWidth + 1;
      // At the end when scrollLeft has reached its max (1px tolerance for
      // sub-pixel rounding). Fade only while there's more to reveal.
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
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
      {/* Right fade hint for scroll — mobile only, pinned to the screen edge,
          fades out smoothly once the row is scrolled to the end. */}
      <div
        className="absolute right-0 top-0 bottom-0 w-8 z-10 pointer-events-none md:hidden transition-opacity duration-200"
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
