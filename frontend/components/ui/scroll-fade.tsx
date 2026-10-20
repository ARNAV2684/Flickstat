"use client";

import { useEffect, useRef, useState, type HTMLAttributes } from "react";

/**
 * A horizontal scroller whose left / right edges fade out while there is more
 * content hidden past them — the chips appear to recede into the border rather
 * than being sliced off by it. Drop-in for a `div` with `overflow-x-auto`.
 *
 * The fade itself is CSS (`.scroll-fade` in app/globals.css). This component
 * only decides WHICH edges fade, by toggling `data-fade-l` / `data-fade-r`:
 *   - left fades once you've scrolled away from the start,
 *   - right fades while there is anything left to scroll to,
 *   - neither fades on a row that fits — no chip is ever dimmed for nothing.
 *
 * It re-measures on scroll, on resize, and when chips are added, removed or
 * change width (a filter change alters the counts inside them), so the edges
 * stay honest without the parent having to tell it anything.
 *
 * The scroller bleeds 2px above and below its content (padding cancelled by a
 * negative margin, also in globals.css) so its clip never lands on a chip's
 * border. That costs nothing in layout — unless you give it vertical padding
 * of your own, which replaces the bleed's padding on that side but not its
 * margin. Pair `pb-*` with `mb-0`, `pt-*` with `mt-0`, `py-*` with `my-0`.
 *
 * Server render and first paint show no fade; it appears after hydration.
 * That is the safe default — guessing "fade right" would dim the last chip of
 * a row that turns out to fit.
 */
export function ScrollFade({
  className = "",
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const [fadeL, setFadeL] = useState(false);
  const [fadeR, setFadeR] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      // 1px of slack: hi-DPI screens report fractional scrollLeft, so the
      // true end can read as 0.4px short of it.
      setFadeL(el.scrollLeft > 1);
      setFadeR(el.scrollLeft < max - 1);
    };

    // Watch the scroller and every chip in it, so a chip that grows (or a
    // new set of chips after a filter change) re-measures the overflow.
    const ro = new ResizeObserver(update);
    const observeAll = () => {
      ro.disconnect();
      ro.observe(el);
      for (const child of Array.from(el.children)) ro.observe(child);
    };
    const mo = new MutationObserver(() => {
      observeAll();
      update();
    });

    observeAll();
    mo.observe(el, { childList: true });
    el.addEventListener("scroll", update, { passive: true });
    const raf = requestAnimationFrame(update);

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", update);
      ro.disconnect();
      mo.disconnect();
    };
  }, []);

  return (
    <div
      {...rest}
      ref={ref}
      data-fade-l={fadeL || undefined}
      data-fade-r={fadeR || undefined}
      className={`scroll-fade ${className}`}
    >
      {children}
    </div>
  );
}
