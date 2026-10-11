"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MOBILE_NAV, isNavItemActive } from "@/lib/constants/nav";

/* Icons live here because this is the only surface that draws them. The item
 * list itself is shared with the desktop header — see lib/constants/nav.ts,
 * which explains where the two surfaces deliberately differ. */
const ICONS: Record<string, React.ReactNode> = {
  "/": (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  ),
  "/search": (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  ),
  "/matches": (
    /* Calendar: fixtures and results by date */
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="8" y1="3" x2="8" y2="7" />
      <line x1="16" y1="3" x2="16" y2="7" />
    </svg>
  ),
  "/fantasy": (
    /* Shirt: the squad you pick */
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 3l4 2 4-2 5 3-2 4-2-1v12H7V9L5 10 3 6z" />
    </svg>
  ),
};

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 h-[var(--spacing-bottom-nav)] bg-bg-primary/90 dark:bg-greys-900/90 backdrop-blur-md border-t border-bg-elevated md:hidden">
      <div className="flex items-center justify-around h-full max-w-lg mx-auto">
        {MOBILE_NAV.map((item) => {
          const isCurrentPage = isNavItemActive(item.href, pathname);

          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center gap-1 transition-colors ${
                isCurrentPage ? "text-orange-500" : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {ICONS[item.href]}
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
