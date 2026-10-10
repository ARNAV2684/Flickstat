"use client";

/**
 * The page half of the league hub's state. The root half -- the optimistic
 * selection, the race guards, the switch itself -- is lib/home/hub-chrome.tsx;
 * read that file's header first.
 *
 * <HubRoute> does two things for the page instance it wraps:
 *
 * 1. REGISTERS the page's league with the root, from a layout effect. Activity
 *    runs layout-effect cleanups when it hides a page and re-runs the effect
 *    when it reveals one, so the root always knows which hub page is visible.
 *    A layout effect rather than a plain one so the registration lands before
 *    paint -- a revealed page never shows a frame of the previous league's
 *    selection.
 *
 * 2. PROVIDES the server's own answer -- the route's league and the league
 *    registry -- as the fallback for anything rendered before the root knows
 *    about this page. That is every server render and the hydration pass, so
 *    the HTML is themed for the right league on first paint, including on `/`,
 *    whose league the root cannot read from the URL.
 *
 * THIS IS ALSO WHERE THE LEAGUE REGISTRY IS BUILT.
 *
 * The list of leagues, their names, short codes, accent colours and whether
 * they are live is server-fetched from public.competitions and handed in as
 * `competitions`, merged here with the crest artwork that stays local
 * (lib/constants/leagues.ts). `live` is `has_data`, derived in SQL, so a
 * league cannot sit on a full season of matches still captioned "Sample data".
 */

import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_LEAGUE,
  LEAGUE_CRESTS,
  isLeagueId,
  type LeagueId,
} from "@/lib/constants/leagues";
import type { Competition } from "@/lib/queries/competitions";
import {
  useHubChrome,
  useHubRegistry,
  type LeagueMeta,
} from "@/lib/home/hub-chrome";

/**
 * Neutral indigo, matching the competition-hub pending state. Only reachable
 * if a competition row is saved without a colour; the filter must still paint
 * an active state rather than emit `undefined24` into a CSS colour.
 */
const FALLBACK_ACCENT = "#818CF8";

function toLeagueMeta(c: Competition): LeagueMeta | null {
  if (!isLeagueId(c.slug)) return null;
  return {
    id: c.slug,
    name: c.name,
    short: c.short_label ?? c.code.slice(0, 3),
    accent: c.colour_primary ?? FALLBACK_ACCENT,
    live: c.has_data,
    season: c.current_season_label,
    ...LEAGUE_CRESTS[c.slug],
  };
}

interface HubRouteValue {
  /** The league this page instance was rendered for, by the server. */
  routeLeague: LeagueId;
  leagues: LeagueMeta[];
}

const HubRouteContext = createContext<HubRouteValue | null>(null);

export function HubRoute({
  league,
  competitions,
  children,
}: {
  /**
   * The route's own competition, when it is one the switcher offers. A
   * competition without crest artwork (Champions League) falls back to the
   * default league, as the in-page filter always has.
   */
  league: LeagueId | undefined;
  /** getCompetitions() output, in display order. Competitions without crest
   *  artwork are dropped here rather than upstream. */
  competitions: Competition[];
  children: React.ReactNode;
}) {
  const routeLeague = league ?? DEFAULT_LEAGUE;
  const registry = useHubRegistry();
  const instance = useId();

  const leagues = useMemo(
    () =>
      competitions
        .map(toLeagueMeta)
        .filter((l): l is LeagueMeta => l !== null),
    [competitions],
  );

  useLayoutEffect(() => {
    if (!registry) return;
    registry.register(instance, { league: routeLeague, leagues });
    return () => registry.unregister(instance);
  }, [registry, instance, routeLeague, leagues]);

  const value = useMemo(
    () => ({ routeLeague, leagues }),
    [routeLeague, leagues],
  );

  return (
    <HubRouteContext.Provider value={value}>{children}</HubRouteContext.Provider>
  );
}

export interface HubScope {
  /** The league that reads as active -- optimistic, changes on the click. */
  league: LeagueId;
  /**
   * The league this page's DATA belongs to. Differs from `league` only for the
   * moment between clicking another league and that route committing. Use it
   * for anything that labels the numbers (a section's league badge); use
   * `league` for chrome and theme.
   */
  routeLeague: LeagueId;
  /** True while a switch away from this page is in flight -- the page is
   *  still showing `routeLeague`'s data under `league`'s colours. */
  isPending: boolean;
  setLeague: (id: LeagueId) => void;
  /** Every league the switcher can offer, in competitions.display_order. */
  leagues: LeagueMeta[];
  /** Undefined only when no <HubRoute> is mounted -- see useHubScope. */
  meta: (id: LeagueId) => LeagueMeta | undefined;
  /** True while a switch away from this page is in flight. */
  isSwitching: boolean;
}

/**
 * The league scope as a component inside a hub page should see it.
 *
 * The root's optimistic selection is used only once the root's registration
 * IS this page's league. Before that -- the server render, hydration, or the
 * one render a freshly revealed page gets before its layout effect registers
 * it -- the root may still be describing some other page, so the server's
 * answer is the right one.
 *
 * Falls back to local, component-only state outside a <HubRoute>, so a
 * filtered section still works standalone (e.g. dropped onto a team page
 * later). The registry cannot be faked in that fallback -- it is server data,
 * and inventing a hardcoded copy here is exactly the duplication it replaced
 * -- so `leagues` is empty and `meta` returns undefined. A standalone section
 * renders no filter pills rather than pills that might name the wrong colour.
 */
export function useHubScope(): HubScope {
  const route = useContext(HubRouteContext);
  const chrome = useHubChrome();
  const [fallback, setFallback] = useState<LeagueId>(DEFAULT_LEAGUE);

  if (!route) {
    return {
      league: fallback,
      routeLeague: fallback,
      isPending: false,
      setLeague: setFallback,
      leagues: [],
      meta: () => undefined,
      isSwitching: false,
    };
  }

  const isVisiblePage = chrome !== null && chrome.routeLeague === route.routeLeague;
  const league = isVisiblePage
    ? (chrome.selected ?? route.routeLeague)
    : route.routeLeague;
  const isSwitching = isVisiblePage && chrome.isSwitching;

  return {
    league,
    routeLeague: route.routeLeague,
    // Gated on isSwitching, not just the mismatch: picking a league without
    // data selects it without navigating, and that page is not "pending" --
    // nothing is coming to replace it.
    isPending: isSwitching && league !== route.routeLeague,
    setLeague: chrome?.setLeague ?? setFallback,
    leagues: route.leagues,
    meta: (id) => route.leagues.find((l) => l.id === id),
    isSwitching,
  };
}
