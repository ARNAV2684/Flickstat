"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePrefersReducedMotion } from "@/components/ui/use-media-query";

/**
 * The signed-out /fantasy carousel: what is behind the sign-in, slide by slide.
 *
 * NATIVE SCROLL-SNAP, NOT A TRANSFORM TRACK. Swiping on a phone is the
 * browser's own gesture — momentum, rubber-banding and all — rather than a
 * touch handler re-implementing it badly. JS only drives the automatic advance
 * and the controls, by scrolling the same container a thumb would.
 *
 * AUTO-ADVANCE, AND THE THREE THINGS THAT STOP IT:
 *   - reduced motion: never starts (WCAG 2.2.2, and the house rule);
 *   - the pause button: stopped until pressed again;
 *   - hover, focus or touch: held while the reader is looking, then resumes.
 * A carousel that moves while someone is reading a slide is the single most
 * common complaint about carousels, so the reader always wins.
 *
 * THE PREVIEWS ARE INERT. They are the real components with real data, but a
 * preview is a picture of the product, not the product: nothing in it can be
 * focused, tabbed into or clicked, and a screen reader hears the slide's own
 * title and description instead of a hundred stat labels.
 */

export interface ShowcaseSlide {
  key: string;
  eyebrow: string;
  title: string;
  blurb: string;
  /** Server-rendered preview of the real screen. */
  preview: ReactNode;
}

const INTERVAL_MS = 6000;
/** How long a touch holds the carousel before it resumes on its own. */
const TOUCH_HOLD_MS = 9000;

export function ShowcaseCarousel({
  slides,
  label = "What you get",
}: {
  slides: ShowcaseSlide[];
  label?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  // `null` until mounted — treat "not known yet" as "do not move".
  const autoplay = reducedMotion === false && !userPaused;
  const running = autoplay && !held;

  const goTo = useCallback(
    (index: number) => {
      const track = trackRef.current;
      if (!track) return;
      const n = slides.length;
      const next = ((index % n) + n) % n;
      track.scrollTo({
        left: next * track.clientWidth,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    },
    [slides.length, reducedMotion],
  );

  // Active slide follows the scroll position, whoever moved it — a swipe, a
  // dot, an arrow or the timer — so the dots can never disagree with the view.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onScroll = () => {
      const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      setActive((prev) => (prev === i ? prev : i));
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!running || slides.length < 2) return;
    const id = setTimeout(() => goTo(active + 1), INTERVAL_MS);
    return () => clearTimeout(id);
  }, [running, active, goTo, slides.length]);

  useEffect(
    () => () => {
      if (touchTimer.current) clearTimeout(touchTimer.current);
    },
    [],
  );

  // EVERY PREVIEW IMAGE LOADS UP FRONT. The components inside the previews use
  // next/image's default `loading="lazy"`, and a lazy image in a horizontal
  // scroller only starts once its slide scrolls into view, so each slide
  // arrived with empty photo circles that filled in a beat later and read as
  // broken. Flipping the attribute to eager starts every request now; the
  // components themselves stay lazy everywhere else on the site.
  useEffect(() => {
    trackRef.current
      ?.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')
      .forEach((img) => {
        img.loading = "eager";
      });
  }, [slides]);

  const holdForTouch = () => {
    setHeld(true);
    if (touchTimer.current) clearTimeout(touchTimer.current);
    touchTimer.current = setTimeout(() => setHeld(false), TOUCH_HOLD_MS);
  };

  const current = slides[active];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      className="relative"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocusCapture={() => setHeld(true)}
      onBlurCapture={() => setHeld(false)}
      onTouchStart={holdForTouch}
    >
      <div
        ref={trackRef}
        className="hide-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
      >
        {slides.map((slide, i) => (
          <div
            key={slide.key}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${slides.length}: ${slide.title}`}
            className="w-full shrink-0 snap-center snap-always px-0.5"
          >
            <div className="grid items-center gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-8">
              <div className="text-center md:text-left">
                <p className="mb-2 font-mono text-[11px] font-bold uppercase tracking-[2px] text-orange-300 dark:text-orange-500/80">
                  {slide.eyebrow}
                </p>
                <h2 className="text-[22px] font-black leading-tight tracking-tight text-text-primary/90 md:text-[26px]">
                  {slide.title}
                </h2>
                <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-text-primary/50 md:mx-0">
                  {slide.blurb}
                </p>
              </div>

              {/* The frame: a window onto the real screen. Fixed height so the
                  carousel never jumps between slides, faded at the foot so a
                  preview that runs longer reads as "there is more" rather than
                  as a cut-off bug. */}
              <div
                inert
                aria-hidden
                className="relative h-[420px] overflow-hidden rounded-[16px] border border-text-primary/[0.06] bg-bg-primary dark:bg-greys-900 p-3 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.6)] md:h-[460px]"
              >
                {slide.preview}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-bg-primary to-transparent" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Controls ── */}
      <div className="mt-5 flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => goTo(active - 1)}
          aria-label="Previous slide"
          className="flex size-11 items-center justify-center rounded-full text-[18px] text-text-primary/50 transition-colors hover:bg-text-primary/[0.05] hover:text-text-primary/85"
        >
          <span aria-hidden>‹</span>
        </button>

        <div className="flex items-center">
          {slides.map((slide, i) => (
            <button
              key={slide.key}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Go to slide ${i + 1}: ${slide.title}`}
              aria-current={i === active ? "true" : undefined}
              className="flex size-11 items-center justify-center"
            >
              <span
                aria-hidden
                className={`block h-1.5 rounded-full transition-all motion-reduce:transition-none ${
                  i === active ? "w-6 bg-orange-500" : "w-1.5 bg-text-primary/25"
                }`}
              />
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => goTo(active + 1)}
          aria-label="Next slide"
          className="flex size-11 items-center justify-center rounded-full text-[18px] text-text-primary/50 transition-colors hover:bg-text-primary/[0.05] hover:text-text-primary/85"
        >
          <span aria-hidden>›</span>
        </button>

        {reducedMotion === false && (
          <button
            type="button"
            onClick={() => setUserPaused((p) => !p)}
            aria-label={userPaused ? "Play slideshow" : "Pause slideshow"}
            className="ml-1 flex size-11 items-center justify-center rounded-full font-mono text-[11px] font-bold uppercase tracking-[1px] text-text-primary/40 transition-colors hover:bg-text-primary/[0.05] hover:text-text-primary/80"
          >
            {userPaused ? "Play" : "Pause"}
          </button>
        )}
      </div>

      {/* Announced only when the reader is driving it; a slide changing on a
          timer every six seconds would otherwise talk over everything. */}
      <p className="sr-only" aria-live="polite">
        {!running && current
          ? `Slide ${active + 1} of ${slides.length}: ${current.title}`
          : ""}
      </p>
    </section>
  );
}
