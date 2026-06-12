import { getWcGroupsWithStandings } from "@/lib/queries/wc/groups";
import { getWcBracketPreview } from "@/lib/queries/wc/matches";
import {
  getWcUpcomingFixtures,
  getWcRecentResults,
  getWcTopScorers,
  getWcYoungPlayers,
  getWcStarPlayers,
  getWcMatchdayHeroes,
  getWcFeaturedMatch,
} from "@/lib/queries/wc/landing";
import { WcShell } from "@/components/world-cup/wc-shell";
import { WcFeaturedMatch } from "@/components/world-cup/wc-featured-match";
import { WcHero } from "@/components/world-cup/wc-hero";
import { GroupsGrid } from "@/components/world-cup/groups-grid";
import { BracketTeaser } from "@/components/world-cup/bracket-teaser";
import { WcMatchdayHeroes } from "@/components/world-cup/wc-matchday-heroes";
import { WcFixturesStrip } from "@/components/world-cup/wc-fixtures-strip";
import { WcTopScorers } from "@/components/world-cup/wc-top-scorers";
import { WcPlayerRail } from "@/components/world-cup/wc-player-rail";
import { TrendingRail } from "@/components/home/trending-rail";
import { getWcTrendingRail } from "@/lib/queries/wc/media";

/**
 * World Cup 2026 tournament hub — the Flickstat homepage while the EPL is in
 * cold storage. A living dashboard: hero countdown, Matchday Heroes (top
 * performers), the closest fixtures + recent results, the 12 groups, the
 * golden-boot / young-guns / star-power leaderboards, the knockout bracket
 * teaser, and a prediction-game sneak peek.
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
    youngPlayers,
    starPlayers,
    heroes,
    featured,
    trending,
  ] = await Promise.all([
    getWcGroupsWithStandings(),
    getWcBracketPreview(),
    getWcUpcomingFixtures(10),
    getWcRecentResults(6),
    getWcTopScorers(10),
    getWcYoungPlayers(10),
    getWcStarPlayers(10),
    getWcMatchdayHeroes(),
    getWcFeaturedMatch(),
    getWcTrendingRail(12),
  ]);

  const nextMatch = upcoming[0] ?? null;

  return (
    <WcShell>
      <WcHero nextKickoff={nextMatch?.kickoff_utc ?? null} />
      <div className="space-y-10 md:space-y-14">
        {/* Live / last / next-kickoff match + predict bar, pinned right below
            the "World Cup 2026" hero. */}
        <WcFeaturedMatch featured={featured} nextMatch={nextMatch} />
        {trending.length > 0 && (
          <div className="lg:max-w-3xl lg:mx-auto w-full">
            <TrendingRail media={trending} />
          </div>
        )}
        <WcMatchdayHeroes heroes={heroes} />
        {/* Data-rich player leaderboards lead the page (both populated pre-
            tournament) so the top reads full; fixtures sit below them. */}
        <section className="lg:grid lg:grid-cols-2 lg:gap-6 space-y-8 lg:space-y-0">
          <WcPlayerRail title="Young Guns to Watch" players={youngPlayers} stat="age" />
          <WcPlayerRail title="Star Power" players={starPlayers} stat="value" />
        </section>
        {/* Golden boot is empty pre-kickoff (renders null) — sits with the
            other leaderboards, full width when it has data. */}
        <WcTopScorers scorers={scorers} />
        <WcFixturesStrip upcoming={upcoming} results={results} />
        <GroupsGrid groups={groups} />
        <BracketTeaser matches={bracket} />
      </div>
    </WcShell>
  );
}
