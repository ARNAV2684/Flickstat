"use client";

/**
 * Shared league scope for the home page.
 *
 * The rule: a filter belongs on a component only if that component is
 * comparative within a closed set. Home sections qualify -- Top Performers,
 * Table, Form Guide, Golden Boot, xG Performance, Season Scatter and Fixtures --
 * so each one renders its OWN <LeagueFilter>. But they all read and write the
 * same state, so switching league anywhere switches the whole page. That keeps
 * the page coherent (you never get a La Liga table sitting next to a PL form
 * guide) while still satisfying the rule that the control lives on the
 * component.
 *
 * It also matters for <Shareable>: because the control renders inside each
 * section, an exported PNG carries the league it was captured under.
 *
 * Picking a league that has real data behind it is a genuine page change --
 * `/leagues/[competition]` server-fetches that league's own data -- so
 * `setLeague` navigates there instead of only flipping client state. Picking a
 * league without data yet swaps in its placeholder dataset in place, no
 * navigation. `initialLeague` (seeded from the route's own competition by
 * `home-content.tsx`) keeps the two in sync: land on `/leagues/la-liga` and the
 * filter already reads "La Liga", not the default.
 *
 * THE ROUTE IS THE SOURCE OF TRUTH, NOT THIS COMPONENT'S STATE.
 *
 * Two things can say which league is on screen: the URL (which decides what
 * the server fetched) and the pill (client state). They must not be allowed to
 * disagree, and the fix is a hierarchy rather than a handshake -- the local
 * selection is an OPTIMISTIC guess that exists only to make the pill respond
 * on the click frame, and every committed navigation overwrites it with what
 * the route actually says. See `requested` and the sync block below for the
 * two specific ways they used to drift apart.
 *
 * THIS IS ALSO THE LEAGUE REGISTRY.
 *
 * The list of leagues, their names, short codes, accent colours and whether
 * they are live used to be a hardcoded array in lib/constants/leagues.ts. It
 * is now server-fetched from public.competitions and handed in as
 * `competitions`, merged here with the crest artwork that stays local. The
 * provider is the merge point because every consumer of the old `leagueMeta()`
 * is already a client component sitting inside it.
 *
 * `live` is `has_data`, derived in SQL. Nobody flips a boolean by hand any
 * more, so a league cannot sit on a full season of matches still captioned
 * "Sample data".
 */

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_LEAGUE,
  LEAGUE_CRESTS,
  isLeagueId,
  type LeagueCrest,
  type LeagueId,
} from "@/lib/constants/leagues";
import type { Competition } from "@/lib/queries/competitions";

/** A league as the filter needs it: database registry + local crest. */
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
}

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
    ...LEAGUE_CRESTS[c.slug],
  };
}

interface LeagueScope {
  league: LeagueId;
  setLeague: (id: LeagueId) => void;
  /** Every league the filter can offer, in competitions.display_order. */
  leagues: LeagueMeta[];
  /** Undefined only when no provider is mounted -- see useLeagueScope. */
  meta: (id: LeagueId) => LeagueMeta | undefined;
  /**
   * True while a league switch is navigating and the new league's data has
   * not landed. The filter uses it to mark the pill you picked as in-flight,
   * so a slow switch reads as "loading" rather than "my click did nothing" --
   * which is what made people double-click and hit the race below.
   */
  isSwitching: boolean;
}

const LeagueScopeContext = createContext<LeagueScope | null>(null);

export function LeagueScopeProvider({
  competitions,
  initialLeague = DEFAULT_LEAGUE,
  children,
}: {
  /** getCompetitions() output, in display order. Extra competitions without
   *  crest artwork (Champions League) are dropped here rather than upstream. */
  competitions: Competition[];
  initialLeague?: LeagueId;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [isSwitching, startSwitch] = useTransition();

  /**
   * The league the ROUTE is currently showing, straight from the server.
   *
   * `initialLeague` is re-supplied by home-content.tsx on every navigation, so
   * this is not merely an initial value -- it is the committed truth, and the
   * sync block below makes the local selection defer to it.
   */
  const routeLeague = initialLeague ?? DEFAULT_LEAGUE;

  /**
   * The pill that reads as active, and — because it is set optimistically on
   * click — also the record of the league we last ASKED for. Overwritten by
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
   * Liga — the second click was silently dropped. `selected` updates on the
   * click frame rather than on commit, so guarding against it asks the right
   * question ("is this where we were already heading?") instead of the wrong
   * one ("is this where the browser has got to?").
   */
  const [selected, setSelected] = useState<LeagueId>(routeLeague);

  /**
   * The league we most recently asked the router for. A ref, not state --
   * it must not itself trigger a render, only let the sync block below tell
   * an expected commit apart from a stray one.
   *
   * WHY THIS EXISTS: "route wins, always" (below) is only safe if commits
   * arrive in the order they were requested. They don't always. Clicking
   * La Liga then Premier League before the first push lands fires TWO
   * overlapping `router.push` calls, and nothing guarantees the second
   * (Premier League) resolves before the first (La Liga) does — if La
   * Liga's response is simply slower, it can land LAST and win, silently
   * dragging the page back to the league the user clicked AWAY from. That
   * is the "switch back and forth and it settles on the wrong one, pill and
   * page briefly disagreeing" bug: a stale commit accepted as truth. This
   * value is compared against the incoming route in the sync block so a
   * late, superseded commit can be recognised as stale instead of
   * swallowed as ground truth.
   */
  /* State, deliberately, NOT a ref -- it is read during render (just below) to
     decide which pill to show, and anything render reads to decide output is
     state by definition. It was a ref, which tripped react-hooks' "cannot
     access refs during render": React may start a render and throw it away
     (Suspense, an interrupted concurrent render, StrictMode's double render),
     and a ref mutated in a discarded render KEEPS that mutation. This value is
     the baseline for detecting stale commits, so corrupting it reintroduces
     exactly the pill/page disagreement it exists to prevent -- and this page
     now renders under several Suspense boundaries, which makes discarded
     renders more likely, not less. */
  const [requested, setRequested] = useState<LeagueId>(routeLeague);

  /**
   * Route wins, always -- UNLESS a commit arrives that contradicts a
   * navigation we're still actively waiting on (see `requested` above),
   * in which case it's a stale, out-of-order commit and we hold the pill on
   * what was actually requested while the effect below re-issues the push.
   *
   * The adjust-state-during-render pattern (React's documented alternative to
   * a useEffect for "reset state when a prop changes"). Both leagues are the
   * same `[competition]` route entry, so React reuses this component across
   * the navigation and `useState`'s initialiser does NOT re-run -- without
   * this, any divergence between the pill and the URL would be permanent:
   * a back button, a shared link, or the race above would leave a Premier
   * League pill sitting above La Liga data forever.
   */
  const [syncedTo, setSyncedTo] = useState(initialLeague);
  if (syncedTo !== initialLeague) {
    setSyncedTo(initialLeague);
    if (isSwitching && requested !== routeLeague) {
      setSelected(requested);
    } else {
      // Either the commit we were waiting for, or the route changed for a
      // reason outside this hook (first load, back/forward, a shared
      // link) -- trust it, and make it the new baseline for race detection.
      setRequested(routeLeague);
      setSelected(routeLeague);
    }
  }

  /**
   * Fires the actual correction: if we're still mid-switch and the route
   * just committed to something other than what we asked for, re-push the
   * real target. Has to live in an effect rather than the render block
   * above -- `router.push` is a side effect, not a state update, and isn't
   * safe to run during render.
   */
  useEffect(() => {
    if (isSwitching && requested !== routeLeague) {
      const target = requested;
      startSwitch(() => {
        router.push(`/leagues/${target}`, { scroll: false });
      });
    }
  }, [routeLeague, isSwitching, requested, router]);

  const leagues = useMemo(
    () =>
      competitions
        .map(toLeagueMeta)
        .filter((l): l is LeagueMeta => l !== null),
    [competitions],
  );

  /**
   * Warm the other leagues' routes before anyone clicks one.
   *
   * The pills are buttons calling router.push, not <Link>s, so Next had no
   * reason to prefetch anything — the whole hub (table, form guide, golden
   * boot, scatter, fixtures) was requested only once the click landed, and you
   * sat and watched it arrive.
   *
   * router.prefetch buys what a <Link> would prefetch on its own, without
   * giving up the button semantics the filter needs: aria-pressed, the ripple,
   * and the optimistic active state that makes the pill respond on the click
   * frame. With two live leagues this is one background request per session,
   * and Next dedupes and caches it.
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

  const value = useMemo<LeagueScope>(() => {
    const meta = (id: LeagueId) => leagues.find((l) => l.id === id);
    return {
      league: selected,
      leagues,
      meta,
      isSwitching,
      setLeague: (id: LeagueId) => {
        // Already showing it, or already on our way there. Re-pushing the same
        // URL would stack a duplicate history entry and make Back need two
        // presses.
        if (id === selected) return;

        // Paint the pill on this frame, whichever branch we take below.
        setSelected(id);

        // A league with no data has no page to go to — it swaps its
        // placeholder dataset in place, so the route legitimately stays put
        // and `selected` is allowed to differ from `routeLeague` until the
        // next real navigation resyncs it.
        if (!meta(id)?.live) return;

        // Already the committed route AND nothing in flight to override — the
        // only way to get here is switching back from a placeholder league,
        // which never navigated away in the first place.
        //
        // The `isSwitching` half is load-bearing: mid-switch, `routeLeague` is
        // still the league you are LEAVING, so without it, clicking back to
        // where you started would match this check and skip the push — leaving
        // the in-flight navigation to win. That is the original bug, one level
        // down.
        if (id === routeLeague && !isSwitching) return;

        // Record what we're actually asking for BEFORE pushing, so a stale
        // commit from a superseded earlier push can be told apart from the
        // one we're waiting on (see `requested` above).
        setRequested(id);

        // Inside a transition so `isSwitching` stays true for the whole
        // navigation rather than just the click.
        startSwitch(() => {
          router.push(`/leagues/${id}`, { scroll: false });
        });
      },
    };
  }, [selected, routeLeague, leagues, isSwitching, router]);

  return (
    <LeagueScopeContext.Provider value={value}>
      {children}
    </LeagueScopeContext.Provider>
  );
}

/**
 * Read the current league scope. Falls back to local, component-only state
 * when no provider is mounted, so a filtered section still works standalone
 * (e.g. dropped onto a team page later).
 *
 * The registry cannot be faked in that fallback -- it is server data now, and
 * inventing a hardcoded copy here is exactly the duplication this replaced --
 * so `leagues` is empty and `meta` returns undefined. A standalone section
 * renders no filter pills rather than pills that might name the wrong colour.
 * Every section on the home page sits inside the provider.
 */
export function useLeagueScope(): LeagueScope {
  const ctx = useContext(LeagueScopeContext);
  const [fallback, setFallback] = useState<LeagueId>(DEFAULT_LEAGUE);
  return (
    ctx ?? {
      league: fallback,
      setLeague: setFallback,
      leagues: [],
      meta: () => undefined,
      isSwitching: false,
    }
  );
}

/** The leagues the filter can offer. Empty outside a provider. */
export function useLeagues(): LeagueMeta[] {
  return useLeagueScope().leagues;
}

/** Drop-in replacement for the old `leagueMeta(id)`, now nullable. */
export function useLeagueMeta(id: LeagueId): LeagueMeta | undefined {
  return useLeagueScope().meta(id);
}
