import {
  getTopScorers,
  getUpcomingFixtures,
  getRecentResults,
  getFeaturedMatchSlug,
  getSeasonScatter,
  getGameweekTopShooter,
  getGameweekTopCreator,
  getGameweekTopDribbler,
  getGameweekTopGoalkeeper,
  getGameweekTopDefender,
} from "@/lib/queries/landing";
import {
  getPlayerShots,
  getPlayerPasses,
  getPlayerTouchEvents,
  getPlayerDefensiveActions,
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
import { FixturesSection } from "@/components/home/fixtures-section";
import { FeaturedMatch } from "@/components/home/featured-match";
import { SeasonPlayerScatter } from "@/components/home/season-player-scatter";
import { TitleRace } from "@/components/home/title-race";
import { GoldenBootRace } from "@/components/home/golden-boot-race";
import { FormTable } from "@/components/home/form-table";
import { XgSplits } from "@/components/home/xg-splits";

export async function HomeContent() {
  /* ── Stage 1: parallel data fetch ──────────────────────
     Five gameweek leaders (one per card) + the landing-page sections.
  */
  const [
    gwShooter,
    gwCreator,
    gwDribbler,
    gwGoalkeeper,
    gwDefender,
    scorers,
    upcoming,
    results,
    featuredSlug,
    seasonScatter,
    standings,
    formTable,
    xgTable,
  ] = await Promise.all([
    getGameweekTopShooter(),
    getGameweekTopCreator(),
    getGameweekTopDribbler(),
    getGameweekTopGoalkeeper(),
    getGameweekTopDefender(),
    getTopScorers(20),
    getUpcomingFixtures(5),
    getRecentResults(6),
    getFeaturedMatchSlug(),
    getSeasonScatter(450),
    getLeagueStandings(),
    getTeamFormTable(),
    getTeamXgTable(),
  ]);

  /* ── Stage 2: per-leader viz fetches (skip any missing leader) ── */
  const [
    shooterShots,
    creatorPasses,
    dribblerTouches,
    gkTouches,
    defenderActions,
    featuredMatch,
  ] = await Promise.all([
    gwShooter?.player_id_us
      ? getPlayerShots(gwShooter.player_id_us)
      : Promise.resolve([]),
    gwCreator?.lens_player_id
      ? getPlayerPasses(gwCreator.lens_player_id)
      : Promise.resolve([]),
    gwDribbler?.lens_player_id
      ? getPlayerTouchEvents(gwDribbler.lens_player_id)
      : Promise.resolve([]),
    gwGoalkeeper?.lens_player_id
      ? getPlayerTouchEvents(gwGoalkeeper.lens_player_id)
      : Promise.resolve([]),
    gwDefender?.lens_player_id
      ? getPlayerDefensiveActions(gwDefender.lens_player_id)
      : Promise.resolve([]),
    featuredSlug ? getMatchBySlug(featuredSlug) : Promise.resolve(null),
  ]);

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

  /* ── Scope each card's viz to events inside the gameweek window ──
     Shots, passes and defensive actions carry match_date from their RPCs,
     so we filter by window_start/window_end. Touch events don't have
     match_date yet, so dribbles/saves show season-wide (fine for a thumb).
  */
  const inWindow = (
    leader: { window_start: string; window_end: string } | null,
    matchDate: string,
  ) => leader != null && matchDate >= leader.window_start && matchDate <= leader.window_end;

  const gwShooterShots = gwShooter
    ? shooterShots.filter((s) => inWindow(gwShooter, s.match_date))
    : [];

  const gwKeyPasses = gwCreator
    ? creatorPasses.filter(
        (p) => p.is_key_pass && inWindow(gwCreator, p.match_date),
      )
    : [];

  const gwTakeOns = gwDribbler
    ? dribblerTouches.filter(
        (t) =>
          t.event_type === "TakeOn" &&
          t.outcome === "Successful" &&
          inWindow(gwDribbler, t.match_date ?? ""),
      )
    : [];

  const gwSaves = gwGoalkeeper
    ? gkTouches.filter(
        (t) =>
          t.event_type === "Save" &&
          inWindow(gwGoalkeeper, t.match_date ?? ""),
      )
    : [];

  const gwDefensiveActions = gwDefender
    ? defenderActions.filter((a) => inWindow(gwDefender, a.match_date))
    : [];

  /* ── Gameweek window label for the section header ── */
  const anyLeader = gwShooter ?? gwCreator ?? gwDribbler ?? gwGoalkeeper ?? gwDefender;
  const gameweekLabel = anyLeader
    ? (() => {
        const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
        const s = new Date(anyLeader.window_start + "T00:00:00");
        const e = new Date(anyLeader.window_end + "T00:00:00");
        const sMonth = months[s.getMonth()];
        const eMonth = months[e.getMonth()];
        // "6 – 13 Apr" when same month; "30 Mar – 6 Apr" otherwise
        return sMonth === eMonth
          ? `${s.getDate()} – ${e.getDate()} ${eMonth}`
          : `${s.getDate()} ${sMonth} – ${e.getDate()} ${eMonth}`;
      })()
    : null;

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
        {/* 1 ── Gameweek Leader Cards ── */}
        {(gwShooter || gwCreator || gwDribbler || gwGoalkeeper || gwDefender) && (
          <div>
            <div className="flex items-baseline justify-between mb-3 px-0.5">
              <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-white/25">
                This Week&apos;s Top Performers
              </p>
              {gameweekLabel && (
                <p className="font-mono text-[10px] text-white/20">
                  {gameweekLabel}
                </p>
              )}
            </div>
            <StatCarousel>
            {[
              gwShooter && (
                <StatCard
                  key="gb"
                  variant="golden-boot"
                  player={gwShooter}
                  viz={{ shots: gwShooterShots }}
                />
              ),
              gwCreator && (
                <StatCard
                  key="ck"
                  variant="creative-king"
                  player={gwCreator}
                  viz={{ keyPasses: gwKeyPasses }}
                />
              ),
              gwDribbler && (
                <StatCard
                  key="dk"
                  variant="dribble-king"
                  player={gwDribbler}
                  viz={{ takeOns: gwTakeOns }}
                />
              ),
              gwGoalkeeper && (
                <StatCard
                  key="sk"
                  variant="save-king"
                  player={gwGoalkeeper}
                  viz={{ saves: gwSaves }}
                />
              ),
              gwDefender && (
                <StatCard
                  key="dw"
                  variant="defensive-workhorse"
                  player={gwDefender}
                  viz={{ defensiveActions: gwDefensiveActions }}
                />
              ),
            ].filter(Boolean) as React.ReactElement[]}
            </StatCarousel>
          </div>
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
