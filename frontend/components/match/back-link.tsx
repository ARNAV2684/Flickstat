"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

/**
 * Smart back button: uses browser history when available,
 * falls back to home page for direct-link / shared-URL visitors.
 */
export function BackLink() {
  const router = useRouter();

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      // If the user arrived via an internal link, go back in history.
      // Otherwise fall back to home.
      if (window.history.length > 1) {
        router.back();
      } else {
        router.push("/");
      }
    },
    [router],
  );

  return (
    <a
      href="/"
      onClick={handleClick}
      className="inline-flex items-center gap-1 text-text-muted text-sm mb-4 hover:text-accent transition-colors"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0">
        <path
          d="M10 12L6 8L10 4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Back
    </a>
  );
}
