/**
 * The site's primary navigation, in one place.
 *
 * The mobile bar and the desktop header each used to carry their own copy of
 * this list, and they drifted: Matches and Fantasy were added to the bottom
 * nav and never reached the header, which went on offering Survivors and
 * Leagues months after both were retired — Leagues because the leagues surface
 * IS the home page now, Survivors because the bracket is a finished tournament
 * rather than a standing destination.
 *
 * The two surfaces genuinely differ, so this does not force them to be
 * identical — it just puts them next to each other, where a difference is a
 * deliberate line you can read rather than something nobody noticed:
 *
 *   World Cup is desktop-only. The phone bar has four slots and the World Cup
 *   is not a daily destination for a club-football user; on desktop there is
 *   room, and the section still needs a way in.
 *
 *   Search sits second on mobile (thumb reach) and last on desktop (where it
 *   is the conventional trailing item).
 *
 * Icons stay in bottom-nav.tsx: only that surface draws them, and inlining
 * SVG here would make this file about rendering rather than about structure.
 */
export interface NavItem {
  label: string;
  href: string;
}

const HOME: NavItem = { label: "Home", href: "/" };
const SEARCH: NavItem = { label: "Search", href: "/search" };
const MATCHES: NavItem = { label: "Matches", href: "/matches" };
const FANTASY: NavItem = { label: "Fantasy", href: "/fantasy" };
const WORLD_CUP: NavItem = { label: "World Cup", href: "/worldcup" };

/** Bottom bar, mobile only. Four slots — adding a fifth crowds the thumb. */
export const MOBILE_NAV: NavItem[] = [HOME, SEARCH, MATCHES, FANTASY];

/** Header links, desktop only. */
export const DESKTOP_NAV: NavItem[] = [HOME, MATCHES, FANTASY, WORLD_CUP, SEARCH];

/**
 * Whether a nav item should read as the current page.
 *
 * "/" has to be an exact match or it prefixes every route on the site.
 */
export function isNavItemActive(href: string, pathname: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}
