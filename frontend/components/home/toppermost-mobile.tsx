"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * "This Week's Top Performers" on phones: one award at a time, swiped or
 * stepped with chevrons.
 *
 * Desktop keeps the bento (weekly-performers-bento.tsx), which shows all five
 * at once. On a phone that grid collapses to five full-width cards stacked
 * down the page, which buries everything below it, so phones get this
 * instead.
 *
 * This component owns navigation only. Slides arrive already rendered (on
 * the server, as <TopperMostMobileCard>s wrapped in their player links), so
 * no stat data crosses into the client bundle.
 *
 * Swipe is native scroll-snap, so momentum and edge resistance are the
 * browser's, not ours. The chevrons, the counter and the segment bar are
 * driven from the scroll position, never the other way round, which keeps
 * all three in step however the user moved.
 *
 * No auto-advance, unlike <StatCarousel>: a stat card is read, not glanced
 * at, and a card moving under the reader's thumb is the opposite of
 * analytical.
 */

export interface TopperMostSlide {
  key: string;
  /** Award name, e.g. "Creative King". Used for the segment bar's labels and
   *  for screen readers ("2 of 5: Creative King"). */
  label: string;
  node: React.ReactNode;
}

interface Props {
  slides: TopperMostSlide[];
}

/** Phone tap target, per the 44px minimum. */
const TAP = 44;

export function TopperMostMobile({ slides }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const count = slides.length;

  /* Index from scroll position. Slides are exactly the track's width, so this
     is a division, with no observer needed. Rounding means the counter flips
     at the halfway point of a swipe, which is where snap would land anyway. */
  const sync = useCallback(() => {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    setActive(Math.max(0, Math.min(count - 1, i)));
  }, [count]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      el.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [sync]);

  const goTo = useCallback(
    (i: number) => {
      const el = trackRef.current;
      if (!el) return;
      const target = Math.max(0, Math.min(count - 1, i));
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollTo({ left: target * el.clientWidth, behavior: reduce ? "auto" : "smooth" });
    },
    [count],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goTo(active - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goTo(active + 1);
    }
  };

  if (count === 0) return null;
  const atStart = active === 0;
  const atEnd = active === count - 1;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="This week's top performers"
      onKeyDown={onKeyDown}
    >
      {/* ── Track ── */}
      <div
        ref={trackRef}
        className="hide-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
      >
        {slides.map((s, i) => (
          <div
            key={s.key}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}: ${s.label}`}
            // inert, not just aria-hidden: an off-screen card's player link
            // must not be reachable by Tab, or focus scrolls the track to a
            // card the counter says is not showing.
            inert={i !== active}
            className="w-full shrink-0 snap-center snap-always px-px"
          >
            {s.node}
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          {/* ── Controls: chevron · counter · chevron ── */}
          <div className="mt-3 flex items-center gap-2">
            <ChevronButton dir="prev" disabled={atStart} onClick={() => goTo(active - 1)} />

            <div className="flex min-w-0 flex-1 flex-col items-center gap-0.5" aria-live="polite">
              <span className="truncate font-mono text-[12px] font-bold uppercase tracking-[1.6px] text-text-primary/75">
                {slides[active].label}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-text-primary/35">
                {active + 1} of {count}
              </span>
            </div>

            <ChevronButton dir="next" disabled={atEnd} onClick={() => goTo(active + 1)} />
          </div>

          {/* ── Segment bar ──
              One segment per award, filled up to the current one so the bar
              doubles as progress through the set. Each segment is a full 44px
              tap target; the visible bar is just its 3px centre line. */}
          <div className="mt-1 flex gap-2">
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Show ${s.label}`}
                aria-current={i === active ? "true" : undefined}
                className="group flex flex-1 cursor-pointer items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
                style={{ height: TAP }}
              >
                <span
                  className={`h-[3px] w-full rounded-full transition-colors duration-200 motion-reduce:transition-none ${
                    i === active
                      ? "bg-orange-500"
                      : i < active
                        ? "bg-text-primary/30"
                        : "bg-text-primary/[0.08] group-hover:bg-text-primary/20"
                  }`}
                />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function ChevronButton({
  dir,
  disabled,
  onClick,
}: {
  dir: "prev" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === "prev" ? "Previous performer" : "Next performer"}
      className="flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-text-primary/[0.08] bg-text-primary/[0.03] text-text-primary/80 transition-colors duration-200 active:bg-orange-500/15 active:text-orange-300 disabled:cursor-default disabled:opacity-25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
      style={{ width: TAP, height: TAP }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={dir === "prev" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
      </svg>
    </button>
  );
}
