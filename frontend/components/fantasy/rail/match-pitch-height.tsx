"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * Makes the desktop player rail exactly as tall as the pitch beside it: its
 * top where it already sits (level with the gameweek switcher), its bottom
 * level with the bottom of the bench.
 *
 * MEASURED, NOT LAID OUT. The pitch's height comes from its width, which comes
 * from the viewport height (`PITCH_W` on the team page), and the column it
 * sits in carries a switcher above it and a legend below — so no grid or flex
 * rule can say "end where the bench ends". A grid `stretch` would end at the
 * legend instead, and at `xl` at whichever of the pitch column and the left
 * aside is taller.
 *
 * The result goes into `--fpl-rail-h`, which only the `lg` height utility on
 * the caller reads. Until it is set (server render, first paint) that
 * utility's `var()` is invalid and the height falls back to `auto`, so the
 * rail is simply its content's height for a frame rather than zero.
 *
 * WHAT IT WATCHES: the pitch (a viewport resize rescales it), its column (the
 * squad-as-of note above it comes and goes with the gameweek) and the grid (a
 * width change moves everything). Not the rail itself, so its own height can
 * never feed back into the measurement.
 *
 * A HIDDEN PITCH IS SKIPPED. With the replacements workspace open the team
 * view is `hidden` and the pitch measures 0; the last good height is kept, and
 * the observer fires again when the view comes back.
 *
 * Elements are found from this one upwards (`closest`), never from
 * `document`: Next keeps hidden route instances in the DOM with identical
 * markup, so a document-wide query can find someone else's pitch.
 */
export function FplMatchPitchHeight({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const grid = el?.closest<HTMLElement>("[data-fpl-team-grid]");
    const pitch = grid?.querySelector<HTMLElement>("[data-fpl-pitch]");
    if (!el || !grid || !pitch) return;
    const column = pitch.closest<HTMLElement>("[data-fpl-pitch-col]");

    const measure = () => {
      const p = pitch.getBoundingClientRect();
      if (p.height === 0) return;
      const top = el.getBoundingClientRect().top;
      el.style.setProperty("--fpl-rail-h", `${Math.max(0, Math.round(p.bottom - top))}px`);
    };

    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(pitch);
    observer.observe(grid);
    if (column) observer.observe(column);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
