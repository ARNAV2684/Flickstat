"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fplTeamHref, parseStretchStep } from "@/lib/utils/fpl-replacements";

/**
 * Move between gameweeks: a step back, a step forward, and a jump to any one.
 *
 * A CLIENT COMPONENT, WHICH ALMOST NOTHING ELSE ON THIS PAGE IS. The arrows
 * alone would be two `<Link>`s and could render on the server; the menu is what
 * needs a browser, because a dropdown that cannot be dismissed by clicking away
 * or pressing Escape is a trap rather than a menu. `<details>`/`<summary>`
 * would have kept this on the server and was the first attempt — it gives
 * neither behaviour without script, so the honest version costs a few hundred
 * bytes and behaves like a menu. Nothing else moves to the client: the squad,
 * the pitch and every card stay server-rendered, and this holds no squad data.
 *
 * NAVIGATION IS `<Link>`, NOT `router.push`. Every gameweek is a real URL —
 * `?gw=3` — so a state is shareable, bookmarkable, and reachable by the back
 * button, and a middle-click opens it in a tab. `prefetch` is left at its
 * default so hovering a neighbouring gameweek warms it, which is most of the
 * perceived speed of stepping through a season.
 *
 * THE UPPER BOUND IS `latest`, NOT 38. FPL publishes a squad only once a
 * deadline has passed, so a future gameweek has nothing to show — see
 * `latestGameweekId` in fpl-team.ts. Weeks beyond it are rendered as disabled
 * cells rather than omitted, because a menu that stops at 3 in September looks
 * broken while one that greys out 4–38 explains itself.
 */

const FIRST_GAMEWEEK = 1;
const SEASON_GAMEWEEKS = 38;

function ChevronDown() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="h-3.5 w-3.5 shrink-0 opacity-60"
    >
      <path
        d="M4 6l4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Arrow({ direction }: { direction: "prev" | "next" }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4">
      <path
        d={direction === "prev" ? "M10 3L5 8l5 5" : "M6 3l5 5-5 5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ── The stepper buttons ──
   Square, so the two bracket the label symmetrically whatever the label says —
   "Gameweek 3" and "Gameweek 38" are different widths and a percentage-sized
   button would make the bar lopsided between them. */
const STEP_BASE =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border transition-colors";

const STEP_ENABLED =
  "border-text-primary/10 bg-text-primary/[0.03] text-text-primary/70 hover:border-text-primary/25 hover:bg-text-primary/[0.06] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500";

/* A dead end is shown, not hidden. Removing the arrow at GW1 would shift the
   label sideways on exactly one gameweek and make the bar look like it had
   lost a control. `aria-disabled` + no href takes it out of the tab order
   while leaving it on screen. */
const STEP_DISABLED =
  "border-text-primary/[0.06] bg-transparent text-text-primary/15 cursor-not-allowed";

function Step({
  direction,
  target,
  disabled,
  hrefFor,
}: {
  direction: "prev" | "next";
  target: number;
  disabled: boolean;
  hrefFor: (gw: number) => string;
}) {
  const label = direction === "prev" ? "Previous gameweek" : "Next gameweek";

  if (disabled) {
    return (
      <span className={`${STEP_BASE} ${STEP_DISABLED}`} aria-disabled="true" aria-label={label}>
        <Arrow direction={direction} />
      </span>
    );
  }

  return (
    <Link
      href={hrefFor(target)}
      scroll={false}
      aria-label={label}
      title={`Gameweek ${target}`}
      className={`${STEP_BASE} ${STEP_ENABLED}`}
    >
      <Arrow direction={direction} />
    </Link>
  );
}

export function FplGameweekSwitcher({
  current,
  latest,
}: {
  /** The gameweek being viewed. */
  current: number;
  /** The newest one with a published squad — the ceiling for both controls. */
  latest: number;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // THROUGH `fplTeamHref`, SO `?st=` SURVIVES A GAMEWEEK STEP. A bare
  // `?gw=N` replaces the whole query and quietly reset the reach toggle every
  // time the reader moved a week. Safe to read here: this renders inside the
  // squad's Suspense boundary, which `useSearchParams` requires.
  const searchParams = useSearchParams();
  const rawStretch = searchParams.get("st");
  const stretch = rawStretch === null ? null : parseStretchStep(rawStretch);
  const hrefFor = (gw: number) => fplTeamHref({ st: stretch }, { gw });

  // Dismissal, the two ways a menu is expected to close. Bound only while
  // open, so the page carries no idle listeners.
  useEffect(() => {
    if (!open) return;

    function onPointerDown(e: MouseEvent | TouchEvent) {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Marked handled, so the rail's comparison (which listens on window and
      // skips handled keys) does not close on the same press.
      e.preventDefault();
      setOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const weeks = Array.from(
    { length: SEASON_GAMEWEEKS },
    (_, i) => i + FIRST_GAMEWEEK,
  );

  return (
    <div
      ref={root}
      className="relative mb-3 rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] p-1.5 md:mb-4"
    >
      <div className="flex items-center justify-between gap-2">
        <Step
          direction="prev"
          target={current - 1}
          disabled={current <= FIRST_GAMEWEEK}
          hrefFor={hrefFor}
        />

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="menu"
          className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-2 py-1.5 font-mono text-[15px] font-bold leading-none tracking-tight text-text-primary transition-colors hover:bg-text-primary/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
        >
          <span className="truncate">Gameweek {current}</span>
          <ChevronDown />
        </button>

        <Step
          direction="next"
          target={current + 1}
          disabled={current >= latest}
          hrefFor={hrefFor}
        />
      </div>

      {open && (
        // Absolutely positioned so opening the menu does not push the pitch
        // down and then yank it back — the pitch is the tallest thing on the
        // page and any reflow of it is a visible jolt.
        <div
          role="menu"
          aria-label="Choose a gameweek"
          className="absolute left-0 right-0 top-[calc(100%+0.375rem)] z-30 rounded-[14px] border border-text-primary/10 bg-bg-elevated dark:bg-greys-700 p-2 shadow-lg"
        >
          <div className="grid grid-cols-6 gap-1 sm:grid-cols-10">
            {weeks.map((gw) => {
              const isCurrent = gw === current;
              const unavailable = gw > latest;

              if (unavailable) {
                return (
                  <span
                    key={gw}
                    aria-disabled="true"
                    title={`Gameweek ${gw} hasn't started`}
                    className="flex h-8 items-center justify-center rounded-[8px] font-mono text-[13px] font-semibold text-text-primary/15"
                  >
                    {gw}
                  </span>
                );
              }

              return (
                <Link
                  key={gw}
                  href={hrefFor(gw)}
                  scroll={false}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  aria-current={isCurrent ? "true" : undefined}
                  className={`flex h-8 items-center justify-center rounded-[8px] font-mono text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
                    isCurrent
                      ? "bg-orange-500 text-greys-950"
                      : "text-text-primary/70 hover:bg-text-primary/[0.06] hover:text-text-primary"
                  }`}
                >
                  {gw}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
