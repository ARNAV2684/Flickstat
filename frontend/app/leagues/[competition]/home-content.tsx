import {
  getTopScorers,
  getUpcomingFixtures,
  getRecentResults,
  getMatchXgTotals,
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
import Link from "next/link";
import { StatCarousel } from "@/components/home/stat-carousel";
import { StatCard } from "@/components/home/stat-card";
import { WeeklyPerformers } from "@/components/home/weekly-performers";
import {
  BentoGrid,
  FeatureCard,
  WideCard,
  SquareCard,
  type BentoCardData,
} from "@/components/home/weekly-performers-bento";
import { FixturesSection } from "@/components/home/fixtures-section";
import { FeaturedMatch } from "@/components/home/featured-match";
import { SeasonPlayerScatter } from "@/components/home/season-player-scatter";
import { Shareable } from "@/components/ui/shareable";
import { TitleRace } from "@/components/home/title-race";
import { GoldenBootRace } from "@/components/home/golden-boot-race";
import { XgSplits } from "@/components/home/xg-splits";
import { TrendingRail } from "@/components/home/trending-rail";
import { getTrendingRail } from "@/lib/queries/media";
import { LeagueScopeProvider } from "@/lib/home/league-scope";
import { isLeagueId } from "@/lib/constants/leagues";
import type { Competition } from "@/lib/queries/competitions";
import { GradeLeaders } from "@/components/home/grade-leaders";
import { GradeTierList } from "@/components/home/grade-tier-list";
import {
  getGradeLeadersByRole,
  getGradeTiers,
} from "@/lib/queries/grades";

export async function HomeContent({
  competition,
  competitions,
}: {
  competition: Competition;
  /** The whole registry, for the in-page league filter. */
  competitions: Competition[];
}) {
  const code = competition.code;
  // The in-page league filter (lib/home/league-scope.tsx) is seeded from the
  // route's own competition so it never opens mismatched — a slug the filter
  // doesn't know about (e.g. Champions League) falls back to its own default.
  const initialLeague = isLeagueId(competition.slug)
    ? competition.slug
    : undefined;
  const seasonLabel = competition.current_season_label ?? "";
  const scopeLabel = `${competition.name} · ${seasonLabel}`;
  // Grades are keyed on the season START year, and current_season_year is the
  // display season derived in SQL — so Grades follow the season rollover
  // automatically rather than being pinned to a hardcoded year.
  const gradeSeason = competition.current_season_year ?? 0;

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
    trendingMedia,
  ] = await Promise.all([
    getGameweekTopShooter(7, code),
    getGameweekTopCreator(7, code),
    getGameweekTopDribbler(7, code),
    getGameweekTopGoalkeeper(7, code),
    getGameweekTopDefender(7, code),
    getTopScorers(20, code),
    getUpcomingFixtures(5, code),
    getRecentResults(6, code),
    getFeaturedMatchSlug(),
    getSeasonScatter(450, code),
    getLeagueStandings(code),
    getTeamFormTable(code),
    getTeamXgTable(code),
    getTrendingRail(12),
  ]);

  /* ── Flickstat Grades ──────────────────────────────────
     Percentiles are within-position AND within-competition, so these read as
     "best at your role in this league". Hardcoded to EPL 2025/26 because
     that is the only competition-season with radar data — 2026/27 has no
     matches yet, and the other leagues have no matches at all. Both sections
     render nothing when the pool is empty, so this page stays correct on the
     day 26/27 becomes current and the pool is briefly bare. */
  const [gradeLeaders, gradeTiers] = await Promise.all([
    getGradeLeadersByRole(code, gradeSeason, 5),
    getGradeTiers(code, gradeSeason, 12),
  ]);
  const hasGrades = Object.values(gradeLeaders).some((rows) => (rows as unknown[]).length > 0);

  /* ── Stage 2: per-leader viz fetches (skip any missing leader) ── */

  /* These five read raw event data, which spans every season we hold, so they
     take the same competition-season scope the player page now uses. Without
     it a gameweek leader's shot map drew this season's shots on top of last
     season's — and last season has 38x more of them. */
  const leaderScope = competition.current_season_year
    ? {
        competitionCode: code,
        seasonStartYear: competition.current_season_year,
      }
    : null;
  const [
    shooterShots,
    creatorPasses,
    dribblerTouches,
    gkTouches,
    defenderActions,
    featuredMatch,
  ] = await Promise.all([
    gwShooter?.player_id_us && leaderScope
      ? getPlayerShots(gwShooter.player_id_us, leaderScope)
      : Promise.resolve([]),
    gwCreator?.lens_player_id && leaderScope
      ? getPlayerPasses(gwCreator.lens_player_id, leaderScope)
      : Promise.resolve([]),
    gwDribbler?.lens_player_id && leaderScope
      ? getPlayerTouchEvents(gwDribbler.lens_player_id, leaderScope)
      : Promise.resolve([]),
    gwGoalkeeper?.lens_player_id && leaderScope
      ? getPlayerTouchEvents(gwGoalkeeper.lens_player_id, leaderScope)
      : Promise.resolve([]),
    gwDefender?.lens_player_id && leaderScope
      ? getPlayerDefensiveActions(gwDefender.lens_player_id, leaderScope)
      : Promise.resolve([]),
    featuredSlug ? getMatchBySlug(featuredSlug) : Promise.resolve(null),
  ]);

  /* ── Featured match deep data ── */
  const [passNetwork, playerStats, matchShots, resultXg] = await Promise.all([
    featuredMatch?.ws_match_id
      ? getMatchPassNetwork(featuredMatch.ws_match_id)
      : Promise.resolve(null),
    featuredMatch?.ws_match_id
      ? getMatchPlayerStats(featuredMatch.ws_match_id)
      : Promise.resolve([]),
    featuredMatch?.ws_match_id
      ? (featuredMatch.us_match_id
          ? getMatchShots(featuredMatch.us_match_id)
          : Promise.resolve([]))
      : Promise.resolve([]),
    results.length > 0
      ? getMatchXgTotals(results.map((r) => r.lens_match_id))
      : Promise.resolve({}),
  ]);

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

  /* ── Live-league bento slot builder ──
     Wraps a gameweek leader for THIS route's competition in the same player
     <Link> that <StatCard> used to provide internally, around one of the
     three bento card shapes (see components/home/weekly-performers-bento.tsx).
     No <Shareable> here — the bento cards aren't individually exportable,
     unlike the old carousel cards. Used only when every gameweek category has
     a leader — liveSlot below falls back to the old carousel for a
     partial-data gameweek, since the bento's fixed 5-slot grid has nowhere
     graceful to put a gap. */
  const liveExportContext = gameweekLabel ? (
    <>
      <span>{gameweekLabel}</span>
      <span>&middot;</span>
      <span>Top Performer</span>
    </>
  ) : undefined;

  function liveSlotCard(shape: "feature" | "wide" | "square", card: BentoCardData) {
    const slug = card.player.normalized_name?.replace(/ /g, "-") ?? "";
    const content =
      shape === "feature" ? (
        <FeatureCard card={card} />
      ) : shape === "wide" ? (
        <WideCard card={card} />
      ) : (
        <SquareCard card={card} />
      );
    return (
      <Link href={`/player/${slug}`} className="block h-full">
        {content}
      </Link>
    );
  }

  return (
    <div className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-5 md:py-8">
      {/* ── Hero ── */}
      <div className="text-center mb-6 md:mb-10">
        <h1 className="text-[22px] md:text-[28px] font-black tracking-tight mb-0.5">
          <span className="text-accent">flick</span>
          <span className="text-text-primary/90">stat</span>
        </h1>
        <p className="text-[12px] md:text-[13px] text-text-primary/30 font-medium">
          Stats that hit different.
        </p>
      </div>

      {/* ── League scope ──
          Wraps the whole body so the six "comparative within a closed set"
          sections (Top Performers, Table, Form Guide, Golden Boot, xG, Season
          Scatter) share one league selection — each still renders its own
          filter, but picking a league anywhere moves the page together rather
          than leaving a La Liga table next to a PL form guide.

          The sections OUTSIDE that set — results, fixtures, featured match,
          trending — deliberately ignore it and stay global/all-leagues.
          They're feeds and single items, not rankings within a closed set. */}
      <LeagueScopeProvider
        competitions={competitions}
        initialLeague={initialLeague}
      >
      <div className="space-y-8 md:space-y-10">
        {/* 1 ── Gameweek Leader Cards — league-filterable (PL and La Liga are
            live; the remaining top-5 leagues show sample cards until their
            data lands). This route's own bento grid is built here
            (server-side) and handed to the client filter as `liveSlot`. A
            gameweek with every category filled gets the same "1a" bento
            layout the sample leagues use; a partial gameweek (some category
            has no leader yet) falls back to the old scrollable carousel,
            since the bento's fixed 5-slot grid has no graceful way to leave
            one slot empty. ── */}
        <WeeklyPerformers
          gameweekLabel={gameweekLabel}
          liveSlot={
            gwShooter && gwCreator && gwDribbler && gwGoalkeeper && gwDefender ? (
              <BentoGrid
                feature={liveSlotCard("feature", {
                  variant: "golden-boot",
                  player: gwShooter,
                  viz: { shots: gwShooterShots },
                })}
                wide1={liveSlotCard("wide", {
                  variant: "creative-king",
                  player: gwCreator,
                  viz: { keyPasses: gwKeyPasses },
                })}
                sq1={liveSlotCard("square", {
                  variant: "dribble-king",
                  player: gwDribbler,
                  viz: { takeOns: gwTakeOns },
                })}
                sq2={liveSlotCard("square", {
                  variant: "save-king",
                  player: gwGoalkeeper,
                  viz: { saves: gwSaves },
                })}
                wide2={liveSlotCard("wide", {
                  variant: "defensive-workhorse",
                  player: gwDefender,
                  viz: { defensiveActions: gwDefensiveActions },
                })}
              />
            ) : gwShooter || gwCreator || gwDribbler || gwGoalkeeper || gwDefender ? (
              <StatCarousel>
            {[
              gwShooter && (
                <Shareable
                  key="gb"
                  filename={`flickstat-attacking-king-${gwShooter.normalized_name?.replace(/ /g, "-") ?? "player"}`}
                  shareTitle={`Attacking King · ${gwShooter.name} — FlickStat`}
                  exportContext={liveExportContext}
                >
                  <StatCard variant="golden-boot" player={gwShooter} viz={{ shots: gwShooterShots }} />
                </Shareable>
              ),
              gwCreator && (
                <Shareable
                  key="ck"
                  filename={`flickstat-creative-king-${gwCreator.normalized_name?.replace(/ /g, "-") ?? "player"}`}
                  shareTitle={`Creative King · ${gwCreator.name} — FlickStat`}
                  exportContext={liveExportContext}
                >
                  <StatCard variant="creative-king" player={gwCreator} viz={{ keyPasses: gwKeyPasses }} />
                </Shareable>
              ),
              gwDribbler && (
                <Shareable
                  key="dk"
                  filename={`flickstat-dribble-king-${gwDribbler.normalized_name?.replace(/ /g, "-") ?? "player"}`}
                  shareTitle={`Dribble King · ${gwDribbler.name} — FlickStat`}
                  exportContext={liveExportContext}
                >
                  <StatCard variant="dribble-king" player={gwDribbler} viz={{ takeOns: gwTakeOns }} />
                </Shareable>
              ),
              gwGoalkeeper && (
                <Shareable
                  key="sk"
                  filename={`flickstat-save-king-${gwGoalkeeper.normalized_name?.replace(/ /g, "-") ?? "player"}`}
                  shareTitle={`Save King · ${gwGoalkeeper.name} — FlickStat`}
                  exportContext={liveExportContext}
                >
                  <StatCard variant="save-king" player={gwGoalkeeper} viz={{ saves: gwSaves }} />
                </Shareable>
              ),
              gwDefender && (
                <Shareable
                  key="dw"
                  filename={`flickstat-defensive-king-${gwDefender.normalized_name?.replace(/ /g, "-") ?? "player"}`}
                  shareTitle={`Defensive King · ${gwDefender.name} — FlickStat`}
                  exportContext={liveExportContext}
                >
                  <StatCard variant="defensive-workhorse" player={gwDefender} viz={{ defensiveActions: gwDefensiveActions }} />
                </Shareable>
              ),
            ].filter(Boolean) as React.ReactElement[]}
              </StatCarousel>
            ) : null
          }
        />

        {/* 2+3 ── Results + what's next (one full-width Matchweek panel) ── */}
        <FixturesSection
          upcoming={upcoming}
          results={results}
          formTable={formTable}
          xgByMatch={resultXg}
          competitionName={competition.name}
          seasonLabel={seasonLabel}
        />

        {/* 4 ── Table (standings + last-5 form, merged into one wide table) ──
            Full-bleed rather than half a 2-col grid: the Form column needs the
            room, and there is no longer a second table to pair it with. */}
        {standings.length > 0 && (
          <TitleRace standings={standings} formTable={formTable} />
        )}

        {/* 5 ── Flickstat Grades: role leaderboard + season tiers ──
            Placed after the table because both are season-long verdicts
            rather than this-week news, and they answer the question the
            table raises: the standings say which teams are best, these say
            which players are.

            The tier list is wrapped in <Shareable> and the leaderboard is
            not. The tier list is a single self-contained artefact — a
            picture of the season — which is exactly what gets screenshotted.
            The leaderboard's meaning depends on which role tab is open, and
            an exported PNG can't carry that control the way the scatter's
            axis toggles ride along inside its own frame. */}
        {hasGrades && (
          <>
            <GradeLeaders
              leaders={gradeLeaders}
              scopeLabel={scopeLabel}
            />

            <Shareable
              filename="flickstat-season-tiers"
              shareTitle="Season Tiers — FlickStat"
              exportContext={
                <>
                  <span>Flickstat Grades</span>
                  <span>·</span>
                  <span>{`${competition.name} ${seasonLabel}`}</span>
                </>
              }
            >
              <GradeTierList
                tiers={gradeTiers}
                scopeLabel={scopeLabel}
              />
            </Shareable>
          </>
        )}

        {/* 6+7 ── Golden Boot, then xG Performance — both full width now ──
            These used to share a 2-col grid, but xG Performance is a ten-column
            sortable table and needs the room the way the Table above it does.
            Golden Boot's leader panel is already a horizontal hero, so it reads
            fine unstacked; the pair stays a "who's best" run, just vertically. */}
        <div className="space-y-8">
          <GoldenBootRace scorers={scorers} />
          {xgTable.length > 0 && <XgSplits xgTable={xgTable} />}
        </div>

        {/* 8 ── Season Player Comparison (constrained width on desktop) ──
            Wrapped in Shareable — the scatter has X/Y axis toggles + per-90
            filter, and html-to-image captures whatever the user currently has
            selected. The competition is no longer fixed (the scatter carries a
            league filter now), so the export context stays season-only — the
            captured image includes the league filter itself, which shows the
            selected league. */}
        {seasonScatter.length > 0 && (
          <div className="lg:max-w-3xl lg:mx-auto">
            <Shareable
              filename="flickstat-season-player-comparison"
              shareTitle="Season Player Comparison — FlickStat"
              exportContext={
                <>
                  <span>Season Player Comparison</span>
                  <span>·</span>
                  <span>{seasonLabel}</span>
                </>
              }
            >
              <SeasonPlayerScatter players={seasonScatter} />
            </Shareable>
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

        {/* 10 ── Trending This Week (closing rail) ──
            Constrained to lg:max-w-3xl to match the Scatter + Featured
            Match sections above it, so the bottom-of-page rhythm reads
            as a single column of focused content rather than a wide
            rail dropped under two narrow blocks. */}
        {trendingMedia.length > 0 && (
          <div className="lg:max-w-3xl lg:mx-auto">
            <TrendingRail media={trendingMedia} />
          </div>
        )}
      </div>
      </LeagueScopeProvider>
    </div>
  );
}
