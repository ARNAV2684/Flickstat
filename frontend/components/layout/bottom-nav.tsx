"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/* Home · Search · Matches · Fantasy.
 *
 * Leagues is gone because the leagues surface IS the home page now — two taps
 * to the same screen is a wasted slot on a four-item bar. Survivors is gone
 * with it: the bracket is a finished tournament, not a standing destination.
 * The World Cup keeps its own route and sits in the desktop nav.
 *
 * Fantasy is a placeholder page on purpose. It earns the slot because it is
 * the next thing being built, and an honest "in progress" screen is a better
 * answer to a tap than a tab that is not there yet. */
const navItems = [
  {
    label: "Home",
    href: "/",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    ),
  },
  {
    label: "Search",
    href: "/search",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
    ),
  },
  {
    label: "Matches",
    href: "/matches",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {/* Calendar: fixtures and results by date */}
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <line x1="3" y1="10" x2="21" y2="10" />
        <line x1="8" y1="3" x2="8" y2="7" />
        <line x1="16" y1="3" x2="16" y2="7" />
      </svg>
    ),
  },
  {
    label: "Fantasy",
    href: "/fantasy",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {/* Shirt: the squad you pick */}
        <path d="M8 3l4 2 4-2 5 3-2 4-2-1v12H7V9L5 10 3 6z" />
      </svg>
    ),
  },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 h-[var(--spacing-bottom-nav)] bg-bg-primary/90 backdrop-blur-md border-t border-bg-elevated md:hidden">
      <div className="flex items-center justify-around h-full max-w-lg mx-auto">
        {navItems.map((item) => {
          const isCurrentPage =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center gap-1 transition-colors ${
                isCurrentPage ? "text-accent" : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {item.icon}
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
