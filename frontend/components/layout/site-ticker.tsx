"use client";

import { usePathname } from "next/navigation";

/**
 * Route-aware ticker slot. The site has one ticker pinned above the header:
 *   /  and /leagues/*  → no ticker (the leagues marquee, LeaguesTicker in
 *                        components/leagues/leagues-ticker.tsx, is parked —
 *                        kept in the codebase but not mounted anywhere)
 *   everywhere else      → the WC fixtures marquee (WcFixturesTicker)
 *
 * `/` is an exact match, not a prefix: every route on the site starts with
 * "/", so startsWith("/") would hide the ticker on the World Cup.
 *
 * The ticker is rendered server-side and passed in as a prop (the slots
 * pattern) — this client component only decides whether to show it, so it
 * can switch instantly on client navigation without importing server
 * components directly. usePathname is stable across SSR/CSR here, so
 * there's no hydration mismatch.
 */
export function SiteTicker({ wc }: { wc: React.ReactNode }) {
  const pathname = usePathname();
  const isLeagues = pathname === "/" || pathname.startsWith("/leagues");
  return <>{isLeagues ? null : wc}</>;
}
