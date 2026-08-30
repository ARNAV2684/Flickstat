"use client";

import { usePathname } from "next/navigation";

/**
 * Route-aware ticker slot. The site has one ticker pinned above the header;
 * its content swaps by route so we never stack two bars:
 *   /  and /leagues/*  → the leagues "Expanding" marquee (LeaguesTicker)
 *   everywhere else      → the WC fixtures marquee (WcFixturesTicker)
 *
 * `/` is an exact match, not a prefix: every route on the site starts with
 * "/", so startsWith("/") would put the leagues ticker on the World Cup.
 *
 * Both variants are rendered server-side and passed in as props (the slots
 * pattern) — this client component only chooses which prebuilt element to
 * show, so it can switch instantly on client navigation without importing
 * server components directly. usePathname is stable across SSR/CSR here, so
 * there's no hydration mismatch.
 */
export function SiteTicker({
  wc,
  leagues,
}: {
  wc: React.ReactNode;
  leagues: React.ReactNode;
}) {
  const pathname = usePathname();
  const isLeagues = pathname === "/" || pathname.startsWith("/leagues");
  return <>{isLeagues ? leagues : wc}</>;
}
