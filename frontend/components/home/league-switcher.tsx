"use client";

/**
 * The league switcher at the top of the hub -- the one control that changes
 * which league the whole page is about. It replaced six per-section filters
 * that all wrote the same state (HUB_LEAGUE_SWITCHER_PLAN.md).
 *
 * DESKTOP ONLY. Phones get the floating league pill instead
 * (components/layout/mobile-league-pill.tsx), rendered from the root layout.
 *
 * LINKS, NOT BUTTONS. Each option is a real <Link href="/leagues/<slug>">, so
 * it can be middle-clicked, opened in a new tab and crawled -- the two hubs
 * link to each other. `onNavigate` fires only for in-app SPA navigation (not a
 * modifier-click), and cancelling it hands the switch to `setLeague`, which
 * owns the optimistic selection and the race guards in lib/home/hub-chrome.tsx.
 * Letting the Link navigate on its own would bypass both.
 *
 * Each card carries its OWN `league-<slug>` scope, so the inactive card's
 * hover wash is its own league's colour, and the sliding active highlight
 * changes colour as it crosses from one card to the other.
 *
 * DOCKING.
 *
 * When the switcher's top edge slides under the sticky header, it unmounts and
 * the header chip (components/layout/header-league-chip.tsx) mounts in the
 * same commit. Three shared `layoutId`s -- the surface, the active crest, the
 * active league name -- make that one continuous morph rather than a swap.
 * Scrolling back up reverses it.
 *
 * A fixed-height placeholder stays in the flow either way, so docking never
 * moves the page. That also means there is no feedback loop to guard against:
 * the observed box is the same size docked or not.
 */

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { motion, MotionConfig } from "motion/react";
import { useHubScope } from "@/lib/home/hub-route";
import {
  HUB_DOCK_INSTANT,
  HUB_DOCK_QUERY,
  HUB_DOCK_SPRING,
  useHubDock,
  useHubRegistry,
  useSetHubDock,
} from "@/lib/home/hub-chrome";
import { useBandLift } from "@/components/home/hub-backdrop";
import { useMediaQuery } from "@/components/ui/use-media-query";
import { cn } from "@/lib/utils";

/** Crest width on the card. Height scales from each crest's own 26px-wide
 *  height (lib/constants/leagues.ts), because the badges are not square. */
const CREST_W = 40;

export function LeagueSwitcher({
  preview = false,
}: {
  /**
   * The loading screen's copy (app/leagues/[competition]/loading.tsx): the
   * same cards, so the hero doesn't change shape in the gap, but no dock
   * observer and no shared layoutIds -- it is not the page, and must neither
   * drive the header chip nor pair with it.
   */
  preview?: boolean;
} = {}) {
  const { league, leagues, setLeague, isSwitching } = useHubScope();
  const dock = useHubDock();
  const setDock = useSetHubDock();
  const registry = useHubRegistry();
  const lift = useBandLift();
  const isDesktop = useMediaQuery(HUB_DOCK_QUERY);
  const placeholderRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const activeLinkRef = useRef<HTMLAnchorElement>(null);

  /**
   * Shared-layout ids only on desktop. The chip never renders on a phone, and
   * a `layoutId` left on the switcher would make it pair with nothing -- or,
   * after a resize, with the last measured box of a `display: none` chip,
   * which is a zero rect at the top-left corner. This is behaviour with no CSS
   * equivalent, the one use components/ui/use-media-query.ts allows; the
   * layout itself stays in CSS (`hidden md:flex`).
   */
  const shared = isDesktop === true && !preview;
  const docked = shared && (dock?.docked ?? false);
  const transition = dock?.animate ? HUB_DOCK_SPRING : HUB_DOCK_INSTANT;

  /**
   * Watch for the switcher sliding under the sticky header.
   *
   * Docks when its TOP edge passes the header's bottom, not once it is fully
   * hidden -- by then the morph would start from a box behind the header that
   * nobody can see. The header's height is measured rather than assumed: the
   * sticky wrapper (app/layout.tsx, `data-sticky-chrome`) holds the ticker
   * too, which is 40px or nothing depending on the route and the day.
   *
   * A layout effect so the first reading -- on mount, and on every Activity
   * reveal -- lands before paint and never animates. Only the visible page
   * instance runs this: Activity tears down a hidden instance's effects, so
   * its observers stop with it.
   */
  useLayoutEffect(() => {
    if (!setDock || preview) return;
    if (isDesktop !== true) {
      // Phones never dock; `null` means the breakpoint isn't known yet.
      if (isDesktop === false) setDock(false, { animate: false });
      return;
    }
    const el = placeholderRef.current;
    if (!el) return;
    const chrome = document.querySelector<HTMLElement>("[data-sticky-chrome]");
    const chromeHeight = () => chrome?.offsetHeight ?? 0;

    // Skipped while a keep-position switch is about to restore the reader's
    // section (lib/home/hub-chrome.tsx): this reading would be taken BEFORE
    // that scroll, from a position the reader never sees. The observer's
    // first callback, which lands after it, reports the real answer.
    if (!registry?.hasPendingAnchor()) {
      setDock(el.getBoundingClientRect().top < chromeHeight(), {
        animate: false,
      });
    }

    let io: IntersectionObserver | null = null;
    const observe = () => {
      io?.disconnect();
      io = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.rootBounds) return;
          const next = entry.boundingClientRect.top < entry.rootBounds.top;
          // Hand focus across if it is inside the side about to unmount: this
          // surface when docking, the header chip when undocking.
          const from = next
            ? surfaceRef.current
            : document.querySelector("[data-hub-league-chip]");
          setDock(next, {
            animate: true,
            focusHandoff:
              from !== null && from.contains(document.activeElement),
          });
        },
        // [0, 1]: a fast scroll can jump straight past the 1 threshold, and
        // the 0 crossing still has to report.
        { rootMargin: `-${chromeHeight()}px 0px 0px 0px`, threshold: [0, 1] },
      );
      io.observe(el);
    };
    observe();

    // The ticker can appear or vanish under us; re-anchor when it does.
    const ro = chrome ? new ResizeObserver(observe) : null;
    if (chrome) ro?.observe(chrome);

    return () => {
      io?.disconnect();
      ro?.disconnect();
    };
  }, [isDesktop, setDock, preview, registry]);

  // Undocking with focus in the chip: give it to the active card instead.
  useLayoutEffect(() => {
    if (!docked && dock?.focusHandoff) activeLinkRef.current?.focus();
  }, [docked, dock?.focusHandoff]);

  // Outside a hub page there is no registry to draw (see useHubScope).
  if (leagues.length === 0) return null;

  return (
    <MotionConfig reducedMotion="user">
      <nav aria-label="League" className="hidden md:flex justify-center pt-6">
        {/* The placeholder: keeps the switcher's exact box in the flow while
            docked, and is what the observer watches. 82px = 72px cards + the
            surface's 4px padding and 1px border, top and bottom. */}
        <div ref={placeholderRef} className="h-20.5 w-115">
          {!docked && (
            <motion.div
              ref={surfaceRef}
              layoutId={shared ? "hub-league-surface" : undefined}
              transition={transition}
              // Motion corrects border-radius through the scale only when it
              // is set as a style, not a class.
              style={{ borderRadius: 18 }}
              onLayoutAnimationStart={() => lift?.(true)}
              onLayoutAnimationComplete={() => lift?.(false)}
              className="grid h-full grid-cols-2 gap-1 border border-text-primary/6 bg-text-primary/2 p-1"
            >
              {leagues.map((l) => {
                const active = l.id === league;
                const crestH = Math.round((l.logoHeight * CREST_W) / 26);
                return (
                  <Link
                    key={l.id}
                    ref={active ? activeLinkRef : undefined}
                    href={`/leagues/${l.id}`}
                    aria-current={active ? "page" : undefined}
                    scroll={false}
                    onNavigate={(e) => {
                      e.preventDefault();
                      setLeague(l.id);
                    }}
                    className={cn(
                      `league-${l.id}`,
                      "relative flex h-18 items-center gap-3 overflow-hidden rounded-[14px] px-4",
                      "transition-colors duration-200",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30",
                      active
                        ? "text-text-primary"
                        : "text-text-primary/45 hover:bg-(--league-wash) hover:text-text-primary/75",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="hub-switcher-active"
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[14px] bg-(--league-wash-lg) shadow-[inset_0_0_0_1px_var(--league-hairline)]"
                        transition={{ type: "spring", stiffness: 500, damping: 40 }}
                      />
                    )}

                    <motion.img
                      layoutId={active && shared ? "hub-league-crest" : undefined}
                      transition={transition}
                      src={l.logo}
                      alt=""
                      width={CREST_W}
                      height={crestH}
                      className="relative shrink-0 object-contain transition-[opacity,filter] duration-200"
                      style={{
                        width: CREST_W,
                        height: crestH,
                        opacity: active ? 1 : 0.5,
                        filter: active ? "none" : "saturate(0.4)",
                      }}
                    />

                    <span className="relative flex min-w-0 flex-col leading-tight">
                      <motion.span
                        layoutId={active && shared ? "hub-league-name" : undefined}
                        layout="position"
                        transition={transition}
                        className="truncate text-[15px] font-bold"
                      >
                        {l.name}
                      </motion.span>
                      {l.season && (
                        <span className="font-mono text-[12px] text-text-primary/35">
                          {l.season}
                        </span>
                      )}
                    </span>

                    {active && isSwitching && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-1 h-0.5 overflow-hidden rounded-full"
                      >
                        <span className="hub-switch-progress block h-full w-1/3 rounded-full bg-league-primary" />
                      </span>
                    )}
                  </Link>
                );
              })}
            </motion.div>
          )}
        </div>
      </nav>
    </MotionConfig>
  );
}
