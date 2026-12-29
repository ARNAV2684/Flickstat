"use client";

import { usePathname } from "next/navigation";

/** True on the embeddable cards (`/embed/*`, docs/VIZ_API_MCP_PLAN.md). */
export function isEmbedPath(pathname: string | null): boolean {
  return pathname === "/embed" || !!pathname?.startsWith("/embed/");
}

/**
 * Site chrome that an embedded card must not carry: the header, footer,
 * bottom nav, sign-in and policy prompts, the PWA banner and the AdSense
 * script. An embed lives inside someone else's page, so it shows the card
 * and our footer link, nothing else, and certainly no ads.
 *
 * Why a pathname gate in the root layout rather than a second root layout:
 * a second root layout means moving every existing route into a route
 * group. The pathname is known at prerender, so this keeps every page as
 * static as it was.
 */
export function ChromeGate({ children }: { children: React.ReactNode }) {
  return isEmbedPath(usePathname()) ? null : <>{children}</>;
}
