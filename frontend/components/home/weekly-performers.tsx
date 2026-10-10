"use client";

import { LeagueFilter, ScopeNote } from "@/components/ui/league-filter";
import { LeagueBadge } from "@/components/home/league-badge";
import { useLeagueScope } from "@/lib/home/league-scope";
import { LeagueTick, LeagueRule } from "@/components/home/league-accent";

/**
 * "This Week's Top Performers" with a league filter.
 *
 * "Best this week" is a superlative that only resolves inside one league, so
 * this section is comparative within a closed set and carries a filter. It's
 * the full-width section on the page, so it uses the pills variant (full league
 * names + 24x24 crests via `showLogo`) where the half-width sections use the
 * compact code rail -- same control, same shared scope, sized to the space it
 * sits in.
 *
 * Every league the filter offers has real data behind it, so there is exactly
 * one content path: the route's own gameweek carousel, built server-side and
 * passed in as `liveSlot` (which keeps the data fetch and the <Shareable>
 * export on the server). Picking a different league navigates to its route via
 * `useLeagueScope`, so `liveSlot` is always already the right one.
 *
 * This previously had a second path rendering a seeded placeholder bento for
 * leagues we hadn't ingested. That generator is deleted -- synthesised awards
 * read as real ones at a glance, and a "Sample data" caption is not a
 * safeguard. Leagues without data are no longer offered at all.
 */

interface Props {
  /** Server-rendered carousel for this route's own competition (or null when
   *  there are no gameweek leaders yet). */
  liveSlot: React.ReactNode;
  /** "6 - 13 Apr"-style window label for this route's gameweek. */
  gameweekLabel: string | null;
}

export function WeeklyPerformers({ liveSlot, gameweekLabel }: Props) {
  const { league, setLeague } = useLeagueScope();

  return (
    <div>
      {/* Section header - title + gameweek window */}
      <div className="flex items-baseline justify-between gap-3 mb-3 px-0.5">
        <p className="flex items-center gap-2 font-mono text-[14px] uppercase tracking-[2.5px] text-text-primary/25">
          <LeagueTick />
          This Week&apos;s Top Performers
        </p>
        <div className="flex items-baseline gap-3">
          <ScopeNote liveLabel={gameweekLabel} />
          <LeagueBadge className="hidden md:inline-flex self-center" />
        </div>
      </div>
      <LeagueRule />

      {/* League filter - mobile only until the league pill lands (Phase 4 of
          HUB_LEAGUE_SWITCHER_PLAN.md); desktop uses the switcher at the top
          of the page. Scrolls horizontally, matching the carousel. */}
      <LeagueFilter
        value={league}
        onChange={setLeague}
        label="Filter top performers by league"
        className="mb-4 md:hidden"
        showLogo
      />

      {liveSlot ?? (
        <p className="px-0.5 py-8 text-center font-mono text-[11px] text-text-primary/20">
          No standout performers this week yet.
        </p>
      )}
    </div>
  );
}
