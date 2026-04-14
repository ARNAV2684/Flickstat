import {
  getTopScorers,
  getTopCreators,
  getTopDribblers,
  getTopDefensiveWorkhorses,
  getShotsForPlayers,
  getUpcomingFixtures,
  getRecentResults,
  getFeaturedMatchSlug,
  getSeasonScatter,
} from "@/lib/queries/landing";
import {
  getPlayerPasses,
  getPlayerTouchEvents,
  getPlayerDefensiveActions,
  getPlayerRadar,
} from "@/lib/queries/player";
import {
  getMatchBySlug,
  getMatchPassNetwork,
  getMatchPlayerStats,
  getMatchShots,
} from "@/lib/queries/match";
import {
  getLeagueStandings,
  getTeamFormTable,
  getTeamXgTable,
} from "@/lib/queries/team";
import { StatCarousel } from "@/components/home/stat-carousel";
import { StatCard } from "@/components/home/stat-card";
import type {
  PlayerWithStats,
  TopDribbler,
  TopDefensiveWorkhorse,
} from "@/types/player";
import { FixturesSection } from "@/components/home/fixtures-section";
import { FeaturedMatch } from "@/components/home/featured-match";
import { SeasonPlayerScatter } from "@/components/home/season-player-scatter";
import { TitleRace } from "@/components/home/title-race";
import { GoldenBootRace } from "@/components/home/golden-boot-race";
import { FormTable } from "@/components/home/form-table";
import { XgSplits } from "@/components/home/xg-splits";
import { selectForWeek } from "@/lib/utils/card-rotation";

export async function HomeContent() {
  /* ── Stage 1: parallel data fetch (landing RPCs) ──────────────────────
     Each RPC returns a pool of ~5 candidates. The weekly rotation helper
     picks one per variant, so over time we cycle through all of them.
  */
  const [
    scorers,
    creators,
    dribblers,
    defenders,
    upcoming,
    results,
    featuredSlug,
    seasonScatter,
    standings,
    formTable,
    xgTable,
  ] = await Promise.all([
    getTopScorers(20),
    getTopCreators(5),
    getTopDribblers(5),
    getTopDefensiveWorkhorses(5),
    getUpcomingFixtures(5),
    getRecentResults(6),
    getFeaturedMatchSlug(),
    getSeasonScatter(450),
    getLeagueStandings(),
    getTeamFormTable(),
    getTeamXgTable(),
  ]);

  /* ── Weekly picks — staggered so cards don't all flip on the same week ── *
     Week number is hardcoded and baked in at build/cache time. Updates every
     Monday when the scraper runs and triggers a new Vercel deploy.          */
  const weekSeed = 15; // ISO week 15 — bump on Monday or auto-set by deploy
  const used = new Set<string>();
  const pickFor = <T extends { lens_player_id: string }>(
    variant: Parameters<typeof selectForWeek<T>>[0],
    pool: T[],
  ): T | null => {
    const chosen = selectForWeek(variant, pool, { weekSeed, exclude: used });
    if (chosen) used.add(chosen.lens_player_id);
    return chosen;
  };

  const topScorer = pickFor<PlayerWithStats>("golden-boot", scorers);
  const topCreator = pickFor<PlayerWithStats>("creative-king", creators);
  const topDribbler = pickFor<TopDribbler>("dribble-king", dribblers);
  const topDefender = pickFor<TopDefensiveWorkhorse>("defensive-workhorse", defenders);

  /* ── "Most Complete" — need radar data for top candidates to rank them ── */
  const completeCandidates = scorers
    .filter((p) => !used.has(p.lens_player_id))
    .slice(0, 8);

  /* ── Stage 2: parallel viz fetches + radar for completeness candidates ── */
  const [
    scorerShots,
    creatorPasses,
    dribblerTouches,
    candidateRadars,
    defenderActions,
    featuredMatch,
  ] = await Promise.all([
    topScorer?.player_id_us
      ? getShotsForPlayers([topScorer.player_id_us])
      : Promise.resolve([]),
    topCreator?.lens_player_id
      ? getPlayerPasses(topCreator.lens_player_id)
      : Promise.resolve([]),
    topDribbler?.lens_player_id
      ? getPlayerTouchEvents(topDribbler.lens_player_id)
      : Promise.resolve([]),
    Promise.all(
      completeCandidates.map((c) => getPlayerRadar(c.lens_player_id)),
    ),
    topDefender?.lens_player_id
      ? getPlayerDefensiveActions(topDefender.lens_player_id)
      : Promise.resolve([]),
    featuredSlug ? getMatchBySlug(featuredSlug) : Promise.resolve(null),
  ]);

  /* ── Rank candidates by "completeness" = avg percentile across full profile ── */
  const FULL_KEYS = [
    "goals", "assists", "key_passes", "prog_passes",
    "shots", "tackles", "interceptions", "recoveries",
  ];
  const withCompleteness = completeCandidates
    .map((p, i) => {
      const radar = candidateRadars[i];
      if (!radar?.percentiles) return { player: p, score: 0, radar };
      const vals = FULL_KEYS.map((k) => radar.percentiles[k] ?? 0);
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      return { player: p, score: avg, radar };
    })
    .sort((a, b) => b.score - a.score);

  const completePool = withCompleteness.map((w) => w.player);
  const mostComplete = pickFor<PlayerWithStats>("most-complete", completePool);
  const mostCompleteRadar = mostComplete
    ? withCompleteness.find(
        (w) => w.player.lens_player_id === mostComplete.lens_player_id,
      )?.radar ?? null
    : null;

  /* ── Featured match deep data ── */
  const [passNetwork, playerStats, matchShots] = featuredMatch?.ws_match_id
    ? await Promise.all([
        getMatchPassNetwork(featuredMatch.ws_match_id),
        getMatchPlayerStats(featuredMatch.ws_match_id),
        featuredMatch.us_match_id
          ? getMatchShots(featuredMatch.us_match_id)
          : Promise.resolve([]),
      ])
    : [null, [], []];

  /* ── Pre-filter viz payloads ──
     Each thumbnail expects already-scoped data, so we do the slicing here
     on the server rather than inside the component tree.
  */
  const keyPasses = creatorPasses.filter(
    (p) => p.is_key_pass && p.outcome === "Successful",
  );
  const takeOns = dribblerTouches.filter((t) => t.event_type === "TakeOn");

  return (
    <div className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-5 md:py-8">
      {/* ── Hero ── */}
      <div className="text-center mb-6 md:mb-10">
        <h1 className="text-[22px] md:text-[28px] font-black tracking-tight mb-0.5">
          <span className="text-accent">flick</span>
          <span className="text-white/90">stat</span>
        </h1>
        <p className="text-[12px] md:text-[13px] text-white/30 font-medium">
          Stats that hit different.
        </p>
      </div>

      <div className="space-y-8 md:space-y-10">
        {/* 1 ── Stat Carousel ── */}
        {topScorer && (
          <StatCarousel>
            {[
              topScorer && (
                <StatCard
                  key="gb"
                  variant="golden-boot"
                  player={topScorer}
                  rank={1}
                  viz={{ shots: scorerShots }}
                />
              ),
              topCreator && (
                <StatCard
                  key="ck"
                  variant="creative-king"
                  player={topCreator}
                  rank={1}
                  viz={{ keyPasses }}
                />
              ),
              topDribbler && (
                <StatCard
                  key="dk"
                  variant="dribble-king"
                  player={topDribbler}
                  rank={1}
                  viz={{ takeOns }}
                />
              ),
              mostComplete && (
                <StatCard
                  key="mc"
                  variant="most-complete"
                  player={mostComplete}
                  rank={1}
                  viz={{ radarData: mostCompleteRadar }}
                />
              ),
              topDefender && (
                <StatCard
                  key="dw"
                  variant="defensive-workhorse"
                  player={topDefender}
                  rank={1}
                  viz={{ defensiveActions: defenderActions }}
                />
              ),
            ].filter(Boolean) as React.ReactElement[]}
          </StatCarousel>
        )}

        {/* 2+3 ── Recent Results + Upcoming Fixtures (same component, symmetric) ── */}
        <div className="lg:grid lg:grid-cols-2 lg:gap-6 space-y-8 lg:space-y-0">
          <FixturesSection upcoming={[]} results={results} />
          <FixturesSection upcoming={upcoming} results={[]} />
        </div>

        {/* 4+5 ── Title Race + Form Guide (both team tables, symmetric) ── */}
        <div className="lg:grid lg:grid-cols-2 lg:gap-6 space-y-8 lg:space-y-0">
          {standings.length > 0 && <TitleRace standings={standings} />}
          {formTable.length > 0 && <FormTable formTable={formTable} />}
        </div>

        {/* 6+7 ── Golden Boot + xG Performance (both leaderboards, symmetric) ── */}
        <div className="lg:grid lg:grid-cols-2 lg:gap-6 space-y-8 lg:space-y-0">
          <GoldenBootRace scorers={scorers} />
          {xgTable.length > 0 && <XgSplits xgTable={xgTable} />}
        </div>

        {/* 8 ── Season Player Comparison (constrained width on desktop) ── */}
        {seasonScatter.length > 0 && (
          <div className="lg:max-w-3xl lg:mx-auto">
            <SeasonPlayerScatter players={seasonScatter} />
          </div>
        )}

        {/* 9 ── Featured Match In-Depth (constrained width on desktop) ── */}
        {featuredMatch && (
          <div className="lg:max-w-3xl lg:mx-auto">
            <FeaturedMatch
              match={featuredMatch}
              passNetwork={passNetwork}
              playerStats={playerStats}
              shots={matchShots}
            />
          </div>
        )}
      </div>
    </div>
  );
}
