"use client";

import { useRouter } from "next/navigation";

/**
 * The Back link at the top of a compare page.
 *
 * IT USED TO BE A HARDCODED `/player/[slugA]`, on the reasoning that a
 * comparison always starts on player A's page. That stopped being true: the FPL
 * replacement table links straight into `/compare/[out]/[candidate]` from
 * `/fantasy/team`, so Back sent a manager who was mid-transfer onto a player
 * profile they had never opened, and lost the squad and gameweek they were
 * working on. Anyone arriving from search got the same.
 *
 * `router.back()` IS THE WHOLE FIX. It is the browser's own history, so it
 * returns the reader to the exact route they came from — with their scroll
 * position and query string intact — and it pops the entry rather than pushing
 * a new one, so pressing Back twice does not bounce between two pages.
 *
 * THE `history.length` GUARD IS FOR A TAB WITH NOWHERE TO GO BACK TO — a shared
 * link opened in a new tab, or a bookmark. `back()` there does nothing at all,
 * which reads as a dead button. Player A's page is the fallback, which is
 * simply where this link has always gone.
 *
 * IT SAYS "BACK", NOT "BACK TO <PLAYER A>". The destination is now whatever the
 * reader came from, and the old label would be wrong for every one of them that
 * did not arrive from player A's page.
 */
export function CompareBackLink({
  fallbackHref,
}: {
  /** Where to go when this tab has no history to pop. Player A's page. */
  fallbackHref: string;
}) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(fallbackHref);
      }}
      className="inline-flex items-center gap-1 cursor-pointer text-text-muted text-label-medium mb-4 hover:text-orange-500 transition-colors"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        className="shrink-0"
      >
        <path
          d="M10 12L6 8L10 4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Back
    </button>
  );
}
