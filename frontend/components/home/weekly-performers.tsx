"use client";

import { LeagueBadge } from "@/components/home/league-badge";
import { LeagueTick, LeagueRule, ScopeNote } from "@/components/home/league-accent";

/**
 * "This Week's Top Performers".
 *
 * "Best this week" is a superlative that only resolves inside one league, so
 * this section is comparative within a closed set: it shows one league's
 * gameweek, named by the <LeagueBadge> in its header. Which league is chosen
 * by the hub's one league switcher (components/home/league-switcher.tsx on
 * desktop, components/layout/mobile-league-pill.tsx on phones) -- this
 * section used to carry its own filter, one of six that all did the same
 * thing.
 *
 * There is exactly one content path: the route's own gameweek carousel, built
 * server-side and passed in as `liveSlot` (which keeps the data fetch and the
 * <Shareable> export on the server). Switching league navigates to that
 * league's route, so `liveSlot` is always already the right one.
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
  return (
    <div>
      {/* Section header - title, gameweek window, league. Wraps onto a second
          line on narrow phones rather than squeezing the title. */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1.5 mb-3 px-0.5">
        <p className="flex items-center gap-2 font-mono text-[14px] uppercase tracking-[2.5px] text-text-primary/25">
          <LeagueTick />
          This Week&apos;s Top Performers
        </p>
        <div className="flex items-baseline gap-3">
          <ScopeNote liveLabel={gameweekLabel} />
          <LeagueBadge className="self-center" />
        </div>
      </div>
      <LeagueRule className="mb-4" />

      {liveSlot ?? (
        <p className="px-0.5 py-8 text-center font-mono text-[11px] text-text-primary/20">
          No standout performers this week yet.
        </p>
      )}
    </div>
  );
}
