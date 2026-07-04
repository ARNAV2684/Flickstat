import { getWcGroupsWithStandings } from "@/lib/queries/wc/groups";
import { getWcBracketPreview } from "@/lib/queries/wc/matches";
import {
  getWcUpcomingFixtures,
  getWcRecentResults,
  getWcTopScorers,
  getWcLegends,
  getWcMatchdayHeroes,
  getWcFeaturedMatch,
} from "@/lib/queries/wc/landing";
import { getWcHeroTicker } from "@/lib/queries/wc/hero-ticker";
import { WcShell } from "@/components/world-cup/wc-shell";
import { WcFeaturedMatch } from "@/components/world-cup/wc-featured-match";
import { WcHero } from "@/components/world-cup/wc-hero";
import { GroupsGrid } from "@/components/world-cup/groups-grid";
import { BracketTeaser } from "@/components/world-cup/bracket-teaser";
import { WcMatchdayHeroes } from "@/components/world-cup/wc-matchday-heroes";
import { WcStandoutGrades } from "@/components/world-cup/wc-standout-grades";
import { WcFixturesStrip } from "@/components/world-cup/wc-fixtures-strip";
import { WcTopScorers } from "@/components/world-cup/wc-top-scorers";
import { WcLastDance } from "@/components/world-cup/wc-last-dance";
import { TrendingRail } from "@/components/home/trending-rail";
import { getWcTrendingRail } from "@/lib/queries/wc/media";
import { resolveFixtureTeams } from "@/lib/wc/bracket/tournament";

/**
 * World Cup 2026 tournament hub — the Flickstat homepage while the EPL is in
 * cold storage. Ordered by what a returning visitor wants first: the live
 * score (featured match + predict bar), then tournament top performers, then
 * upcoming fixtures + recent results, trending highlights, The Last Dance
 * (household-name legends), the golden boot, the 12 groups, and the bracket.
 *
 * Data is anon-read + cached (cacheTag "wc"). Sections gated on match data
 * (results, top scorers, Matchday Heroes) render nothing pre-kickoff and fill
 * in automatically once the live pipeline posts `{tags:["wc"]}`.
 */
export async function WcHubContent() {
  const [
    groups,
    bracket,
    upcoming,
    results,
    scorers,
    legends,
    heroes,
    featured,
    trending,
    ticker,
  ] = await Promise.all([
    getWcGroupsWithStandings(),
    getWcBracketPreview(),
    getWcUpcomingFixtures(10),
    getWcRecentResults(6),
    getWcTopScorers(10),
    getWcLegends(8),
    getWcMatchdayHeroes(),
    getWcFeaturedMatch(),
    getWcTrendingRail(12),
    getWcHeroTicker(),
  ]);

  return (
    <WcShell>
      <WcHero ticker={ticker} />
      <div className="space-y-10 md:space-y-14">
        {/* 1 — the live score (or last result / next kickoff) + predict bar. */}
        <WcFeaturedMatch featured={featured} />
        {/* 2 — top performers (last-3-match form, not career totals), right
            under the live score (fills in once matches finish; renders null
            pre-data). */}
        <WcMatchdayHeroes heroes={heroes} />
        {/* 3 — what's next + what just happened. Resolve knockout slot labels
            ("Winner Group E") to the qualified nations so R32 fixtures show real
            names + flags, same as the bracket. */}
        <WcFixturesStrip
          upcoming={resolveFixtureTeams(upcoming, groups)}
          results={resolveFixtureTeams(results, groups)}
        />
        {/* 4 — golden boot right under the fixtures/results catch-up.
            Empty pre-kickoff (renders null). */}
        <WcTopScorers scorers={scorers} />
        {/* 4.5 — Flickstat Grades standout leaderboards, below fixtures/results
            AND golden boot (renders null pre-data). */}
        <WcStandoutGrades />
        {/* 5 — the household names chasing one final World Cup. */}
        <WcLastDance legends={legends} />
        {/* 6 — trending highlights: see the score/scorers above, watch the
            goals here. */}
        {trending.length > 0 && (
          <div className="lg:max-w-3xl lg:mx-auto w-full">
            <TrendingRail media={trending} />
          </div>
        )}
        <GroupsGrid groups={groups} />
        <BracketTeaser matches={bracket} />
      </div>
    </WcShell>
  );
}
