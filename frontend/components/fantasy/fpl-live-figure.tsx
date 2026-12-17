"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The summary bar's hero number, which counts to its new value when it moves.
 *
 * THE ONLY ANIMATED NUMBER ON THE PAGE, and it is this one because it is the
 * one that changes on its own while you watch: a refresh during a live
 * gameweek can take it from 41 to 47, and a figure that silently swaps reads
 * as a re-render rather than as six points scored. Everything else on the
 * page holds still.
 *
 * WHAT IT DOES. On a CHANGE of value — never on mount, so first paint and the
 * server render agree and there is no hydration mismatch — it counts from the
 * old number to the new one over ~360ms with an ease-out, and tints the figure
 * green for the moment it lands. Only while `live`: a settled gameweek's score
 * changing means the user stepped to another week, and counting 61 up to 78
 * there would dramatise a navigation.
 *
 * REDUCED MOTION GETS THE NEW NUMBER STRAIGHT AWAY, with no count and no tint.
 * Checked at the moment of change rather than once, so flipping the OS setting
 * mid-session is respected on the very next update.
 */

const COUNT_MS = 360;
const FLASH_MS = 700;

export function FplLiveFigure({
  value,
  live,
  className = "",
}: {
  value: number;
  /** Whether matches are in play — the only time a change is worth showing. */
  live: boolean;
  className?: string;
}) {
  const [shown, setShown] = useState(value);
  const [flashing, setFlashing] = useState(false);
  const previous = useRef(value);

  useEffect(() => {
    const from = previous.current;
    previous.current = value;
    if (from === value) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Every setState below runs inside a frame or timer callback, never in
    // the effect body — see `react-hooks/set-state-in-effect`.
    if (reduce || !live) {
      const raf = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(raf);
    }

    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / COUNT_MS);
      // Exponential ease-out: most of the distance early, settling gently.
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      setShown(Math.round(from + (value - from) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame((now) => {
      setFlashing(true);
      step(now);
    });
    const unflash = setTimeout(() => setFlashing(false), FLASH_MS);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(unflash);
    };
  }, [value, live]);

  return (
    <span
      className={`text-stat-hero transition-colors duration-200 ease-out motion-reduce:transition-none ${
        flashing ? "text-result-win" : ""
      } ${className}`}
    >
      {shown}
    </span>
  );
}
