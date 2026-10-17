"use client";

/**
 * The league switcher's docked form: `[crest Premier League ▾]` beside the
 * logo, once the big switcher at the top of the hub has scrolled under the
 * header. Desktop only.
 *
 * It is the SAME control as components/home/league-switcher.tsx, not a second
 * one -- the two never render at once. The switcher unmounts as this mounts,
 * in one commit, and three shared `layoutId`s (surface, crest, name) morph one
 * into the other. Because the header is already sticky, the league is always
 * one click away without adding a floating element; it is the workspace
 * switcher pattern Linear and Vercel use.
 *
 * Mounted only when all of these hold:
 *   - a hub page is registered with the root (lib/home/hub-chrome.tsx), or a
 *     switch between two is in flight (the route's loading screen);
 *   - the pathname is a hub route -- guards the instant between a navigation
 *     away committing and that page's registration clearing;
 *   - the switcher is docked;
 *   - the viewport is at least `md`. A CSS-hidden chip would still be a
 *     `layoutId` target, a zero box the switcher would morph out of.
 *
 * The menu is radix DropdownMenu: focus moves into it on open and returns to
 * the chip on close, arrow keys move between leagues, Escape closes. Options
 * are radio items rather than links -- the big switcher carries the real
 * hrefs for crawlers and new tabs, and a link inside a radix item double-fires
 * on Enter (the item's select and the anchor's click).
 */

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { motion, MotionConfig } from "motion/react";
import {
  HUB_DOCK_INSTANT,
  HUB_DOCK_QUERY,
  HUB_DOCK_SPRING,
  useHubChrome,
  useHubDock,
  type HubDock,
  type LeagueMeta,
  type SetLeagueOptions,
} from "@/lib/home/hub-chrome";
import { isLeagueId, type LeagueId } from "@/lib/constants/leagues";
import { useMediaQuery } from "@/components/ui/use-media-query";
import { cn } from "@/lib/utils";

const CREST_W = 18;
const MENU_CREST_W = 22;

function crestHeight(l: LeagueMeta, width: number) {
  return Math.round((l.logoHeight * width) / 26);
}

export function HeaderLeagueChip() {
  const chrome = useHubChrome();
  const dock = useHubDock();
  const pathname = usePathname();
  const isDesktop = useMediaQuery(HUB_DOCK_QUERY);

  const onHubRoute = pathname === "/" || pathname.startsWith("/leagues/");
  // A registered hub page, or a switch between two of them in flight -- which
  // covers the route's loading screen, where no page is registered yet but
  // the chip the reader just used must not blink out under their cursor.
  const hubShowing = chrome?.routeLeague != null || chrome?.isSwitching === true;
  if (!chrome || !hubShowing || !dock?.docked || !onHubRoute || isDesktop !== true) {
    return null;
  }

  const league = chrome.selected ?? chrome.routeLeague;
  if (!league) return null;
  const meta = chrome.leagues.find((l) => l.id === league);
  if (!meta) return null;

  return (
    <DockedChip
      meta={meta}
      leagues={chrome.leagues}
      league={league}
      isSwitching={chrome.isSwitching}
      setLeague={chrome.setLeague}
      dock={dock}
    />
  );
}

function DockedChip({
  meta,
  leagues,
  league,
  isSwitching,
  setLeague,
  dock,
}: {
  meta: LeagueMeta;
  leagues: LeagueMeta[];
  league: LeagueId;
  isSwitching: boolean;
  setLeague: (id: LeagueId, opts?: SetLeagueOptions) => void;
  dock: HubDock;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const transition = dock.animate ? HUB_DOCK_SPRING : HUB_DOCK_INSTANT;

  // Docking with focus on the switcher: it is on this chip now. Mount-only on
  // purpose -- the handoff describes the moment this chip appeared.
  useLayoutEffect(() => {
    if (dock.focusHandoff) triggerRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex items-center gap-3" data-hub-league-chip="">
        <span aria-hidden="true" className="h-5 w-px bg-text-primary/10" />
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger asChild>
            <motion.button
              ref={triggerRef}
              type="button"
              layoutId="hub-league-surface"
              transition={transition}
              style={{ borderRadius: 16 }}
              aria-label={`League: ${meta.name}. Change league`}
              className={cn(
                `league-${meta.id}`,
                "relative flex h-8 cursor-pointer items-center gap-2 overflow-hidden border border-(--league-hairline) bg-(--league-wash) pl-2 pr-2.5",
                "text-text-primary transition-colors hover:bg-(--league-wash-lg)",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30",
              )}
            >
              <motion.img
                layoutId="hub-league-crest"
                transition={transition}
                src={meta.logo}
                alt=""
                width={CREST_W}
                height={crestHeight(meta, CREST_W)}
                className="shrink-0 object-contain"
                style={{ width: CREST_W, height: crestHeight(meta, CREST_W) }}
              />
              <motion.span
                layoutId="hub-league-name"
                layout="position"
                transition={transition}
                className="whitespace-nowrap text-[13px] font-semibold"
              >
                {meta.name}
              </motion.span>
              <svg
                aria-hidden="true"
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0 text-text-primary/45"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>

              {isSwitching && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0.5 h-0.5 overflow-hidden rounded-full"
                >
                  <span className="hub-switch-progress block h-full w-1/3 rounded-full bg-league-primary" />
                </span>
              )}
            </motion.button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            {/* z-[60]: above the sticky header (z-50) it hangs from. */}
            <DropdownMenu.Content
              align="start"
              sideOffset={8}
              className="z-60 min-w-60 rounded-xl border border-text-primary/8 bg-bg-card dark:bg-greys-800 p-1 shadow-[0_12px_32px_rgba(0,0,0,0.28)]"
            >
              <DropdownMenu.Label className="px-2.5 pb-1 pt-1.5 font-mono text-[11px] uppercase tracking-[1.5px] text-text-primary/35">
                League
              </DropdownMenu.Label>
              <DropdownMenu.RadioGroup
                value={league}
                onValueChange={(v) => {
                  // keepPosition: the chip is only on screen once the reader
                  // has scrolled past the top, so land them on the same
                  // section of the new league's page.
                  if (isLeagueId(v)) setLeague(v, { keepPosition: true });
                }}
              >
                {leagues.map((l) => (
                  <DropdownMenu.RadioItem
                    key={l.id}
                    value={l.id}
                    className={cn(
                      `league-${l.id}`,
                      "flex cursor-pointer select-none items-center gap-3 rounded-lg px-2.5 py-2 outline-none",
                      "data-highlighted:bg-(--league-wash-lg) data-[state=checked]:bg-(--league-wash)",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- local SVG crest */}
                    <img
                      src={l.logo}
                      alt=""
                      width={MENU_CREST_W}
                      height={crestHeight(l, MENU_CREST_W)}
                      className="shrink-0 object-contain"
                      style={{
                        width: MENU_CREST_W,
                        height: crestHeight(l, MENU_CREST_W),
                      }}
                    />
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      <span className="text-[13px] font-semibold text-text-primary">
                        {l.name}
                      </span>
                      {l.season && (
                        <span className="font-mono text-[12px] text-text-primary/35">
                          {l.season}
                        </span>
                      )}
                    </span>
                    <DropdownMenu.ItemIndicator>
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
                        className="text-league-primary"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </DropdownMenu.ItemIndicator>
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </MotionConfig>
  );
}
