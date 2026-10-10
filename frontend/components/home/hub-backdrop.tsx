"use client";

/**
 * The league hub's themed ambient: the scope class that colours the page, the
 * glow under the navbar, and the crest watermark behind the wordmark.
 *
 * All three follow the OPTIMISTIC league (useHubScope().league), so they
 * change on the click frame instead of when the next route commits -- the
 * switch reads as instant even while that league's data is still on its way.
 * The data itself is veiled meanwhile (hub-route-gate.tsx), so a La Liga glow
 * never sits over Premier League numbers looking like it belongs to them.
 *
 * CROSSFADE BY STACKING, NOT BY ANIMATING THE GRADIENT. A radial-gradient
 * cannot transition, and registering `--league-primary` with @property so it
 * could would retime every .league-* scope on the site. Instead there is one
 * glow layer (and one crest) per league, each in its own scope, and only
 * their opacity changes. With two leagues that is two divs and two <img>s,
 * and it renders correctly in the server HTML, before any JS runs.
 */

import { useHubScope } from "@/lib/home/hub-route";
import { cn } from "@/lib/utils";

/**
 * The element that carries `.league-<slug>` for the hub page, so every
 * LeagueTick, LeagueRule and --league-* token beneath it resolves to the
 * selected league. Used to be a server-rendered class on the page's own
 * wrapper, which followed the route and so changed only after the navigation.
 */
export function HubThemeScope({
  themed,
  className,
  children,
}: {
  /** False for a competition the switcher doesn't offer (no crest artwork),
   *  which renders unscoped, in the FlickStat accent -- as it always has. */
  themed: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const { league } = useHubScope();
  return (
    <div className={cn(className, themed && `league-${league}`)}>{children}</div>
  );
}

/**
 * The radial glow at the top of the hub. Spans the switcher and the hero, so
 * it reads as light falling from under the navbar rather than a halo around
 * the wordmark.
 */
export function HubGlow({ className }: { className?: string }) {
  const { league, leagues } = useHubScope();
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-x-0 top-0 -z-10", className)}
    >
      {leagues.map((l) => (
        <div
          key={l.id}
          className={`league-${l.id} absolute inset-0 transition-opacity duration-500`}
          style={{
            background: "var(--league-glow)",
            opacity: l.id === league ? 1 : 0,
          }}
        />
      ))}
    </div>
  );
}

/** Faint crest watermark behind the wordmark, one per league, crossfaded. */
export function HubCrest() {
  const { league, leagues } = useHubScope();
  return (
    <>
      {leagues.map((l) => (
        // eslint-disable-next-line @next/next/no-img-element -- decorative local SVG
        <img
          key={l.id}
          src={l.logo}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-2 w-35 max-w-none h-40 -translate-x-1/2 -z-10 transition-opacity duration-500"
          style={{
            opacity: l.id === league ? 0.045 : 0,
            maskImage: "linear-gradient(180deg, #000 45%, transparent 92%)",
            WebkitMaskImage: "linear-gradient(180deg, #000 45%, transparent 92%)",
          }}
        />
      ))}
    </>
  );
}
