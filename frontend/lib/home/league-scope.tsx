"use client";

/**
 * Shared league scope for the home page.
 *
 * The rule: a filter belongs on a component only if that component is
 * comparative within a closed set. Home sections qualify — Top Performers,
 * Table, Form Guide, Golden Boot, xG Performance, Season Scatter and Fixtures —
 * so each one renders its OWN <LeagueFilter>. But they all read and write the
 * same state, so switching league anywhere switches the whole page. That keeps
 * the page coherent (you never get a La Liga table sitting next to a PL form
 * guide) while still satisfying the rule that the control lives on the
 * component.
 *
 * It also matters for <Shareable>: because the control renders inside each
 * section, an exported PNG carries the league it was captured under.
 *
 * Picking a league that has real data behind it (`leagueMeta(id).live`) is a
 * genuine page change — `/leagues/[competition]` server-fetches that league's
 * own data — so `setLeague` navigates there instead of only flipping client
 * state. Picking a league without data yet swaps in its placeholder dataset
 * in place, no navigation, exactly as before. `initialLeague` (seeded from the
 * route's own competition by `home-content.tsx`) keeps the two in sync: land
 * on `/leagues/la-liga` and the filter already reads "La Liga", not the
 * default.
 */

import { createContext, useContext, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { DEFAULT_LEAGUE, leagueMeta, type LeagueId } from "@/lib/constants/leagues";

interface LeagueScope {
  league: LeagueId;
  setLeague: (id: LeagueId) => void;
}

const LeagueScopeContext = createContext<LeagueScope | null>(null);

export function LeagueScopeProvider({
  initialLeague = DEFAULT_LEAGUE,
  children,
}: {
  initialLeague?: LeagueId;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [league, setLeagueState] = useState<LeagueId>(initialLeague);

  const setLeague = (id: LeagueId) => {
    setLeagueState(id);
    if (leagueMeta(id).live) {
      const target = `/leagues/${id}`;
      if (pathname !== target) router.push(target, { scroll: false });
    }
  };

  return (
    <LeagueScopeContext.Provider value={{ league, setLeague }}>
      {children}
    </LeagueScopeContext.Provider>
  );
}

/**
 * Read the current league scope. Falls back to a local, component-only state
 * when no provider is mounted, so a filtered section still works standalone
 * (e.g. dropped onto a team page later).
 */
export function useLeagueScope(): LeagueScope {
  const ctx = useContext(LeagueScopeContext);
  const [fallback, setFallback] = useState<LeagueId>(DEFAULT_LEAGUE);
  return ctx ?? { league: fallback, setLeague: setFallback };
}
