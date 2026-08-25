"use client";

import { WeeklyPerformersBento } from "./weekly-performers-bento";
import { LeagueFilter, ScopeNote } from "@/components/ui/league-filter";
import { useLeagueScope } from "@/lib/home/league-scope";
import { DUMMY_PERFORMERS } from "@/lib/home/dummy-performers";
import { leagueMeta } from "@/lib/constants/leagues";

/**
 * "This Week's Top Performers" with a top-5-league filter.
 *
 * "Best this week" is a superlative that only resolves inside one league, so
 * this section is comparative within a closed set and carries a filter. It's
 * the full-width section on the page, so it uses the pills variant (full league
 * names + 24×24 crests via `showLogo`) where the half-width sections use the
 * compact code rail — same control, same shared scope, sized to the space it
 * sits in.
 *
 * The route's own league (PL or La Liga today) has its carousel built
 * server-side and passed in as `liveSlot` (keeps the real data fetch +
 * <Shareable> export path on the server) — picking a *different* live league
 * navigates there via `useLeagueScope`, so `liveSlot` is always already the
 * right one by the time `isLive` is true. The remaining top-5 leagues render
 * the "1a" bento layout from the Top Performers design doc — one feature card
 * (the shooter) anchoring two wide cards and two square cards, so all five
 * sample awards sit in view with no carousel/scroll — until their real
 * gameweek data is ingested. The header flags those as "Sample data" and the
 * cards are made inert (no dead player links).
 */

interface Props {
  /** Server-rendered carousel for this route's own competition (or null when
   *  there are no gameweek leaders yet). */
  liveSlot: React.ReactNode;
  /** "6 – 13 Apr"-style window label for this route's gameweek. */
  gameweekLabel: string | null;
}

export function WeeklyPerformers({ liveSlot, gameweekLabel }: Props) {
  const { league, setLeague } = useLeagueScope();
  const isLive = leagueMeta(league).live;
  const dummyCards = DUMMY_PERFORMERS[league] ?? [];

  return (
    <div>
      {/* Section header — title + (PL) gameweek window / (others) sample marker */}
      <div className="flex items-baseline justify-between gap-3 mb-3 px-0.5">
        <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25">
          This Week&apos;s Top Performers
        </p>
        <ScopeNote league={league} liveLabel={gameweekLabel} />
      </div>

      {/* League filter — scrolls horizontally on mobile, matching the carousel */}
      <LeagueFilter
        value={league}
        onChange={setLeague}
        label="Filter top performers by league"
        className="mb-4"
        showLogo
      />

      {/* Content — this route's live carousel, or sample cards for the
          selected placeholder league */}
      {isLive ? (
        liveSlot ?? (
          <p className="px-0.5 py-8 text-center font-mono text-[11px] text-text-primary/20">
            No standout performers this week yet.
          </p>
        )
      ) : (
        // key={league} remounts the grid so nothing carries stale state across
        // a league switch. No [&_a]:pointer-events-none needed here — the
        // bento cards render plain divs, not player links, unlike <StatCard>.
        <div key={league}>
          <WeeklyPerformersBento cards={dummyCards} />
        </div>
      )}
    </div>
  );
}
