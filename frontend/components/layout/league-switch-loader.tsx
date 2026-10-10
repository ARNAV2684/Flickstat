"use client";

/**
 * Full-screen loader for a league switch on the hubs (`/` and
 * `/leagues/<slug>`): the Lottie animation in public/league-switch-loader.json
 * (kick-off -> pass -> shot -> goal, 3.2s, looping), centred on a graphite
 * (#434343) wash with a slight blur of the page behind it.
 *
 * WHAT IT COVERS.
 *   - Desktop (md+): everything below the sticky header. The header stays
 *     usable -- it holds the docked league chip, and the reader may want to
 *     change their mind mid-switch. z-45, under the header's z-50.
 *   - Phones: the whole screen, header and bottom nav included (z-55) --
 *     except the league pill, which globals.css lifts above it while
 *     `data-hub-loader="on"` is set on <html>.
 *
 * WHEN IT SHOWS. While the root reports a switch in flight (`isSwitching` in
 * lib/home/hub-chrome.tsx), on a hub route only -- so a back/forward between
 * leagues, which never goes through `setLeague`, shows no loader. It stays up
 * for at least MIN_VISIBLE_MS: the other league's route is prefetched, and a
 * switch that lands in 80ms would otherwise flash a grey frame that reads as
 * a glitch rather than a loader.
 *
 * SCROLL IS LOCKED while it is up, with `overflow: hidden` on <html>. That
 * blocks the reader's scrolling but NOT programmatic scrolling, which matters:
 * a keep-position switch restores the reader's section with window.scrollTo
 * while this is still showing. `scrollbar-gutter: stable` keeps the page from
 * shifting sideways when the scrollbar disappears.
 *
 * THE ANIMATION IS PRELOADED, NOT MOUNTED ON DEMAND. @lottiefiles/dotlottie-
 * react renders through a ~1.2MB WASM module that dotlottie-web fetches from
 * a CDN (jsDelivr, unpkg as fallback -- pinned to the installed version, so it
 * always matches the JS). Mounted only when a switch starts, the first switch
 * would show an empty grey overlay while that downloads. So the player mounts,
 * paused and invisible, once the hub page is idle, and the loader only plays
 * and reveals it. A switch that beats the idle callback mounts it at once and
 * shows the animation as soon as the WASM lands.
 *
 * Rendered from app/layout.tsx, beside the pill, for the same reason the pill
 * is: a league switch is a navigation, and anything inside the page would be
 * hidden mid-switch along with the page that triggered it.
 */

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { DotLottieReact, type DotLottie } from "@lottiefiles/dotlottie-react";
import { useHubChrome } from "@/lib/home/hub-chrome";
import { cn } from "@/lib/utils";

/** Long enough for a scene of the animation to read as a loader, short
 *  enough not to hold up a fast switch for long. */
const MIN_VISIBLE_MS = 600;
/** Matches the overlay's `duration-200` fade-out; the player stops after it. */
const FADE_MS = 200;
const ANIMATION_SRC = "/league-switch-loader.json";

export function LeagueSwitchLoader() {
  const chrome = useHubChrome();
  const pathname = usePathname();
  const onHubRoute = pathname === "/" || pathname.startsWith("/leagues/");
  const hubShowing = chrome?.routeLeague != null || chrome?.isSwitching === true;
  const active = onHubRoute && chrome?.isSwitching === true;

  // ── Minimum visible time ──
  // `lingering` keeps the loader up after the switch lands, until it has
  // been on screen for MIN_VISIBLE_MS. Set during render when `active` drops
  // (React's adjust-state-on-prop-change pattern), so there is never a frame
  // between the switch ending and the hold starting; cleared when a new
  // switch starts, so a stale hold timer can't cut the next one short.
  const startedAt = useRef(0);
  const [lingering, setLingering] = useState(false);
  const [prevActive, setPrevActive] = useState(active);
  if (prevActive !== active) {
    setPrevActive(active);
    setLingering(!active);
  }

  useEffect(() => {
    if (active) startedAt.current = performance.now();
  }, [active]);

  useEffect(() => {
    if (!lingering) return;
    const elapsed = performance.now() - startedAt.current;
    const t = setTimeout(
      () => setLingering(false),
      Math.max(0, MIN_VISIBLE_MS - elapsed),
    );
    return () => clearTimeout(t);
  }, [lingering]);

  const visible = onHubRoute && (active || lingering);

  // ── Preload the player once the hub is idle ──
  const [preload, setPreload] = useState(false);
  useEffect(() => {
    if (preload || !onHubRoute || !hubShowing) return;
    const ric = window.requestIdleCallback;
    if (ric) {
      const id = ric(() => setPreload(true), { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    // Safari has no requestIdleCallback.
    const t = setTimeout(() => setPreload(true), 1500);
    return () => clearTimeout(t);
  }, [preload, onHubRoute, hubShowing]);
  // A switch before the idle callback fired: mount now, not later.
  const mountPlayer = preload || visible;

  // ── Play while visible, stop once faded out ──
  // The instance arrives through the player's ref callback, which can land
  // after `visible` has already gone true (a cold first switch), so this
  // effect runs on both. And the instance existing doesn't mean the WASM and
  // the JSON have arrived: `play()` before then is dropped, so wait for
  // `load` when it isn't ready yet.
  const [player, setPlayer] = useState<DotLottie | null>(null);
  useEffect(() => {
    if (!player) return;
    if (visible) {
      const start = () => {
        player.setFrame(0);
        player.play();
      };
      if (player.isLoaded) {
        start();
        return;
      }
      player.addEventListener("load", start);
      return () => player.removeEventListener("load", start);
    }
    // Keep animating through the fade-out, then rewind for next time.
    const t = setTimeout(() => player.stop(), FADE_MS);
    return () => clearTimeout(t);
  }, [visible, player]);

  // ── Desktop: start below the sticky header, whatever its height ──
  // The ticker above the header is 40px or nothing depending on the route,
  // so the header's bottom edge is measured, not assumed.
  const [chromeHeight, setChromeHeight] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const chromeEl = document.querySelector<HTMLElement>("[data-sticky-chrome]");
    if (!chromeEl) return;
    const ro = new ResizeObserver(() => setChromeHeight(chromeEl.offsetHeight));
    ro.observe(chromeEl);
    return () => ro.disconnect();
  }, [visible]);

  // ── Scroll lock + the pill's z-index signal ──
  useEffect(() => {
    if (!visible) return;
    const html = document.documentElement;
    const prev = {
      overflow: html.style.overflow,
      scrollbarGutter: html.style.scrollbarGutter,
      overscrollBehavior: html.style.overscrollBehavior,
    };
    html.style.overflow = "hidden";
    html.style.scrollbarGutter = "stable";
    html.style.overscrollBehavior = "none";
    html.dataset.hubLoader = "on";
    return () => {
      html.style.overflow = prev.overflow;
      html.style.scrollbarGutter = prev.scrollbarGutter;
      html.style.overscrollBehavior = prev.overscrollBehavior;
      delete html.dataset.hubLoader;
    };
  }, [visible]);

  // Off the hubs there is nothing to switch, so nothing to preload either.
  if (!onHubRoute || !mountPlayer) return null;

  const leagueName =
    chrome?.leagues.find((l) => l.id === chrome.selected)?.name ?? "league";

  return (
    <div
      role={visible ? "status" : undefined}
      aria-live={visible ? "polite" : undefined}
      aria-hidden={!visible || undefined}
      style={{ "--hub-loader-top": `${chromeHeight}px` } as React.CSSProperties}
      className={cn(
        "fixed inset-0 z-55 flex items-center justify-center md:top-(--hub-loader-top) md:z-45",
        "bg-graphite/80 backdrop-blur-[3px]",
        // `visibility` flips at the END of the fade-out (it transitions
        // discretely), so the overlay fades and only then stops catching
        // pointers -- and never catches them while hidden.
        "transition-[opacity,visibility] duration-200 ease-out",
        visible
          ? "visible opacity-100 touch-none"
          : "invisible pointer-events-none opacity-0",
      )}
    >
      {/* `autoplay` is off; the effect above plays it on reveal. The JSON is
          200x200, so a square box keeps it undistorted. */}
      <DotLottieReact
        src={ANIMATION_SRC}
        loop
        autoplay={false}
        dotLottieRefCallback={setPlayer}
        className="h-36 w-36 md:h-44 md:w-44"
      />
      {visible && <span className="sr-only">Loading {leagueName}</span>}
    </div>
  );
}
