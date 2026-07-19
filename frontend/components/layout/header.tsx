import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { DesktopNavLinks } from "./desktop-nav-links";
import { AccountNav, AccountNavFallback } from "./account-nav";
import { ThemeToggle } from "./theme-toggle";
import { ContactButton } from "./contact-modal";

const TOGGLE_CLASSNAME =
  "flex items-center justify-center w-9 h-9 rounded-full hover:bg-bg-elevated transition-colors text-text-secondary [&_svg]:h-[18px] [&_svg]:w-[18px]";

export function Header() {
  // No longer self-sticky — the parent wrapper in app/layout.tsx (ticker +
  // header together) owns the sticky positioning, so this always sits right
  // below whatever the ticker actually rendered (including nothing).
  return (
    <header className="relative z-50 flex items-center justify-between h-[var(--spacing-header)] md:h-[var(--spacing-header-desktop)] px-4 md:px-8 bg-bg-primary/80 backdrop-blur-md border-b border-bg-elevated">
      {/* Logo */}
      <Link href="/" data-cursor="wrap" className="flex items-center">
        {/* Theme-aware logo swap via pure CSS (no JS/hydration flash) — the
            "S" is a light cream fill in the original artwork (fine on the
            dark header) but disappears on the light header, so logo-light.png
            recolors just that glyph to ink; the accent "F" stays identical. */}
        <Image src="/logo.png" alt="FlickStat" width={38} height={38} priority className="dark:block hidden" />
        <Image src="/logo-light.png" alt="FlickStat" width={38} height={38} priority className="dark:hidden block" />
      </Link>

      {/* Right cluster: nav (desktop) / search (mobile) + account */}
      <div className="flex items-center gap-1.5 md:gap-3">
        {/* Desktop nav — hidden on mobile, shown md+ (Search is its last
            link). Contact sits right beside it, then the theme toggle. */}
        <nav className="hidden md:flex items-center gap-1">
          <DesktopNavLinks />
        </nav>
        <div className="hidden md:block">
          <ContactButton variant="text" />
        </div>
        <div className="hidden md:block">
          <ThemeToggle className={TOGGLE_CLASSNAME} />
        </div>

        {/* Mobile search icon — hidden on md+ (desktop nav has search).
            Contact + toggle sit right beside it. */}
        <Link
          href="/search"
          data-cursor="wrap"
          className="flex md:hidden items-center justify-center w-9 h-9 rounded-full hover:bg-bg-elevated transition-colors"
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
        <div className="md:hidden">
          <ContactButton variant="icon" className={TOGGLE_CLASSNAME} />
        </div>
        <div className="md:hidden">
          <ThemeToggle className={TOGGLE_CLASSNAME} />
        </div>

        {/* Auth state — avatar when signed in, "Sign in" otherwise */}
        <Suspense fallback={<AccountNavFallback />}>
          <AccountNav />
        </Suspense>
      </div>
    </header>
  );
}
