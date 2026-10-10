"use client";

/**
 * A 2px line in the selected league's colours along the bottom edge of the
 * sticky header, on the league hubs only.
 *
 * It answers "which league am I looking at?" from anywhere on the page, at
 * every width. On desktop the docked header chip already does that; on a
 * phone the league pill hides while you scroll down to read, and the top bar
 * is the one thing still on screen -- PL purple or LaLiga red tells you
 * without a word (HUB_LEAGUE_SWITCHER_PLAN.md §2.6).
 *
 * Follows the OPTIMISTIC league, like the rest of the hub's theme, so it
 * changes on the click. One layer per league, each in its own `league-<slug>`
 * scope, crossfaded by opacity -- a gradient cannot transition, the same
 * reason the hero glow is built this way (components/home/hub-backdrop.tsx).
 *
 * It mounts only once a hub page has registered with the root, so it is not
 * in the server HTML; `animate-fade-in` brings it in rather than popping.
 */

import { usePathname } from "next/navigation";
import { useHubChrome } from "@/lib/home/hub-chrome";

export function HeaderLeagueAccent() {
  const chrome = useHubChrome();
  const pathname = usePathname();

  const onHubRoute = pathname === "/" || pathname.startsWith("/leagues/");
  const hubShowing = chrome?.routeLeague != null || chrome?.isSwitching === true;
  const league = chrome?.selected ?? chrome?.routeLeague;
  if (!chrome || !onHubRoute || !hubShowing || !league) return null;

  return (
    <div
      aria-hidden="true"
      // -bottom-px: over the header's own 1px border rather than under it.
      className="animate-fade-in pointer-events-none absolute inset-x-0 -bottom-px h-0.5"
    >
      {chrome.leagues.map((l) => (
        <div
          key={l.id}
          className={`league-${l.id} absolute inset-0 transition-opacity duration-500`}
          style={{
            background:
              "linear-gradient(90deg, transparent, var(--league-primary) 22%, var(--league-accent) 78%, transparent)",
            opacity: l.id === league ? 1 : 0,
          }}
        />
      ))}
    </div>
  );
}
