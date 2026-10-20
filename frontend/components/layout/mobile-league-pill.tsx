"use client";

/**
 * The league hub's league control on phones: a small floating pill above the
 * bottom nav, showing the current league's crest. Tap it and it widens to
 * show every league; tap one to switch.
 *
 * WHY A PILL, AND WHY HERE. On a phone the thumb lives at the bottom of the
 * screen and the navbar is a stretch away, so the control sits by the bottom
 * nav instead. Desktop uses the big switcher under the navbar and its docked
 * header chip (components/home/league-switcher.tsx); phones get this and only
 * this (HUB_LEAGUE_SWITCHER_PLAN.md §2.4, §6).
 *
 * SCROLL BEHAVIOUR is Safari's address bar: there near the top of the page,
 * gone as soon as you scroll down to read, back the moment you scroll up --
 * the gesture that means "I'm looking for something" -- and back again at the
 * very bottom of the page. Scroll state is local to this component and
 * throttled to one read per frame, so scrolling never re-renders anything
 * else.
 *
 * Rendered from app/layout.tsx next to <BottomNav/>, not from the page:
 * pages are hidden rather than unmounted on navigation (see
 * lib/home/hub-chrome.tsx), and a league switch is a navigation, so a pill
 * inside the page would vanish and reappear on every switch. It mounts only
 * while a hub page is registered with the root and the route is a hub route.
 *
 * It does not share a `layoutId` with anything. A morph from the top of the
 * screen to the bottom reads as a glitch on a phone; it slides in on its own.
 */

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import {
  HUB_DOCK_QUERY,
  useHubChrome,
  type LeagueMeta,
  type SetLeagueOptions,
} from "@/lib/home/hub-chrome";
import type { LeagueId } from "@/lib/constants/leagues";
import { useMediaQuery } from "@/components/ui/use-media-query";
import { cn } from "@/lib/utils";

/** Movement smaller than this, in px, is jitter, not intent. */
const SCROLL_THRESHOLD = 8;
/** Always shown this close to the top of the page... */
const NEAR_TOP = 80;
/** ...and this close to the bottom. */
const NEAR_BOTTOM = 120;

const CREST_W = 24;
const SPRING = { type: "spring", stiffness: 520, damping: 40 } as const;

function crestHeight(l: LeagueMeta) {
  return Math.round((l.logoHeight * CREST_W) / 26);
}

export function MobileLeaguePill() {
  const chrome = useHubChrome();
  const pathname = usePathname();
  // Phones only. The layout seam is CSS (`md:hidden` below); this only spares
  // a desktop from running a scroll listener for a pill nobody can see.
  const isDesktop = useMediaQuery(HUB_DOCK_QUERY);

  const onHubRoute = pathname === "/" || pathname.startsWith("/leagues/");
  // A registered hub page, or a switch between two in flight -- the route's
  // loading screen has no page registered, and the pill the reader just
  // tapped must not vanish under their thumb.
  const hubShowing = chrome?.routeLeague != null || chrome?.isSwitching === true;
  if (!chrome || !hubShowing || !onHubRoute || isDesktop === true) return null;

  const league = chrome.selected ?? chrome.routeLeague;
  if (!league || !chrome.leagues.some((l) => l.id === league)) return null;

  return (
    <Pill
      league={league}
      leagues={chrome.leagues}
      isSwitching={chrome.isSwitching}
      setLeague={chrome.setLeague}
    />
  );
}

function Pill({
  league,
  leagues,
  isSwitching,
  setLeague,
}: {
  league: LeagueId;
  leagues: LeagueMeta[];
  isSwitching: boolean;
  setLeague: (id: LeagueId, opts?: SetLeagueOptions) => void;
}) {
  const [shown, setShown] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const activeLinkRef = useRef<HTMLAnchorElement>(null);

  const current = leagues.find((l) => l.id === league)!;

  // ── Scroll: hide going down, show going up, near the top, near the end ──
  useEffect(() => {
    let lastY = window.scrollY;
    let frame = 0;

    const read = () => {
      frame = 0;
      const y = window.scrollY;
      const doc = document.documentElement;
      if (y < NEAR_TOP || window.innerHeight + y >= doc.scrollHeight - NEAR_BOTTOM) {
        setShown(true);
        lastY = y;
        return;
      }
      const dy = y - lastY;
      // Below the threshold, don't move the baseline either -- a slow scroll
      // accumulates until it counts, instead of never counting at all.
      if (Math.abs(dy) < SCROLL_THRESHOLD) return;
      setShown(dy < 0);
      // Any deliberate scroll closes the picker: the reader has moved on.
      setExpanded(false);
      lastY = y;
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // ── Expanded: close on an outside tap or Escape; focus the active league ──
  useEffect(() => {
    if (!expanded) return;
    activeLinkRef.current?.focus();

    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setExpanded(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setExpanded(false);
      // Give focus back to the control that opened it. A frame later, once
      // the toggle has re-rendered in place of the list.
      requestAnimationFrame(() => toggleRef.current?.focus());
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded]);

  const visible = shown || expanded;

  return (
    <MotionConfig reducedMotion="user">
      {/* Full-width, click-through strip so the pill can centre itself. It
          sits 12px above the bottom nav and BELOW it in z-order (40 vs 50),
          so hiding is a slide down behind the nav. `hub-pill` is what the
          PWA-banner rule in globals.css hides. */}
      <div
        className="hub-pill pointer-events-none fixed inset-x-0 z-40 flex justify-center md:hidden"
        style={{ bottom: "calc(var(--spacing-bottom-nav) + 12px)" }}
      >
        <motion.div
          ref={rootRef}
          layout
          transition={SPRING}
          // Inert while hidden: off-screen behind the nav, it must not be
          // focusable or tappable through the nav's translucent backdrop.
          inert={!visible}
          aria-hidden={!visible || undefined}
          style={{ borderRadius: 22 }}
          className={cn(
            `league-${league}`,
            "pointer-events-auto relative flex h-11 items-center overflow-hidden p-0.5",
            "border border-(--league-hairline) bg-bg-primary/85 dark:bg-greys-900/85 backdrop-blur-md",
            "shadow-[0_8px_24px_rgba(0,0,0,0.22)]",
            "transition-[translate,opacity] duration-200 ease-out motion-reduce:transition-opacity",
            visible
              ? "translate-y-0 opacity-100"
              : "translate-y-[calc(100%+24px)] opacity-0 motion-reduce:translate-y-0",
          )}
        >
          {/* The league wash, over the frosted base, so the pill reads as
              this league's even over a busy section. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-(--league-wash-lg)"
          />

          <AnimatePresence mode="popLayout" initial={false}>
            {expanded ? (
              <motion.nav
                key="list"
                aria-label="League"
                className="relative flex items-center gap-0.5"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                {leagues.map((l) => {
                  const active = l.id === league;
                  return (
                    <Link
                      key={l.id}
                      ref={active ? activeLinkRef : undefined}
                      href={`/leagues/${l.id}`}
                      aria-current={active ? "page" : undefined}
                      scroll={false}
                      onNavigate={(e) => {
                        // Same hand-off as the desktop switcher: the Link
                        // keeps a real href for new tabs; the switch itself
                        // goes through setLeague's race guards.
                        // keepPosition: reachable from anywhere on the page,
                        // so land on the same section of the new league's.
                        e.preventDefault();
                        setLeague(l.id, { keepPosition: true });
                        setExpanded(false);
                      }}
                      className={cn(
                        `league-${l.id}`,
                        "relative flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-3",
                        "text-[13px] font-semibold transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30",
                        active
                          ? "bg-bg-primary/70 dark:bg-greys-900/70 text-text-primary shadow-[inset_0_0_0_1px_var(--league-hairline)]"
                          : "text-text-primary/55",
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- local SVG crest */}
                      <img
                        src={l.logo}
                        alt=""
                        width={CREST_W}
                        height={crestHeight(l)}
                        className="shrink-0 object-contain"
                        style={{
                          width: CREST_W,
                          height: crestHeight(l),
                          opacity: active ? 1 : 0.6,
                          filter: active ? "none" : "saturate(0.4)",
                        }}
                      />
                      {l.name}
                    </Link>
                  );
                })}
              </motion.nav>
            ) : (
              <motion.button
                key="toggle"
                ref={toggleRef}
                type="button"
                aria-expanded={false}
                aria-label={`League: ${current.name}. Change league`}
                onClick={() => setExpanded(true)}
                className="relative flex h-10 cursor-pointer items-center gap-1.5 rounded-full pl-3 pr-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- local SVG crest */}
                <img
                  src={current.logo}
                  alt=""
                  width={CREST_W}
                  height={crestHeight(current)}
                  className="shrink-0 object-contain"
                  style={{ width: CREST_W, height: crestHeight(current) }}
                />
                <svg
                  aria-hidden="true"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0 text-text-primary/50"
                >
                  <path d="m18 15-6-6-6 6" />
                </svg>
              </motion.button>
            )}
          </AnimatePresence>

          {isSwitching && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 bottom-0.5 h-0.5 overflow-hidden rounded-full"
            >
              <span className="hub-switch-progress block h-full w-1/3 rounded-full bg-league-primary" />
            </span>
          )}
        </motion.div>
      </div>
    </MotionConfig>
  );
}
