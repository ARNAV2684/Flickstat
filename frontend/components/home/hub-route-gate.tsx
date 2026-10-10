"use client";

/**
 * What a hub page shows during the moment between clicking another league and
 * that league's route committing.
 *
 * The theme changes on the click (hub-backdrop.tsx), but this page instance
 * still holds the league you are leaving -- its table, its hero facts. Left
 * alone that reads as "Arsenal lead the Premier League" under a LaLiga-red
 * glow, which looks like the switch went wrong. Once the route commits, Next
 * hides this instance and shows the new league's, so all of this lasts only
 * as long as the navigation does.
 */

import { useHubScope } from "@/lib/home/hub-route";
import { cn } from "@/lib/utils";

/**
 * Hides content that STATES something about the route's league -- the hero
 * facts line -- while a switch away is pending. Faded out rather than dimmed:
 * a dimmed sentence is still a wrong sentence.
 */
export function HubRouteGate({ children }: { children: React.ReactNode }) {
  const { isPending } = useHubScope();
  return (
    <div
      aria-hidden={isPending || undefined}
      className="transition-opacity duration-200"
      style={{ opacity: isPending ? 0 : 1 }}
    >
      {children}
    </div>
  );
}

/**
 * Dims the data sections while a switch away is pending -- still visible, so
 * the page doesn't flash empty, but plainly not the answer to what was just
 * picked. Also takes them out of interaction, so a click on the old league's
 * table can't navigate somewhere mid-switch.
 */
export function HubPendingVeil({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const { isPending } = useHubScope();
  return (
    <div
      aria-busy={isPending || undefined}
      className={cn(
        "transition-opacity duration-200",
        isPending && "pointer-events-none opacity-40",
        className,
      )}
    >
      {children}
    </div>
  );
}
