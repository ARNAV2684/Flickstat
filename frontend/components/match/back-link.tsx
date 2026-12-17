"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

/**
 * Smart back button: uses browser history when available,
 * falls back to home page for direct-link / shared-URL visitors.
 */
export function BackLink({
  className,
  variant = "text",
}: {
  className?: string;
  /** "icon": the round chevron button the match header carries. */
  variant?: "text" | "icon";
}) {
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
    // Intentional <a>: progressive-enhancement fallback to "/" for no-JS /
    // right-click-open; the onClick does history-aware back navigation.
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a
      href="/"
      onClick={handleClick}
      data-cursor="wrap"
      aria-label={variant === "icon" ? "Back" : undefined}
      className={
        className ??
        (variant === "icon"
          ? "flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-text-primary/[0.06] bg-greys-950/40 text-text-primary/65 transition-colors hover:bg-greys-950/60 hover:text-text-primary"
          : "inline-flex items-center gap-1 text-text-muted text-label-medium mb-4 hover:text-orange-500 transition-colors")
      }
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
      {variant === "text" && "Back"}
    </a>
  );
}
