"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { SearchModal } from "@/components/search/search-modal";
import {
  prefetchRecent,
  settledRecent,
  type RecentCache,
} from "@/components/search/recent-searches";
import type { SearchRowItem } from "@/components/search/search-result-row";

const noopSubscribe = () => () => {};
const isApplePlatform = () =>
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/**
 * Desktop header search: a pill that reads as a search field, with a keycap
 * hint for the Ctrl+K / ⌘K shortcut. Both open the search modal in place
 * rather than navigating to /search, which stays the mobile route.
 *
 * `suggestions` is the modal's curated empty state, resolved on the server
 * (see components/layout/desktop-search.tsx).
 *
 * The visitor's recents are loaded here, once, when the pill mounts, rather
 * than when the modal opens; the modal remounts on every open, and loading
 * there meant a server round trip before Recent could appear. The modal
 * reports picks and clears back, so later opens reuse this copy too.
 */
export function DesktopSearchPill({
  suggestions,
}: {
  suggestions: SearchRowItem[];
}) {
  const [open, setOpen] = useState(false);
  // Start the recents load as soon as the pill mounts. The initializer also
  // runs during the server render, where there is no session to read and no
  // localStorage, so it only starts the load in the browser (at hydration).
  const [recentCache, setRecentCache] = useState<RecentCache | null>(() =>
    typeof window === "undefined" ? null : prefetchRecent(),
  );
  const pathname = usePathname();
  const isActive = pathname.startsWith("/search");
  // Server snapshot says "Ctrl"; the client one swaps to ⌘ on Apple
  // platforms without a hydration mismatch.
  const isMac = useSyncExternalStore(
    noopSubscribe,
    isApplePlatform,
    () => false,
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "k" || !(e.ctrlKey || e.metaKey)) return;
      // Ctrl+K is the browser's "search the web" shortcut — take it over.
      // Pressing it again while open closes the modal.
      e.preventDefault();
      setOpen((o) => !o);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        data-cursor="wrap"
        aria-label="Search players and teams"
        aria-keyshortcuts="Control+K Meta+K"
        className={`group ml-2 flex items-center gap-2 h-9 w-56 lg:w-64 pl-3 pr-1.5 rounded-full border transition-colors ${
          isActive
            ? "border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/[0.06]"
            : "border-text-primary/[0.12] bg-text-primary/[0.03] hover:border-text-primary/[0.22] hover:bg-text-primary/[0.05]"
        }`}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0 text-text-secondary group-hover:text-text-primary transition-colors"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <span className="flex-1 truncate text-left text-[13px] leading-5 font-medium text-text-secondary group-hover:text-text-primary transition-colors">
          Search FlickStat
        </span>
        <kbd
          className="shrink-0 rounded-lg border border-text-primary/[0.12] bg-text-primary/[0.06] px-2 py-1 font-mono text-[11px] font-medium leading-3 text-text-secondary"
          aria-hidden="true"
        >
          {isMac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>
      {open && recentCache && (
        <SearchModal
          onClose={() => setOpen(false)}
          suggestions={suggestions}
          recentCache={recentCache}
          onRecentChange={(state) => setRecentCache(settledRecent(state))}
        />
      )}
    </>
  );
}
