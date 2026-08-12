"use client";

/**
 * Shared league scope for the home page.
 *
 * The rule: a filter belongs on a component only if that component is
 * comparative within a closed set. Six home sections qualify — Top Performers,
 * Table, Form Guide, Golden Boot, xG Performance and the Season Scatter — so
 * each one renders its OWN <LeagueFilter>. But they all read and write the same
 * state, so switching league anywhere switches the whole page. That keeps the
 * page coherent (you never get a La Liga table sitting next to a PL form guide)
 * while still satisfying the rule that the control lives on the component.
 *
 * It also matters for <Shareable>: because the control renders inside each
 * section, an exported PNG carries the league it was captured under.
 *
 * The non-comparative sections (fixtures, results, featured match, trending)
 * deliberately do NOT consume this — they inherit global, all-leagues scope.
 */

import { createContext, useContext, useState } from "react";
import { DEFAULT_LEAGUE, type LeagueId } from "@/lib/constants/leagues";

interface LeagueScope {
  league: LeagueId;
  setLeague: (id: LeagueId) => void;
}

const LeagueScopeContext = createContext<LeagueScope | null>(null);

export function LeagueScopeProvider({ children }: { children: React.ReactNode }) {
  const [league, setLeague] = useState<LeagueId>(DEFAULT_LEAGUE);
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
