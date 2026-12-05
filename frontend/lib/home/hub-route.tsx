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
  useRef,
  useState,
} from "react";
import { useParams } from "next/navigation";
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
  type SetLeagueOptions,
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
  const rootRef = useRef<HTMLDivElement>(null);

  const leagues = useMemo(
    () =>
      competitions
        .map(toLeagueMeta)
        .filter((l): l is LeagueMeta => l !== null),
    [competitions],
  );

  useLayoutEffect(() => {
    if (!registry) return;
    registry.register(instance, {
      league: routeLeague,
      leagues,
      rootEl: rootRef.current,
    });
    return () => registry.unregister(instance);
  }, [registry, instance, routeLeague, leagues]);

  const value = useMemo(
    () => ({ routeLeague, leagues }),
    [routeLeague, leagues],
  );

  return (
    <HubRouteContext.Provider value={value}>
      {/* `display: contents` — no box, so it changes no layout, but it is a
          real element to scope this page instance's DOM queries to (see
          HubRegistration.rootEl). */}
      <div ref={rootRef} className="contents">
        {children}
      </div>
    </HubRouteContext.Provider>
  );
}

/**
 * The hub scope for the route's loading screen (app/leagues/[competition]/
 * loading.tsx), which renders the same themed hero as the page so a switch
 * that has to wait for the server doesn't flash an unthemed wordmark in the
 * gap.
 *
 * There is no page instance yet, so nothing to register. The league is the
 * one being switched TO -- the root's optimistic selection -- or, on a cold
 * load straight into the loading state, the slug in the URL, or else the
 * `league` the server passes (the home page's fallback, whose URL names
 * none). The registry is the root's last-known list, which outlives the page
 * that registered it for exactly this; before any page has registered, it is
 * the server's `competitions`, when given.
 */
export function HubLoadingScope({
  league,
  competitions,
  children,
}: {
  /** The server's league, for a loading state whose URL names none (`/`). */
  league?: LeagueId;
  /** getCompetitions() output, for a cold load where the root has no
   *  registry yet. */
  competitions?: Competition[];
  children: React.ReactNode;
}) {
  const chrome = useHubChrome();
  const params = useParams<{ competition?: string }>();
  const fromUrl =
    params?.competition && isLeagueId(params.competition)
      ? params.competition
      : undefined;
  const routeLeague = chrome?.selected ?? fromUrl ?? league ?? DEFAULT_LEAGUE;
  const fromServer = useMemo(
    () =>
      competitions
        ? competitions
            .map(toLeagueMeta)
            .filter((l): l is LeagueMeta => l !== null)
        : NO_LEAGUES,
    [competitions],
  );
  // The root's list starts EMPTY, not null, so `??` would never fall through.
  const leagues = chrome?.leagues.length ? chrome.leagues : fromServer;

  const value = useMemo(
    () => ({ routeLeague, leagues }),
    [routeLeague, leagues],
  );
  return (
    <HubRouteContext.Provider value={value}>{children}</HubRouteContext.Provider>
  );
}

const NO_LEAGUES: LeagueMeta[] = [];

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
  setLeague: (id: LeagueId, opts?: SetLeagueOptions) => void;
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
