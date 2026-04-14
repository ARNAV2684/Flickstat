"use client";

import { useRef, useState, useEffect, useCallback } from "react";

interface Props {
  children: React.ReactNode[];
}

export function StatCarousel({ children }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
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

  return (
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
              background: i === active ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.08)",
            }}
          />
        ))}
      </div>
    </div>
  );
}
