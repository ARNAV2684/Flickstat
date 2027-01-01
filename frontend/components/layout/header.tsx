import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { DesktopNavLinks } from "./desktop-nav-links";
import { DesktopSearch } from "./desktop-search";
import { AccountNav, AccountNavFallback } from "./account-nav";
import { HeaderLeagueChip } from "./header-league-chip";
import { HeaderLeagueAccent } from "./header-league-accent";
import logoDark from "@/public/logo.png";
import logoLight from "@/public/logo-light.png";

export function Header() {
  // No longer self-sticky — the parent wrapper in app/layout.tsx (ticker +
  // header together) owns the sticky positioning, so this always sits right
  // below whatever the ticker actually rendered (including nothing).
  return (
    <header className="relative z-50 flex items-center justify-between h-[var(--spacing-header)] md:h-[var(--spacing-header-desktop)] px-4 md:px-8 bg-bg-primary/80 dark:bg-greys-900/80 backdrop-blur-md border-b border-bg-elevated">
      {/* Logo + (on a league hub, once its switcher has scrolled under the
          header) the docked league chip. The chip renders nothing anywhere
          else, so this cluster is just the logo on every other page. */}
      <div className="flex items-center gap-3">
        <Link href="/" data-cursor="wrap" className="flex items-center">
          {/* Theme-aware logo swap via pure CSS (no JS/hydration flash) — the
              upper pitch panel is cream in logo.png (fine on the dark header)
              but disappears on the light header, so logo-light.png recolors
              just that panel to ink; the coral eye stays identical.
              Imported, not referenced by path: next/image caches by URL, and
              an import puts the file's hash in it, so a changed logo shows up
              straight away. */}
          <Image src={logoDark} alt="FlickStat" width={38} height={38} priority className="dark:block hidden" />
          <Image src={logoLight} alt="FlickStat" width={38} height={38} priority className="dark:hidden block" />
        </Link>
        <HeaderLeagueChip />
      </div>

      {/* Right cluster: nav (desktop) / search (mobile) + account */}
      <div className="flex items-center gap-1.5 md:gap-3">
        {/* Desktop nav — hidden on mobile, shown md+, followed by the
            search pill (Ctrl+K / ⌘K). Contact moved to the footer. */}
        <nav className="hidden md:flex items-center gap-1">
          <DesktopNavLinks />
          <DesktopSearch />
        </nav>

        {/* Mobile search icon — hidden on md+ (desktop nav has search). */}
        <Link
          href="/search"
          data-cursor="wrap"
          className="flex md:hidden items-center justify-center w-9 h-9 rounded-full hover:bg-bg-elevated dark:hover:bg-greys-700 transition-colors"
          aria-label="Search players"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-text-secondary"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </Link>

        {/* Auth state — avatar when signed in, "Sign in" otherwise */}
        <Suspense fallback={<AccountNavFallback />}>
          <AccountNav />
        </Suspense>
      </div>

      {/* League hubs only: a 2px line in the selected league's colours
          along the bottom edge, so the league is named from anywhere on the
          page. Renders nothing on every other route. */}
      <HeaderLeagueAccent />
    </header>
  );
}
