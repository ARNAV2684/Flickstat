import { Suspense } from "react";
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
import { TopperMostMobile } from "@/components/home/toppermost-mobile";
import {
  TopperMostMobileCard,
  awardName,
} from "@/components/home/toppermost-mobile-card";
import { FixturesSection } from "@/components/home/fixtures-section";
import { FeaturedMatch } from "@/components/home/featured-match";
import { SeasonPlayerScatter } from "@/components/home/season-player-scatter";
import { LeagueHeroFacts, type HeroFact } from "@/components/home/league-hero-facts";
import { Shareable } from "@/components/ui/shareable";
import { TitleRace } from "@/components/home/title-race";
import { GoldenBootRace } from "@/components/home/golden-boot-race";
import { XgSplits } from "@/components/home/xg-splits";
import { TrendingRail } from "@/components/home/trending-rail";
import { getTrendingRail } from "@/lib/queries/media";
import { HubRoute } from "@/lib/home/hub-route";
import { isLeagueId } from "@/lib/constants/leagues";
import { HubHero } from "@/components/home/hub-hero";
import { HubThemeScope } from "@/components/home/hub-backdrop";
import { HubRouteGate, HubPendingVeil } from "@/components/home/hub-route-gate";
import type { Competition } from "@/lib/queries/competitions";
import { GradeLeaders } from "@/components/home/grade-leaders";
import { GradeTierList } from "@/components/home/grade-tier-list";
import {
  getGradeLeadersByRole,
  getGradeTiers,
} from "@/lib/queries/grades";
import {
  WeeklyPerformersSkeleton,
  FixturesSkeleton,
  TableSkeleton,
  GradesSkeleton,
  GoldenBootSkeleton,
  XgSplitsSkeleton,
  ScatterSkeleton,
  FeaturedMatchSkeleton,
  TrendingSkeleton,
} from "./skeletons";

/**
 * Competition hub body.
 *
 * WHY THIS IS SPLIT INTO PER-SECTION COMPONENTS.
 *
 * This used to be one async component that awaited three sequential
 * `Promise.all` stages — ~14 queries, then the per-leader viz fetches that
 * depend on stage 1's leaders, then the featured match's deep data that
 * depends on stage 2's match — before returning a single line of HTML. The
 * page was therefore as slow as the SUM of the three stages' slowest queries,
 * and nothing at all rendered until the last one landed. Switching league went
 * through `router.push`, so the whole thing re-ran and the user watched a
 * spinner.
 *
 * The stages were never a real dependency chain for the PAGE, only within
 * individual sections. The table doesn't need the featured match's pass
 * network. So each section now owns its own fetch and sits behind its own
 * `<Suspense>`: the shell, hero and league switcher paint immediately, and every
 * section streams in as its own data lands. The page's time-to-first-paint
 * stops being the sum of everything and becomes zero; each section's is its
 * own chain, in parallel with the others.
 *
 * Two sections still have internal chains that can't be flattened — Top
 * Performers (leaders -> their viz) and Featured Match (slug -> match -> pass
 * network / stats / shots). Those are genuinely sequential, which is exactly
 * why they get the most carefully shaped skeletons in ./skeletons.tsx: they
 * are the boundaries a user will actually see resolve.
 *
 * DUPLICATE QUERIES ARE FREE. `getTeamFormTable(code)` is called by both the
 * Matchweek panel and the Table. Every query in lib/queries/ is a `"use cache"`
 * function with `cacheLife("max")`, so the second call is a cache read, not a
 * second round trip.
 */

/**
 * One hub section's anchor for keep-position league switches (see
 * `captureAnchor` in lib/home/hub-chrome.tsx). `id` must be the same on every
 * league's page — it is how the La Liga xG table is found from the Premier
 * League one.
 *
 * `empty:hidden`: several sections render nothing on an empty pool (Grades on
 * a bare new season, the Table before a ball is kicked). Without it the empty
 * wrapper would still take a slot in the parent's `space-y`, leaving a double
 * gap where the section used to be. Comments don't count against `:empty`,
 * so React's leftover Suspense markers don't defeat it.
 */
function HubSection({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  return (
    <section data-hub-section={id} className="empty:hidden">
      {children}
    </section>
  );
}

export function HomeContent({
  competition,
  competitions,
}: {
  competition: Competition;
  /** The whole registry, for the hub league switcher. */
  competitions: Competition[];
}) {
  const code = competition.code;
  // The page registers the route's own competition with the root league state
  // (lib/home/hub-route.tsx) so the selection never opens mismatched — a slug
  // the switcher doesn't know about (e.g. Champions League) falls back to its
  // own default.
  const initialLeague = isLeagueId(competition.slug)
    ? competition.slug
    : undefined;
  const seasonLabel = competition.current_season_label ?? "";
  const scopeLabel = `${competition.name} · ${seasonLabel}`;
  // Grades are keyed on the season START year, and current_season_year is the
  // display season derived in SQL — so Grades follow the season rollover
  // automatically rather than being pinned to a hardcoded year.
  const gradeSeason = competition.current_season_year ?? 0;

  return (
    <HubRoute league={initialLeague} competitions={competitions}>
      {/* <HubRoute> wraps the whole page, hero included, because the switcher,
          the glow and the crest all read the league from it. It is a client
          component and every section below is a server component passed
          through it as `children`, so the sections still render on the server
          and stream — being inside a client boundary does not pull them to the
          client.

          The selection itself lives at the ROOT (lib/home/hub-chrome.tsx), not
          here: with cacheComponents on, each league route is its own page
          instance that Next hides rather than unmounts on navigation, so state
          held in the page would be duplicated per league and go stale.
          <HubRoute> registers this page's league with the root and supplies the
          server's answer for first paint.

          <HubThemeScope> carries `.league-<slug>` for everything below. It
          follows the OPTIMISTIC league, so ticks, rules and washes change on
          the click rather than when the next route commits. `themed` is false
          for a competition the switcher doesn't offer (no crest artwork, e.g.
          Champions League), which renders unscoped as it always has. */}
      <HubThemeScope
        themed={initialLeague !== undefined}
        className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 pb-5 md:pb-8"
      >
        {/* ── Switcher + hero ── shared with the loading screen so a slow
            switch never flashes an unthemed hero (components/home/hub-hero.tsx).

            The facts line fills the band's empty lower half the way the World
            Cup hub does: one data-derived fact at a time, rotating. Its own
            Suspense boundary with no fallback — the hero paints immediately
            and the line appears when the numbers land, rather than the
            wordmark waiting on three queries. Gated: the facts are THIS
            route's league, so while a switch away is pending they fade out
            instead of sitting under the next league's colours. */}
        <HubHero
          themed={initialLeague !== undefined}
          facts={
            <HubRouteGate>
              <Suspense key={`herofacts-${code}`} fallback={null}>
                <HeroFactsSection code={code} competitionName={competition.name} />
              </Suspense>
            </HubRouteGate>
          }
        />

        {/* ── League scope ──
            The six "comparative within a closed set" sections (Top Performers,
            Matchweek, Table, Golden Boot, xG, Season Scatter) follow the one
            switcher (above on desktop, the floating pill on phones). Each shows
            a <LeagueBadge> where its own league filter used to be.

            Featured match and trending deliberately ignore it and stay
            global/all-leagues — they're feeds and single items, not rankings
            within a closed set.

            <HubPendingVeil> dims every section while a switch away is pending:
            they still hold this route's league while the theme already shows
            the next one. */}
        <HubPendingVeil>
          <div className="space-y-8 md:space-y-10">
            {/* Every boundary below sits in a <HubSection>: the anchor a
                keep-position league switch restores the reader to (the header
                chip and the mobile pill switch from mid-page, and the reader
                should land on the same section of the new league's page —
                lib/home/hub-chrome.tsx). The skeleton renders inside the same
                wrapper, so the anchor exists before the data does.

                1 ── Gameweek Leader Cards ──
                The `key` on each league-scoped boundary below is now
                belt-and-braces rather than load-bearing. It was added when one
                page instance served every league, to force a fresh skeleton on
                a switch; under cacheComponents each league route is its own
                instance, so `code` never changes within one. Harmless, kept so
                a future single-instance hub doesn't silently regress. */}
            <HubSection id="top-performers">
              <Suspense key={`weekly-${code}`} fallback={<WeeklyPerformersSkeleton />}>
                <TopPerformersSection
                  code={code}
                  seasonYear={competition.current_season_year}
                />
              </Suspense>
            </HubSection>

            {/* 2+3 ── Results + what's next (one full-width Matchweek panel) ── */}
            <HubSection id="matchweek">
              <Suspense key={`fixtures-${code}`} fallback={<FixturesSkeleton />}>
                <MatchweekSection
                  code={code}
                  competitionName={competition.name}
                  seasonLabel={seasonLabel}
                />
              </Suspense>
            </HubSection>

            {/* 4 ── Table (standings + last-5 form, merged into one wide table) ── */}
            <HubSection id="table">
              <Suspense key={`table-${code}`} fallback={<TableSkeleton />}>
                <TableSection code={code} />
              </Suspense>
            </HubSection>

            {/* 5 ── Flickstat Grades: role leaderboard + season tiers ── */}
            <HubSection id="grades">
              <Suspense key={`grades-${code}`} fallback={<GradesSkeleton />}>
                <GradesSection
                  code={code}
                  season={gradeSeason}
                  scopeLabel={scopeLabel}
                  competitionName={competition.name}
                  seasonLabel={seasonLabel}
                />
              </Suspense>
            </HubSection>

            {/* 6+7 ── Golden Boot, then xG Performance — both full width now ──
                Separate boundaries rather than one: they are two independent
                queries, and pairing them would hold the finished one hostage to
                the slower one for no reason. */}
            <div className="space-y-8">
              <HubSection id="golden-boot">
                <Suspense key={`goldenboot-${code}`} fallback={<GoldenBootSkeleton />}>
                  <GoldenBootSection code={code} />
                </Suspense>
              </HubSection>
              <HubSection id="xg">
                <Suspense key={`xg-${code}`} fallback={<XgSplitsSkeleton />}>
                  <XgSection code={code} />
                </Suspense>
              </HubSection>
            </div>

            {/* 8 ── Season Player Comparison ──
                Full width, matching the xG Performance table directly above it.
                It used to be lg:max-w-3xl, which put a hard step in the page
                edge exactly where two data-dense panels meet — and the scatter
                is the section that wants width most, since it plots ~350 dots
                behind an axis picker and a team rail. */}
            <HubSection id="scatter">
              <Suspense
                key={`scatter-${code}`}
                fallback={<ScatterSkeleton />}
              >
                <ScatterSection code={code} seasonLabel={seasonLabel} />
              </Suspense>
            </HubSection>

            {/* 9 ── Featured Match In-Depth (constrained width on desktop) ── */}
            <HubSection id="featured-match">
              <Suspense
                fallback={
                  <div className="lg:max-w-3xl lg:mx-auto">
                    <FeaturedMatchSkeleton />
                  </div>
                }
              >
                <FeaturedMatchSection />
              </Suspense>
            </HubSection>

            {/* 10 ── Trending This Week (closing rail) ── */}
            <HubSection id="trending">
              <Suspense
                fallback={
                  <div className="lg:max-w-3xl lg:mx-auto">
                    <TrendingSkeleton />
                  </div>
                }
              >
                <TrendingSection />
              </Suspense>
            </HubSection>
          </div>
        </HubPendingVeil>
      </HubThemeScope>
    </HubRoute>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   1 · This Week's Top Performers

   The one unavoidable two-stage chain on the page: which five players led the
   gameweek, and only then each one's shots / key passes / take-ons / saves /
   defensive actions for the card's viz thumb.
   ══════════════════════════════════════════════════════════════════════ */

async function TopPerformersSection({
  code,
  seasonYear,
}: {
  code: string;
  seasonYear: number | null;
}) {
  const [gwShooter, gwCreator, gwDribbler, gwGoalkeeper, gwDefender] =
    await Promise.all([
      getGameweekTopShooter(7, code),
      getGameweekTopCreator(7, code),
      getGameweekTopDribbler(7, code),
      getGameweekTopGoalkeeper(7, code),
      getGameweekTopDefender(7, code),
    ]);

  /* Per-leader viz fetches (skip any missing leader).

     These five read raw event data, which spans every season we hold, so they
     take the same competition-season scope the player page now uses. Without
     it a gameweek leader's shot map drew this season's shots on top of last
     season's — and last season has 38x more of them. */
  const leaderScope = seasonYear
    ? { competitionCode: code, seasonStartYear: seasonYear }
    : null;
  const [
    shooterShots,
    creatorPasses,
    dribblerTouches,
    gkTouches,
    defenderActions,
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
  ]);

  /* ── Scope each card's viz to events inside the gameweek window ──
     Shots, passes and defensive actions carry match_date from their RPCs,
     so we filter by window_start/window_end. Touch events don't have
     match_date yet, so dribbles/saves show season-wide (fine for a thumb).
  */
  const inWindow = (
    leader: { window_start: string; window_end: string } | null,
    matchDate: string,
  ) =>
    leader != null &&
    matchDate >= leader.window_start &&
    matchDate <= leader.window_end;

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
  const anyLeader =
    gwShooter ?? gwCreator ?? gwDribbler ?? gwGoalkeeper ?? gwDefender;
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

  function liveSlotCard(
    shape: "feature" | "wide" | "square",
    card: BentoCardData,
  ) {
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

  /* ── Phone layout ──
     One card at a time with chevrons (components/home/toppermost-mobile.tsx),
     for whichever leaders exist: unlike the bento it has no fixed slots, so a
     partial gameweek needs no fallback. */
  const mobileCandidates: (BentoCardData | null)[] = [
    gwShooter && { variant: "golden-boot", player: gwShooter, viz: { shots: gwShooterShots } },
    gwCreator && { variant: "creative-king", player: gwCreator, viz: { keyPasses: gwKeyPasses } },
    gwDribbler && { variant: "dribble-king", player: gwDribbler, viz: { takeOns: gwTakeOns } },
    gwGoalkeeper && { variant: "save-king", player: gwGoalkeeper, viz: { saves: gwSaves } },
    gwDefender && { variant: "defensive-workhorse", player: gwDefender, viz: { defensiveActions: gwDefensiveActions } },
  ];
  const mobileCards = mobileCandidates.filter((c): c is BentoCardData => c !== null);

  const mobileSlot = mobileCards.length ? (
    <TopperMostMobile
      slides={mobileCards.map((card, i) => ({
        key: card.variant,
        label: awardName(card.variant),
        node: (
          <Link
            href={`/player/${card.player.normalized_name?.replace(/ /g, "-") ?? ""}`}
            className="block h-full rounded-[var(--radius-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          >
            <TopperMostMobileCard card={card} index={i} total={mobileCards.length} />
          </Link>
        ),
      }))}
    />
  ) : null;

  const desktopSlot =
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
        ) : null;

  return (
    <WeeklyPerformers
      gameweekLabel={gameweekLabel}
      liveSlot={
        mobileSlot || desktopSlot ? (
          <>
            <div className="md:hidden">{mobileSlot}</div>
            <div className="hidden md:block">{desktopSlot}</div>
          </>
        ) : null
      }
    />
  );
}

/* ══════════════════════════════════════════════════════════════════════
   2+3 · Matchweek panel — recent results and what's next
   ══════════════════════════════════════════════════════════════════════ */

async function MatchweekSection({
  code,
  competitionName,
  seasonLabel,
}: {
  code: string;
  competitionName: string;
  seasonLabel: string;
}) {
  const [upcoming, results, formTable] = await Promise.all([
    getUpcomingFixtures(5, code),
    getRecentResults(6, code),
    getTeamFormTable(code),
  ]);

  // Genuinely dependent — the xG totals are keyed on the result rows' ids.
  const resultXg =
    results.length > 0
      ? await getMatchXgTotals(results.map((r) => r.lens_match_id))
      : {};

  return (
    <FixturesSection
      upcoming={upcoming}
      results={results}
      formTable={formTable}
      xgByMatch={resultXg}
      competitionName={competitionName}
      seasonLabel={seasonLabel}
    />
  );
}

/* ══════════════════════════════════════════════════════════════════════
   4 · Table — standings + last-5 form, merged into one wide table

   Full-bleed rather than half a 2-col grid: the Form column needs the room,
   and there is no longer a second table to pair it with.
   ══════════════════════════════════════════════════════════════════════ */

async function TableSection({ code }: { code: string }) {
  const [standings, formTable] = await Promise.all([
    getLeagueStandings(code),
    getTeamFormTable(code),
  ]);

  if (standings.length === 0) return null;

  return <TitleRace standings={standings} formTable={formTable} />;
}

/* ══════════════════════════════════════════════════════════════════════
   5 · Flickstat Grades — role leaderboard + season tiers

   Percentiles are within-position AND within-competition, so these read as
   "best at your role in this league". Both sections render nothing when the
   pool is empty, so this page stays correct on the day a new season becomes
   current and the pool is briefly bare.

   Placed after the table because both are season-long verdicts rather than
   this-week news, and they answer the question the table raises: the standings
   say which teams are best, these say which players are.

   The tier list is wrapped in <Shareable> and the leaderboard is not. The tier
   list is a single self-contained artefact — a picture of the season — which
   is exactly what gets screenshotted. The leaderboard's meaning depends on
   which role tab is open, and an exported PNG can't carry that control the way
   the scatter's axis toggles ride along inside its own frame.
   ══════════════════════════════════════════════════════════════════════ */

async function GradesSection({
  code,
  season,
  scopeLabel,
  competitionName,
  seasonLabel,
}: {
  code: string;
  season: number;
  scopeLabel: string;
  competitionName: string;
  seasonLabel: string;
}) {
  const [gradeLeaders, gradeTiers] = await Promise.all([
    getGradeLeadersByRole(code, season, 5),
    getGradeTiers(code, season, 12),
  ]);

  const hasGrades = Object.values(gradeLeaders).some(
    (rows) => (rows as unknown[]).length > 0,
  );
  if (!hasGrades) return null;

  return (
    <div className="space-y-8 md:space-y-10">
      <GradeLeaders leaders={gradeLeaders} scopeLabel={scopeLabel} />

      <Shareable
        filename="flickstat-season-tiers"
        shareTitle="Season Tiers — FlickStat"
        exportContext={
          <>
            <span>Flickstat Grades</span>
            <span>·</span>
            <span>{`${competitionName} ${seasonLabel}`}</span>
          </>
        }
      >
        <GradeTierList tiers={gradeTiers} scopeLabel={scopeLabel} />
      </Shareable>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   6 · Golden Boot
   ══════════════════════════════════════════════════════════════════════ */

/* ══════════════════════════════════════════════════════════════════════
   Hero facts — the rotating line under the wordmark

   Every number comes from a query the page already runs lower down, all of
   them `"use cache"`, so this section is three cache reads rather than three
   round trips. Nothing here is hand-written: a fact is emitted only when the
   data behind it exists, so an off-season or a failed lookup shortens the
   loop instead of asserting something untrue.
   ══════════════════════════════════════════════════════════════════════ */

async function HeroFactsSection({
  code,
  competitionName,
}: {
  code: string;
  competitionName: string;
}) {
  const [standings, scorers, xgTable] = await Promise.all([
    getLeagueStandings(code),
    getTopScorers(5, code),
    getTeamXgTable(code),
  ]);

  const facts: HeroFact[] = [];

  // Leader — only once a ball has been kicked. At 0 played every club is
  // "top" on nil points, which is a fact about the fixture list, not the race.
  // "the Premier League" reads right; "the La Liga" does not — the Spanish
  // name already carries its own article, as do most non-English ones.
  const article = /^(la|le|el|los|las|the)\s/i.test(competitionName) ? "" : "the ";

  const leader = standings.find((t) => t.position === 1);
  if (leader && leader.played > 0) {
    facts.push({
      id: "leader",
      parts: [
        { text: `${leader.team_name} lead ${article}${competitionName} on ` },
        { text: String(leader.points), num: true },
        { text: leader.points === 1 ? " point after " : " points after " },
        { text: String(leader.played), num: true },
        { text: leader.played === 1 ? " game." : " games." },
      ],
    });
  }

  // Top scorer — skipped at zero, because "leads with 0 goals" is just the
  // alphabetical first row of an empty race.
  const top = scorers[0];
  const topGoals = Number(top?.goals_us ?? 0);
  if (top && topGoals > 0) {
    facts.push({
      id: "scorer",
      parts: [
        { text: `${top.name} tops the scoring charts with ` },
        { text: String(topGoals), num: true },
        { text: topGoals === 1 ? " goal." : " goals." },
      ],
    });
  }

  // Biggest overperformer — the gap between goals and xG, which is the whole
  // point of carrying xG at all. Needs a real gap to be worth a sentence.
  const overperformer = [...xgTable]
    .filter((t) => t.matches_played > 0)
    .sort((a, b) => (b.goals_for - b.xg_for) - (a.goals_for - a.xg_for))[0];
  if (overperformer) {
    const over = overperformer.goals_for - overperformer.xg_for;
    if (over >= 1) {
      facts.push({
        id: "overperform",
        parts: [
          { text: `${overperformer.team_name} have scored ` },
          { text: over.toFixed(1), num: true },
          { text: " goals more than their xG expected." },
        ],
      });
    }
  }

  // Goals so far — a league-wide number, and the one fact that still works on
  // matchday one when nobody leads anything yet.
  const totalGoals = standings.reduce((n, t) => n + t.gf, 0);
  const totalPlayed = standings.reduce((n, t) => n + t.played, 0) / 2;
  if (totalGoals > 0 && totalPlayed >= 1) {
    facts.push({
      id: "goals",
      parts: [
        { text: "There have been " },
        { text: String(totalGoals), num: true },
        { text: " goals in " },
        { text: String(Math.round(totalPlayed)), num: true },
        { text: " matches this season." },
      ],
    });
  }

  return <LeagueHeroFacts facts={facts} />;
}

async function GoldenBootSection({ code }: { code: string }) {
  const scorers = await getTopScorers(20, code);
  return <GoldenBootRace scorers={scorers} />;
}

/* ══════════════════════════════════════════════════════════════════════
   7 · xG Performance

   A ten-column sortable table that needs the room the way the Table above it
   does, so it is full width rather than sharing a 2-col grid with Golden Boot.
   ══════════════════════════════════════════════════════════════════════ */

async function XgSection({ code }: { code: string }) {
  const xgTable = await getTeamXgTable(code);
  if (xgTable.length === 0) return null;
  return <XgSplits xgTable={xgTable} />;
}

/* ══════════════════════════════════════════════════════════════════════
   8 · Season Player Comparison

   Wrapped in Shareable — the scatter has X/Y axis toggles + per-90 filter, and
   html-to-image captures whatever the user currently has selected. The
   competition is no longer fixed (the hub switcher picks it), so
   the export context stays season-only — the captured image includes the
   <LeagueBadge> in its header, which names the league.
   ══════════════════════════════════════════════════════════════════════ */

async function ScatterSection({
  code,
  seasonLabel,
}: {
  code: string;
  seasonLabel: string;
}) {
  // No minutes floor. 450' is five full games, and a 2026/27 season two
  // matchdays old has nobody past 180' — so this returned zero rows, and the
  // `length === 0` guard below silently removed the whole section from both
  // league hubs. The panel was not broken, it was invisible.
  //
  // The floor belongs on the client anyway: the component has a Min Minutes
  // slider, so a reader who wants the noise gone can raise it, and its
  // default rises with the season (see the slider's data-derived max).
  const seasonScatter = await getSeasonScatter(0, code);
  if (seasonScatter.length === 0) return null;

  return (
    <div>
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
        <SeasonPlayerScatter players={seasonScatter} seasonLabel={seasonLabel} />
      </Shareable>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   9 · Featured Match In-Depth

   The deepest chain on the page: slug -> match -> (pass network, player stats,
   shots). Deliberately NOT league-scoped — getFeaturedMatchSlug() picks one
   match globally, matching the "feeds and single items stay global" rule the
   provider comment above describes.
   ══════════════════════════════════════════════════════════════════════ */

async function FeaturedMatchSection() {
  const featuredSlug = await getFeaturedMatchSlug();
  if (!featuredSlug) return null;

  const featuredMatch = await getMatchBySlug(featuredSlug);
  if (!featuredMatch) return null;

  const [passNetwork, playerStats, matchShots] = await Promise.all([
    featuredMatch.ws_match_id
      ? getMatchPassNetwork(featuredMatch.ws_match_id)
      : Promise.resolve(null),
    featuredMatch.ws_match_id
      ? getMatchPlayerStats(featuredMatch.ws_match_id)
      : Promise.resolve([]),
    featuredMatch.ws_match_id && featuredMatch.us_match_id
      ? getMatchShots(featuredMatch.us_match_id)
      : Promise.resolve([]),
  ]);

  return (
    <div className="lg:max-w-3xl lg:mx-auto">
      <FeaturedMatch
        match={featuredMatch}
        passNetwork={passNetwork}
        playerStats={playerStats}
        shots={matchShots}
      />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   10 · Trending This Week — closing rail

   Constrained to lg:max-w-3xl to match the Scatter + Featured Match sections
   above it, so the bottom-of-page rhythm reads as a single column of focused
   content rather than a wide rail dropped under two narrow blocks.
   ══════════════════════════════════════════════════════════════════════ */

async function TrendingSection() {
  const trendingMedia = await getTrendingRail(12);
  if (trendingMedia.length === 0) return null;

  return (
    <div className="lg:max-w-3xl lg:mx-auto">
      <TrendingRail media={trendingMedia} />
    </div>
  );
}
