"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * Makes the desktop player rail at least as tall as the pitch beside it: its
 * top where it already sits (level with the gameweek switcher), its bottom
 * level with the bottom of the bench, or lower when a player needs more room.
 *
 * AT LEAST, NOT EXACTLY, SO THE PAGE HAS ONE SCROLLBAR. The rail used to be
 * held to this height and scroll inside itself. A selected player overflows it
 * by ~170px on a laptop, so the page and the panel each had a scrollbar, side
 * by side, and the way to the full list sat behind the inner one.
 *
 * THE PITCH WAITS WHILE A LONG RAIL SCROLLS PAST. With the rail the taller of
 * the two, the pitch column is marked `data-stick` and goes sticky, so the
 * squad (and the preview of a compared player on it) stays in view. It is not
 * sticky otherwise: at `xl` the left aside can be the tallest column, and the
 * pitch would then slide out of line with the rail beside it.
 *
 * MEASURED, NOT LAID OUT. The pitch's height comes from its width, which comes
 * from the viewport height (`PITCH_W` on the team page), and the column it
 * sits in carries a switcher above it and a legend below — so no grid or flex
 * rule can say "end where the bench ends". A grid `stretch` would end at the
 * legend instead, and at `xl` at whichever of the pitch column and the left
 * aside is taller.
 *
 * The result goes into `--fpl-rail-h` on the rail and on the pitch column,
 * read by the caller's `lg` classes: the rail's minimum height, and how high
 * the column may stick with the bench still on screen. Until it is set (server
 * render, first paint) the `var()` is invalid and both fall back to nothing.
 *
 * WHAT IT WATCHES: the pitch (a viewport resize rescales it), its column (the
 * squad-as-of note above it comes and goes with the gameweek), the grid (a
 * width change moves everything) and the rail (a player opening or closing).
 * The height is read inside the pitch column, so neither the rail's own height
 * nor a stuck column can feed back into it.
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
    if (!column) return;

    const measure = () => {
      const p = pitch.getBoundingClientRect();
      if (p.height === 0) return;
      const top = column.getBoundingClientRect().top;
      const height = `${Math.max(0, Math.round(p.bottom - top))}px`;
      el.style.setProperty("--fpl-rail-h", height);
      column.style.setProperty("--fpl-rail-h", height);
      column.toggleAttribute("data-stick", el.offsetHeight > column.offsetHeight);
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
    observer.observe(column);
    observer.observe(el);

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
