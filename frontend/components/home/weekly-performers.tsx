"use client";

import { StatCarousel } from "./stat-carousel";
import { StatCard } from "./stat-card";
import { LeagueFilter, ScopeNote } from "@/components/ui/league-filter";
import { useLeagueScope } from "@/lib/home/league-scope";
import { DUMMY_PERFORMERS } from "@/lib/home/dummy-performers";

/**
 * "This Week's Top Performers" with a top-5-league filter.
 *
 * "Best this week" is a superlative that only resolves inside one league, so
 * this section is comparative within a closed set and carries a filter. It's
 * the full-width section on the page, so it uses the pills variant (full league
 * names) where the half-width sections use the compact code rail — same
 * control, same shared scope, sized to the space it sits in.
 *
 * Premier League is the only league with live data, so its carousel is built
 * server-side and passed in as `plSlot` (keeps the real data fetch + <Shareable>
 * export path on the server). The other four leagues render sample cards from
 * DUMMY_PERFORMERS until their real gameweek data is ingested — the header flags
 * those as "Sample data" and the cards are made inert (no dead player links).
 */

interface Props {
  /** Server-rendered PL carousel (or null when there are no PL leaders yet). */
  plSlot: React.ReactNode;
  /** "6 – 13 Apr"-style window label for the PL gameweek. */
  gameweekLabel: string | null;
}

export function WeeklyPerformers({ plSlot, gameweekLabel }: Props) {
  const { league, setLeague } = useLeagueScope();
  const isPL = league === "premier-league";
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
      />

      {/* Content — live PL carousel or sample cards for the selected league */}
      {isPL ? (
        plSlot ?? (
          <p className="px-0.5 py-8 text-center font-mono text-[11px] text-text-primary/20">
            No standout performers this week yet.
          </p>
        )
      ) : (
        // key={league} remounts the carousel so its active-slide/scroll state
        // resets cleanly when switching leagues. [&_a]:pointer-events-none keeps
        // the sample cards inert — they have no real player page to link to.
        <StatCarousel key={league}>
          {dummyCards.map((c, i) => (
            <div key={i} className="[&_a]:pointer-events-none">
              <StatCard variant={c.variant} player={c.player} viz={c.viz} />
            </div>
          ))}
        </StatCarousel>
      )}
    </div>
  );
}
