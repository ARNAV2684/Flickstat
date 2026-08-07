"use client";

import { useState } from "react";
import { LEAGUES, DEFAULT_LEAGUE, type LeagueId } from "@/lib/constants/leagues";
import { StatCarousel } from "./stat-carousel";
import { StatCard } from "./stat-card";
import { RippleButton } from "@/components/ui/ripple-button";
import { DUMMY_PERFORMERS } from "@/lib/home/dummy-performers";

/**
 * "This Week's Top Performers" with a top-5-league filter.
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
  const [league, setLeague] = useState<LeagueId>(DEFAULT_LEAGUE);
  const isPL = league === "premier-league";
  const dummyCards = DUMMY_PERFORMERS[league] ?? [];

  return (
    <div>
      {/* Section header — title + (PL) gameweek window / (others) sample marker */}
      <div className="flex items-baseline justify-between mb-3 px-0.5">
        <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25">
          This Week&apos;s Top Performers
        </p>
        {isPL ? (
          gameweekLabel && (
            <p className="font-mono text-[10px] text-text-primary/20">{gameweekLabel}</p>
          )
        ) : (
          <p className="font-mono text-[10px] text-text-primary/20">Sample data</p>
        )}
      </div>

      {/* League filter — scrolls horizontally on mobile, matching the carousel */}
      <div
        role="group"
        aria-label="Filter top performers by league"
        className="flex gap-1.5 overflow-x-auto hide-scrollbar px-4 -mx-4 md:px-0 md:mx-0 mb-4 pb-0.5"
      >
        {LEAGUES.map((l) => {
          const active = l.id === league;
          return (
            <RippleButton
              key={l.id}
              type="button"
              aria-pressed={active}
              rippleColor={l.accent}
              duration="600ms"
              onClick={() => setLeague(l.id)}
              className={`shrink-0 rounded-full border bg-transparent px-3.5 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                active
                  ? ""
                  : "border-transparent text-text-secondary hover:text-text-primary hover:bg-text-primary/[0.04]"
              }`}
              style={
                active
                  ? {
                      color: l.accent,
                      backgroundColor: `${l.accent}14`,
                      borderColor: `${l.accent}55`,
                    }
                  : undefined
              }
            >
              {l.name}
            </RippleButton>
          );
        })}
      </div>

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
