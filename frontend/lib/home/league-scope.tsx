"use client";

/**
 * Compatibility layer for the per-section league filters.
 *
 * The league scope used to be a provider mounted inside the hub page. It now
 * lives at the root (lib/home/hub-chrome.tsx) with a per-page registration
 * (lib/home/hub-route.tsx) -- see those files for why. This file keeps the old
 * hook names so the six sections that still render their own <LeagueFilter>
 * need no change.
 *
 * Temporary: Phase 2 of HUB_LEAGUE_SWITCHER_PLAN.md removes those filters in
 * favour of one switcher, and this file goes with them.
 */

import type { LeagueId } from "@/lib/constants/leagues";
import type { LeagueMeta } from "@/lib/home/hub-chrome";
import { useHubScope, type HubScope } from "@/lib/home/hub-route";

export type { LeagueMeta };

/** Read the current league scope. See useHubScope. */
export function useLeagueScope(): HubScope {
  return useHubScope();
}

/** The leagues the filter can offer. Empty outside a hub page. */
export function useLeagues(): LeagueMeta[] {
  return useHubScope().leagues;
}

/** Drop-in replacement for the old `leagueMeta(id)`, now nullable. */
export function useLeagueMeta(id: LeagueId): LeagueMeta | undefined {
  return useHubScope().meta(id);
}
