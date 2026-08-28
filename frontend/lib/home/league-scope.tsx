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

import { createContext, useContext, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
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
  const pathname = usePathname();
  const [league, setLeagueState] = useState<LeagueId>(initialLeague);

  const leagues = useMemo(
    () =>
      competitions
        .map(toLeagueMeta)
        .filter((l): l is LeagueMeta => l !== null),
    [competitions],
  );

  const value = useMemo<LeagueScope>(() => {
    const meta = (id: LeagueId) => leagues.find((l) => l.id === id);
    return {
      league,
      leagues,
      meta,
      setLeague: (id: LeagueId) => {
        setLeagueState(id);
        if (meta(id)?.live) {
          const target = `/leagues/${id}`;
          if (pathname !== target) router.push(target, { scroll: false });
        }
      },
    };
  }, [league, leagues, pathname, router]);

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
