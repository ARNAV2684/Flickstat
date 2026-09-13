import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OverlayHarness } from "./harness";

/**
 * Phase 1's proof that `OverlayPanel` works, before anything on
 * `/fantasy/team` depends on it.
 *
 * WHY A ROUTE AND NOT A TEST. Every one of the six behaviours this primitive
 * owns is a browser behaviour: iOS rubber-banding behind a fixed sheet, focus
 * returning to a trigger, the page not having moved after an unlock. jsdom
 * reports success on most of them whether or not they work. This page exists
 * to be opened on a real phone.
 *
 * IT IS DEV-ONLY, ENFORCED RATHER THAN DOCUMENTED. `NODE_ENV` is a build-time
 * constant, so the production build renders a 404 and the harness is dead code
 * the bundler can drop. A comment saying "delete before merge" is a comment
 * everybody forgets; this is the same intent with a mechanism behind it.
 *
 * Delete this directory once the sheet and the drawer are both shipped and
 * have been through Phase 7 — at that point the real page is the better
 * harness.
 */
export const metadata: Metadata = {
  title: "Overlay harness (dev)",
  robots: { index: false, follow: false },
};

export default function OverlayHarnessPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <OverlayHarness />;
}
