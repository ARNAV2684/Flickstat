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

import { createContext, useCallback, useContext, useRef } from "react";
import { useHubScope } from "@/lib/home/hub-route";
import { cn } from "@/lib/utils";

const BandLiftContext = createContext<((lifted: boolean) => void) | null>(null);

/**
 * The switcher + hero band. `isolate`, so the glow's and crest's -z-10 stay
 * behind the wordmark instead of escaping to whichever ancestor forms a
 * stacking context.
 *
 * That same isolation traps the switcher beneath the sticky header (z-50):
 * no z-index on the switcher can climb out of the band. Which matters for
 * exactly one moment -- undocking, when the switcher grows back out of the
 * header chip and its first frames overlap the header. Painted under the
 * header, the chip would simply vanish and a box would emerge from below the
 * header's edge. So the band lifts itself to z-51 for the length of that
 * animation (the switcher calls `useBandLift()` from its layout-animation
 * callbacks) and drops back afterwards. `<main>` forms no stacking context,
 * so 51 really is above the header's 50.
 *
 * WRITTEN TO THE DOM, NOT HELD IN STATE. This was a `useState` setter handed
 * down through context, and Motion calls those callbacks asynchronously --
 * including for a page instance Next has rendered but not yet mounted (shared
 * `layoutId`s pair across the preserved league pages). Setting state there is
 * React's "update on a component that hasn't mounted yet" warning. A z-index
 * on one element needs no re-render anyway; through a ref, a callback that
 * arrives early or late finds no element and does nothing.
 */
export function HubBand({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const bandRef = useRef<HTMLDivElement>(null);
  const lift = useCallback((lifted: boolean) => {
    const el = bandRef.current;
    if (el) el.style.zIndex = lifted ? "51" : "";
  }, []);
  return (
    <BandLiftContext.Provider value={lift}>
      <div ref={bandRef} className={cn("relative isolate", className)}>
        {children}
      </div>
    </BandLiftContext.Provider>
  );
}

/** Lift the enclosing HubBand above the sticky header, or null outside one. */
export function useBandLift() {
  return useContext(BandLiftContext);
}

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
