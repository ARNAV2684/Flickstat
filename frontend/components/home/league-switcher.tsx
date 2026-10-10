"use client";

/**
 * The league switcher at the top of the hub -- the one control that changes
 * which league the whole page is about. It replaced six per-section filters
 * that all wrote the same state (HUB_LEAGUE_SWITCHER_PLAN.md).
 *
 * DESKTOP ONLY. Phones get a floating pill instead (Phase 4 of the plan);
 * until it lands they keep the old per-section filters, which render
 * md:hidden for exactly that reason.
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
 */

import Link from "next/link";
import { motion, MotionConfig } from "motion/react";
import { useHubScope } from "@/lib/home/hub-route";
import { cn } from "@/lib/utils";

/** Crest width on the card. Height scales from each crest's own 26px-wide
 *  height (lib/constants/leagues.ts), because the badges are not square. */
const CREST_W = 40;

export function LeagueSwitcher() {
  const { league, leagues, setLeague, isSwitching } = useHubScope();

  // Outside a hub page there is no registry to draw (see useHubScope).
  if (leagues.length === 0) return null;

  return (
    <MotionConfig reducedMotion="user">
      <nav aria-label="League" className="hidden md:flex justify-center pt-6">
        <div className="grid w-115 grid-cols-2 gap-1 rounded-[18px] border border-text-primary/6 bg-text-primary/2 p-1">
          {leagues.map((l) => {
            const active = l.id === league;
            const crestH = Math.round((l.logoHeight * CREST_W) / 26);
            return (
              <Link
                key={l.id}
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

                {/* eslint-disable-next-line @next/next/no-img-element -- local SVG crest */}
                <img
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
                  <span className="truncate text-[15px] font-bold">
                    {l.name}
                  </span>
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
        </div>
      </nav>
    </MotionConfig>
  );
}
