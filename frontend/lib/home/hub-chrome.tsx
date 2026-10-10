"use client";

/**
 * League state for the league hubs (`/` and `/leagues/<slug>`), held at the
 * ROOT of the app rather than inside the page.
 *
 * WHY THE ROOT.
 *
 * `cacheComponents` is on, so Next 16 does not unmount a page when you
 * navigate away from it -- it hides it inside React `<Activity>` and keeps up
 * to three routes alive (node_modules/next/dist/docs/01-app/02-guides/
 * preserving-ui-state.md). A league switch IS a navigation, so the Premier
 * League hub and the La Liga hub are two separate, preserved page instances.
 *
 * The provider used to live inside the page, which gave each league route its
 * own copy of the optimistic selection. Click La Liga on the PL page and the
 * PL instance was hidden still believing "La Liga"; switch back and that
 * instance was revealed with its stale value, and nothing resynced it because
 * its route prop had not changed. State that has to stay continuous across a
 * league switch has to live somewhere a league switch cannot hide -- and the
 * root layout is the one place every navigation leaves standing.
 *
 * It is also where the rest of the switcher's chrome will read from: the
 * docked header chip and the mobile pill sit outside the page entirely
 * (HUB_LEAGUE_SWITCHER_PLAN.md).
 *
 * THE ROUTE IS STILL THE SOURCE OF TRUTH -- IT JUST HAS TO SAY SO.
 *
 * The root cannot read the league from the URL: `/` renders the signed-in
 * user's favourite competition, resolved on the server. So every hub page
 * REGISTERS its league here (lib/home/hub-route.tsx), from a layout effect.
 * Activity runs layout-effect cleanups when it hides a page and re-runs them
 * when it reveals one, so the registration always names the page that is
 * actually visible. A registration change is a committed route change, and
 * the optimistic selection defers to it -- see `requested` and the sync block
 * below for the two specific ways they used to drift apart.
 *
 * Registration is keyed by an id per page instance, not by league: `/` and
 * `/leagues/premier-league` are different instances showing the same league,
 * and a hide cleanup from one must not clear the other's registration.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import type { LeagueCrest, LeagueId } from "@/lib/constants/leagues";

/** A league as the switcher needs it: database registry + local crest. */
export interface LeagueMeta extends LeagueCrest {
  id: LeagueId;
  /** Display name shown on the filter pill. */
  name: string;
  /**
   * 2-3 char code for the compact filter variant. The half-width sections
   * (Table / Form / Golden Boot / xG) can't fit five full league names on
   * their header line, so they render these instead.
   */
  short: string;
  /** Identity colour (hex) -- active pill fill/ring + ripple. */
  accent: string;
  /** True once the league has matches behind it (competitions.has_data). */
  live: boolean;
  /** Display season, e.g. "2026/27" (competitions.current_season_label). */
  season: string | null;
}

/** What a hub page tells the root about itself. */
export interface HubRegistration {
  league: LeagueId;
  /** Every league the switcher can offer, in competitions.display_order. */
  leagues: LeagueMeta[];
  /**
   * The page instance's root element. DOM queries about "the page" go through
   * this, never through `document`: Activity keeps hidden page instances in
   * the DOM with identical markup, and an unscoped querySelector finds
   * whichever comes first -- often a hidden one.
   */
  rootEl: HTMLElement | null;
}

export interface SetLeagueOptions {
  /**
   * Land on the same section of the new league's page instead of wherever the
   * scroll position happens to fall. Passed by the header chip and the mobile
   * pill, which are reachable from anywhere on the page; the desktop switcher
   * sits at the top and doesn't need it.
   */
  keepPosition?: boolean;
}

interface HubChrome {
  /** The visible hub page's league, or null when no hub page is visible. */
  routeLeague: LeagueId | null;
  /** The league that reads as active -- optimistic, set on the click frame. */
  selected: LeagueId | null;
  /**
   * The league list from the most recent registration. NOT cleared when a hub
   * page hides: a loading screen between two hub pages still needs to draw
   * the switcher, and the registry is the same for every hub page anyway.
   * Empty only before the first hub page has ever registered.
   */
  leagues: LeagueMeta[];
  /**
   * True while a league switch is navigating and the new league's data has
   * not landed. The filter uses it to mark the pill you picked as in-flight,
   * so a slow switch reads as "loading" rather than "my click did nothing" --
   * which is what made people double-click and hit the race below.
   */
  isSwitching: boolean;
  setLeague: (id: LeagueId, opts?: SetLeagueOptions) => void;
}

interface HubRegistry {
  register: (instance: string, registration: HubRegistration) => void;
  unregister: (instance: string) => void;
  /**
   * True while a keep-position switch is waiting to restore its section.
   * The switcher skips its on-mount dock reading then: it would measure the
   * scroll position BEFORE the restore moves it, and dock or undock from a
   * place the reader never sees.
   */
  hasPendingAnchor: () => boolean;
}

/** Where to put the reader back after a keep-position switch. */
interface HubAnchor {
  league: LeagueId;
  /** The section they were reading, then every section after it, in page
   *  order -- the new league's page may not render the first one (Grades
   *  render nothing on an empty pool), so the next one down is the fallback. */
  sections: string[];
  /** Its top edge's distance below the sticky header, in px. */
  offset: number;
}

function stickyChromeHeight(): number {
  return (
    document.querySelector<HTMLElement>("[data-sticky-chrome]")?.offsetHeight ?? 0
  );
}

/**
 * The section the reader is on: the first `data-hub-section` (in page order,
 * inside this page instance only) whose bottom edge is still below the sticky
 * header. Null when there is nothing to anchor to.
 */
function captureAnchor(league: LeagueId, root: HTMLElement): HubAnchor | null {
  const chromeH = stickyChromeHeight();
  const all = Array.from(
    root.querySelectorAll<HTMLElement>("[data-hub-section]"),
  ).filter((el) => el.offsetParent !== null);
  const i = all.findIndex((el) => el.getBoundingClientRect().bottom > chromeH);
  if (i === -1) return null;
  return {
    league,
    sections: all.slice(i).map((el) => el.dataset.hubSection ?? ""),
    offset: all[i].getBoundingClientRect().top - chromeH,
  };
}

/**
 * Whether the hub's league switcher has scrolled under the sticky header and
 * handed over to the header chip (desktop only; always false on phones).
 *
 * Its own context, apart from the league state, because it flips on a scroll
 * boundary: the header chip and the switcher re-render, the page's sections
 * (which read the league state) do not.
 */
export interface HubDock {
  docked: boolean;
  /**
   * Whether this change should morph. False for a reading taken on mount or
   * reveal -- a refresh that restores the scroll position mid-page would
   * otherwise fly the switcher into the header for no reason the reader
   * caused.
   */
  animate: boolean;
  /**
   * Focus was inside whichever side just unmounted, so the side that mounts
   * takes it. Keeps a keyboard user from being dropped to <body> when the
   * control they were on turns into the other one.
   */
  focusHandoff: boolean;
}

type SetDock = (
  docked: boolean,
  opts: { animate: boolean; focusHandoff?: boolean },
) => void;

const HubChromeContext = createContext<HubChrome | null>(null);
const HubDockContext = createContext<HubDock | null>(null);
const HubSetDockContext = createContext<SetDock | null>(null);
/**
 * Split from the state context on purpose: these two callbacks never change,
 * and the page's registration effect depends on them. Reading them from the
 * state context would re-run that effect on every selection change.
 */
const HubRegistryContext = createContext<HubRegistry | null>(null);

const NO_LEAGUES: LeagueMeta[] = [];

export function HubChromeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isSwitching, startSwitch] = useTransition();

  const [registration, setRegistration] = useState<
    (HubRegistration & { instance: string }) | null
  >(null);
  const [knownLeagues, setKnownLeagues] = useState<LeagueMeta[]>(NO_LEAGUES);

  /**
   * A keep-position switch in flight. A ref, not state: it is written in an
   * event handler and read in a layout effect, never during render, and
   * nothing should re-render because it changed.
   */
  const anchorRef = useRef<HubAnchor | null>(null);

  const register = useCallback((instance: string, r: HubRegistration) => {
    setRegistration({ instance, ...r });
    setKnownLeagues(r.leagues);
  }, []);
  const unregister = useCallback(
    (instance: string) =>
      setRegistration((cur) => (cur?.instance === instance ? null : cur)),
    [],
  );
  const hasPendingAnchor = useCallback(() => anchorRef.current !== null, []);
  const registry = useMemo(
    () => ({ register, unregister, hasPendingAnchor }),
    [register, unregister, hasPendingAnchor],
  );

  /**
   * Put the reader back on the section they were reading, once the league
   * they switched to has registered its page.
   *
   * A layout effect, so it lands before the new page paints: the reader sees
   * the La Liga xG table where the Premier League one was, never a frame of
   * wherever the raw scroll position fell. Sections below that are still
   * streaming in (skeleton -> real height) are left to the browser's native
   * scroll anchoring (`overflow-anchor`), which Chromium and Firefox apply;
   * Safari may still jump when a skeleton above the anchor resolves.
   */
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || !registration) return;
    // A different league registering (the reader went Back, or a stale commit
    // the race guard is about to correct) is not the one we are waiting for.
    if (registration.league !== anchor.league) return;
    anchorRef.current = null;

    const root = registration.rootEl;
    if (!root) return;
    for (const id of anchor.sections) {
      const el = root.querySelector<HTMLElement>(
        `[data-hub-section="${id}"]`,
      );
      // Skips a section this league renders as nothing (`empty:hidden`).
      if (!el || el.offsetParent === null) continue;
      const top =
        window.scrollY + el.getBoundingClientRect().top - stickyChromeHeight();
      window.scrollTo({ top: top - anchor.offset, behavior: "instant" });
      return;
    }
    // None of them exist on this page: leave the scroll position alone.
  }, [registration]);

  /**
   * Set by the visible page's switcher (components/home/league-switcher.tsx),
   * read by it and by the header chip. Deliberately NOT reset when a hub page
   * hides: a league switch from the docked chip hides one page and reveals
   * another at the same scroll position, and resetting in between would blink
   * the chip out and back. The revealed page's switcher re-measures before
   * paint (or, after a keep-position switch, its observer reports once the
   * section is restored), and the chip shows only on a hub route with a page
   * registered or a switch in flight, so a stale value is never visible
   * anywhere else.
   */
  const [dock, setDockState] = useState<HubDock>({
    docked: false,
    animate: false,
    focusHandoff: false,
  });
  const setDock = useCallback<SetDock>(
    (docked, { animate, focusHandoff = false }) =>
      setDockState((cur) =>
        cur.docked === docked ? cur : { docked, animate, focusHandoff },
      ),
    [],
  );

  /** The league the visible hub page is showing -- the committed truth. */
  const routeLeague = registration?.league ?? null;
  const leagues = knownLeagues;

  /**
   * The pill that reads as active, and -- because it is set optimistically on
   * click -- also the record of the league we last ASKED for. Overwritten by
   * the route on every commit (see the sync block below).
   *
   * That double duty is what fixes the dropped-switch bug. `setLeague` used to
   * guard its navigation with `if (pathname !== target)`, and `usePathname()`
   * does not update until a navigation COMMITS, so during a slow switch it
   * still reported the league you were leaving:
   *
   *   on /leagues/premier-league -> click La Liga -> push starts, pathname is
   *   still "/leagues/premier-league" -> click Premier League before it lands
   *   -> the guard compares "/leagues/premier-league" against itself, concludes
   *   you are already there, and SKIPS the push entirely.
   *
   * The La Liga navigation then committed unopposed and the page settled on La
   * Liga -- the second click was silently dropped. `selected` updates on the
   * click frame rather than on commit, so guarding against it asks the right
   * question ("is this where we were already heading?") instead of the wrong
   * one ("is this where the browser has got to?").
   *
   * Null until the first hub page registers. Pages fall back to their own
   * server-rendered league until then (lib/home/hub-route.tsx), so the first
   * paint never waits on this.
   */
  const [selected, setSelected] = useState<LeagueId | null>(null);

  /**
   * The league we most recently asked the router for.
   *
   * WHY THIS EXISTS: "route wins, always" (below) is only safe if commits
   * arrive in the order they were requested. They don't always. Clicking
   * La Liga then Premier League before the first push lands fires TWO
   * overlapping `router.push` calls, and nothing guarantees the second
   * (Premier League) resolves before the first (La Liga) does -- if La
   * Liga's response is simply slower, it can land LAST and win, silently
   * dragging the page back to the league the user clicked AWAY from. That
   * is the "switch back and forth and it settles on the wrong one, pill and
   * page briefly disagreeing" bug: a stale commit accepted as truth. This
   * value is compared against the incoming route in the sync block so a
   * late, superseded commit can be recognised as stale instead of
   * swallowed as ground truth.
   *
   * State, deliberately, NOT a ref -- it is read during render (just below) to
   * decide which pill to show, and anything render reads to decide output is
   * state by definition. A ref mutated in a render React later discards
   * (Suspense, an interrupted concurrent render, StrictMode's double render)
   * KEEPS that mutation, and this value is the baseline for detecting stale
   * commits, so corrupting it reintroduces exactly the pill/page disagreement
   * it exists to prevent.
   */
  const [requested, setRequested] = useState<LeagueId | null>(null);

  /**
   * Route wins, always -- UNLESS a commit arrives that contradicts a
   * navigation we're still actively waiting on (see `requested` above), in
   * which case it's a stale, out-of-order commit and we hold the pill on what
   * was actually requested while the effect below re-issues the push.
   *
   * The adjust-state-during-render pattern (React's documented alternative to
   * a useEffect for "reset state when a prop changes"), keyed on the
   * registration rather than on a route prop.
   *
   * A registration dropping to null -- the hub hidden, or the instant between
   * one page's hide cleanup and the next one's registration -- changes
   * nothing: there is no route to defer to, and the next registration resyncs.
   */
  const [syncedTo, setSyncedTo] = useState<LeagueId | null>(null);
  if (syncedTo !== routeLeague) {
    setSyncedTo(routeLeague);
    if (routeLeague !== null) {
      if (isSwitching && requested !== null && requested !== routeLeague) {
        setSelected(requested);
      } else {
        // Either the commit we were waiting for, or the route changed for a
        // reason outside this provider (first load, back/forward, a shared
        // link, a preserved page revealed) -- trust it, and make it the new
        // baseline for race detection.
        setRequested(routeLeague);
        setSelected(routeLeague);
      }
    }
  }

  /**
   * Fires the actual correction: if we're still mid-switch and the route just
   * committed to something other than what we asked for, re-push the real
   * target. Has to live in an effect rather than the render block above --
   * `router.push` is a side effect, not a state update, and isn't safe to run
   * during render.
   */
  useEffect(() => {
    if (
      isSwitching &&
      requested !== null &&
      routeLeague !== null &&
      requested !== routeLeague
    ) {
      const target = requested;
      startSwitch(() => {
        router.push(`/leagues/${target}`, { scroll: false });
      });
    }
  }, [routeLeague, isSwitching, requested, router]);

  /**
   * Warm the other leagues' routes before anyone clicks one.
   *
   * Every switch goes through router.push, and the header chip's menu has no
   * <Link> for Next to prefetch from -- without this, the other league's hub
   * was requested only once the click landed. The desktop switcher's and the
   * pill's Links prefetch on their own too; Next dedupes, so with two live
   * leagues this is one background request per session.
   *
   * Live leagues only. A league with no data has no hub route to warm.
   */
  useEffect(() => {
    for (const l of leagues) {
      if (l.live && l.id !== routeLeague) {
        router.prefetch(`/leagues/${l.id}`);
      }
    }
  }, [leagues, routeLeague, router]);

  const setLeague = useCallback(
    (id: LeagueId, opts?: SetLeagueOptions) => {
      // Already showing it, or already on our way there. Re-pushing the same
      // URL would stack a duplicate history entry and make Back need two
      // presses.
      if (id === (selected ?? routeLeague)) return;

      // Paint the pill on this frame, whichever branch we take below.
      setSelected(id);

      // A league with no data has no page to go to, so the route
      // legitimately stays put and `selected` is allowed to differ from
      // `routeLeague` until the next real navigation resyncs it.
      if (!leagues.find((l) => l.id === id)?.live) return;

      // Already the committed route AND nothing in flight to override -- the
      // only way to get here is switching back from a league without data,
      // which never navigated away in the first place.
      //
      // The `isSwitching` half is load-bearing: mid-switch, `routeLeague` is
      // still the league you are LEAVING, so without it, clicking back to
      // where you started would match this check and skip the push -- leaving
      // the in-flight navigation to win. That is the original bug, one level
      // down.
      if (id === routeLeague && !isSwitching) return;

      // Record what we're actually asking for BEFORE pushing, so a stale
      // commit from a superseded earlier push can be told apart from the one
      // we're waiting on (see `requested` above).
      setRequested(id);

      // Note which section the reader is on, so the new league's page can
      // open on the same one (see the restore effect above). Replaces any
      // earlier anchor: the latest switch is the one that will land.
      anchorRef.current =
        opts?.keepPosition && registration?.rootEl
          ? captureAnchor(id, registration.rootEl)
          : null;

      // Inside a transition so `isSwitching` stays true for the whole
      // navigation rather than just the click.
      startSwitch(() => {
        router.push(`/leagues/${id}`, { scroll: false });
      });
    },
    [selected, routeLeague, leagues, isSwitching, router, registration],
  );

  const value = useMemo<HubChrome>(
    () => ({ routeLeague, selected, leagues, isSwitching, setLeague }),
    [routeLeague, selected, leagues, isSwitching, setLeague],
  );

  return (
    <HubRegistryContext.Provider value={registry}>
      <HubSetDockContext.Provider value={setDock}>
        <HubDockContext.Provider value={dock}>
          <HubChromeContext.Provider value={value}>
            {children}
          </HubChromeContext.Provider>
        </HubDockContext.Provider>
      </HubSetDockContext.Provider>
    </HubRegistryContext.Provider>
  );
}

/** Root league state, or null outside the provider. */
export function useHubChrome(): HubChrome | null {
  return useContext(HubChromeContext);
}

/** Registration callbacks for hub pages, or null outside the provider. */
export function useHubRegistry(): HubRegistry | null {
  return useContext(HubRegistryContext);
}

/** The switcher's dock state, or null outside the provider. */
export function useHubDock(): HubDock | null {
  return useContext(HubDockContext);
}

/** Stable setter for the dock state, or null outside the provider. */
export function useSetHubDock(): SetDock | null {
  return useContext(HubSetDockContext);
}

/**
 * The breakpoint the switcher and the chip exist at. Tailwind's `md`
 * (48rem); keep in step with the `md:` classes on both. Not the shared
 * DESKTOP_QUERY in components/ui/use-media-query.ts, which is `lg`.
 */
export const HUB_DOCK_QUERY = "(min-width: 48rem)";

/** Spring for the dock morph -- shared so both sides of it move alike. */
export const HUB_DOCK_SPRING = {
  type: "spring",
  stiffness: 520,
  damping: 42,
} as const;
export const HUB_DOCK_INSTANT = { duration: 0 } as const;
