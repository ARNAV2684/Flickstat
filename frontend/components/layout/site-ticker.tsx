"use client";

import { usePathname } from "next/navigation";

/**
 * Route-aware ticker slot. The site has one ticker pinned above the header;
 * its content swaps by route so we never stack two bars:
 *   /worldcup/*  → the WC fixtures marquee (WcFixturesTicker — the archive)
 *   everywhere else → the leagues "Expanding" marquee (LeaguesTicker)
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
  return <>{pathname.startsWith("/worldcup") ? wc : leagues}</>;
}
