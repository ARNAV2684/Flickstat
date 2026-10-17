"use client";

import { useRef, useState, useEffect, useCallback } from "react";

interface Props {
  children: React.ReactNode[];
}

export function StatCarousel({ children }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const count = children.length;

  /* ── Scroll to slide ── */
  const scrollTo = useCallback(
    (idx: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const card = el.children[idx] as HTMLElement | undefined;
      if (card) {
        el.scrollTo({ left: card.offsetLeft - 16, behavior: "smooth" });
      }
    },
    [],
  );

  /* ── Check scroll capabilities ── */
  const checkScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 1);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 1);
  }, []);

  /* ── Track active via IntersectionObserver ── */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const idx = Array.from(el.children).indexOf(e.target as HTMLElement);
            if (idx >= 0) setActive(idx);
          }
        });
      },
      { root: el, threshold: 0.6 },
    );
    Array.from(el.children).forEach((c) => obs.observe(c));
    return () => obs.disconnect();
  }, [count]);

  /* ── Listen for scroll and resize ── */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    checkScroll();

    el.addEventListener("scroll", checkScroll, { passive: true });
    window.addEventListener("resize", checkScroll);

    const timer = setTimeout(checkScroll, 100);

    return () => {
      el.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
      clearTimeout(timer);
    };
  }, [checkScroll, count]);

  /* ── Auto-advance ── */
  useEffect(() => {
    if (paused || count <= 1) return;
    const timer = setInterval(() => {
      setActive((prev) => {
        const next = (prev + 1) % count;
        scrollTo(next);
        return next;
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [paused, count, scrollTo]);

  /* ── Pause on touch ── */
  const handleInteraction = () => {
    setPaused(true);
    // Resume after 10s of no interaction
    const t = setTimeout(() => setPaused(false), 10000);
    return () => clearTimeout(t);
  };

  const handlePrev = () => {
    setPaused(true);
    const newIndex = Math.max(0, active - 1);
    scrollTo(newIndex);
    setActive(newIndex);
  };

  const handleNext = () => {
    setPaused(true);
    const newIndex = Math.min(count - 1, active + 1);
    scrollTo(newIndex);
    setActive(newIndex);
  };

  return (
    <div className="relative">
      <div className="relative">
        {/* Scroll container */}
        <div
          ref={scrollRef}
          className="flex gap-3 overflow-x-auto snap-x snap-mandatory hide-scrollbar px-4 -mx-4 md:gap-5 md:px-8 md:-mx-8"
          onTouchStart={handleInteraction}
          onMouseDown={handleInteraction}
        >
          {children.map((child, i) => (
            <div key={i} className="snap-center shrink-0 w-full md:w-[420px] lg:w-[480px]">
              {child}
            </div>
          ))}
        </div>

        {/* Navigation Arrows */}
        {count > 1 && (
          <>
            <button
              onClick={handlePrev}
              disabled={!canScrollLeft}
              className="hidden md:flex absolute -left-2 md:-left-7 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-[4px] bg-orange-500 items-center justify-center text-text-primary hover:bg-[#E0432F] transition-all duration-200 cursor-pointer disabled:opacity-20 disabled:pointer-events-none"
              aria-label="Previous slide"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <button
              onClick={handleNext}
              disabled={!canScrollRight}
              className="hidden md:flex absolute -right-2 md:-right-7 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-[4px] bg-orange-500 items-center justify-center text-text-primary hover:bg-[#E0432F] transition-all duration-200 cursor-pointer disabled:opacity-20 disabled:pointer-events-none"
              aria-label="Next slide"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </>
        )}
      </div>

      {/* Dot indicators */}
      <div className="flex justify-center gap-1.5 mt-3">
        {Array.from({ length: count }).map((_, i) => (
          <button
            key={i}
            onClick={() => { scrollTo(i); setActive(i); setPaused(true); }}
            className="transition-all duration-300"
            style={{
              width: i === active ? 18 : 6,
              height: 6,
              borderRadius: 3,
              background: i === active ? "rgba(var(--fs-ink-rgb),0.35)" : "rgba(var(--fs-ink-rgb),0.08)",
            }}
          />
        ))}
      </div>
    </div>
  );
}
