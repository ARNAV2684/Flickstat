import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getAllPlayerSlugs, getPlayerBySlug, getPlayerSeasonStats, getPlayerShots, getPlayerEventStats, getPlayerHeatmap, getPlayerTouchEvents, getPlayerPasses, getPlayerDefensiveActions, getGoalkeeperEvents, getGoalkeeperShotsFaced, getPlayerRadar, getPlayerLongBallStats, getPlayerAppearanceStats, getTeamsForBadges, getPlayerSeasons, resolvePlayerScope } from "@/lib/queries/player";
import { SeasonSwitcher } from "@/components/season-switcher";
import { getCompareCandidatePool } from "@/lib/queries/compare";
import { calculateDerivedStats } from "@/lib/utils/stats";
import { classifyPosition, longToShort } from "@/lib/utils/position";
import { ClubSwitcher } from "@/components/player/club-switcher";
import { loadClubGroups } from "@/lib/viz/player-club";
import { PlayerHeader } from "@/components/player/player-header";
import { CompareButton } from "@/components/compare/compare-button";
import { SeasonStatsTable } from "@/components/player/season-stats-table";
import { KeyStatsStrip } from "@/components/player/key-stats-strip";
import { ShotMapFull } from "@/components/player/shot-map-full";
import { AdvancedStats } from "@/components/player/advanced-stats";
// Zone-grid heatmap (design 1b). The World Cup player page still renders the
// original <TouchHeatmap> — deliberately, as with the pass map.
import { HeatmapZones } from "@/components/player/heatmap-zones";
// Flow-first redesign (design 1a). The World Cup player page still renders
// the original <PassMap> from ./pass-map — deliberately, until this lands
// its mobile layout.
import { PassMapFlow } from "@/components/player/pass-map-flow";
import { DefensiveActionsMap } from "@/components/player/defensive-actions-map";
import { GkSaveMap } from "@/components/player/gk-save-map";
import { SaveMapFull } from "@/components/player/save-map-full";
import { GkActionBreakdown } from "@/components/player/gk-action-breakdown";
import { GkSweeperMap } from "@/components/player/gk-sweeper-map";
import { RadarChart } from "@/components/player/radar-chart";
import { getPercentileFloor } from "@/lib/queries/percentiles";
import { PositionCard } from "@/components/player/position-card";
import { ContractCard } from "@/components/player/contract-card";
import {
  PlayerGradeCard,
  PlayerGradeUnavailable,
} from "@/components/player/player-grade-card";
import { getPlayerRoleGrade } from "@/lib/queries/grades";
import { Shareable } from "@/components/ui/shareable";
import { SharedCardArrival } from "@/components/ui/shared-card-arrival";
import { BackLink } from "@/components/match/back-link";
import { FplPanel } from "@/components/player/fpl/fpl-panel";

interface PageProps {
  params: Promise<{ slug: string }>;
  /** ?season=2025 — which season's data every panel below is scoped to.
   *  ?club=crystal-palace — for a player with two clubs that season, which
   *  club the maps show (default: his current club). */
  searchParams: Promise<{ season?: string; club?: string }>;
}

// LAZY / ON-DEMAND ISR (deliberate — kept for the live club-football era, not just cold
// storage): prebuild only ONE page at deploy; every other player page renders on first
// visit and caches (cacheLife "max"), refreshed via the "player" revalidate tag when the
// scrape pipeline POSTs it. Chosen over full prebuild so deploys never re-render the whole
// ~600-page PL surface — new 2026/27 slugs appear automatically (`dynamicParams` stays
// default true). See frontend/RENDERING_STRATEGY_PLAN.md (Part A).
export async function generateStaticParams() {
  const slugs = await getAllPlayerSlugs();
  return slugs.slice(0, 1).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const player = await getPlayerBySlug(slug);

  if (!player) {
    return { title: "Player Not Found | FlickStat" };
  }

  const description = [
    player.goals_us != null ? `${player.goals_us} Goals` : null,
    player.overall_rating_ws != null
      ? `${player.overall_rating_ws.toFixed(2)} Rating`
      : null,
    player.team_name,
  ]
    .filter(Boolean)
    .join(" · ");

  const ogDescription = `Shot map, xG analysis, season stats for ${player.name}`;

  return {
    title: `${player.name} — ${description} | FlickStat`,
    description: ogDescription,
    openGraph: {
      title: `${player.name} — ${description} | FlickStat`,
      description: ogDescription,
      images: [`/api/og/player/${slug}`],
    },
    twitter: {
      card: "summary_large_image",
      title: `${player.name} — ${description} | FlickStat`,
      description: ogDescription,
      images: [`/api/og/player/${slug}`],
    },
  };
}

export default async function PlayerPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { season, club } = await searchParams;
  const identity = await getPlayerBySlug(slug);

  if (!identity) {
    notFound();
  }

  // Every panel on this page is scoped to ONE competition-season, resolved
  // once here and passed to all of them. Before this, the event-driven
  // visualisations read every season we hold at once, so a Premier League
  // player's shot map was 2025/26 and 2026/27 on the same canvas with last
  // season outnumbering this one 38 to 1.
  //
  // An unrecognised ?season= falls back to the newest season the player has
  // rather than rendering nothing — see resolvePlayerScope().
  const seasons = await getPlayerSeasons(identity.lens_player_id);
  const scope = resolvePlayerScope(seasons, season);
  const activeSeason = seasons.find(
    (s) => s.season_start_year === scope?.seasonStartYear,
  );

  // The grade belongs to the season on screen. It used to be fetched above,
  // before `scope` existed, and resolved its own season server-side — the one
  // panel on this page that ignored the season toggle. That is why a 2026/27
  // page could show a grade earned in 2025/26 against a pool that season had
  // and this one does not.
  const roleGrade = scope ? await getPlayerRoleGrade(slug, scope) : null;

  // The minutes bar in force for THIS competition-season. Not a constant
  // since 0115 — it is half the leading player's minutes, clamped to
  // [180, 900], so it rises as the season is played. Fetched rather than
  // hardcoded because the empty states below quote it, and "needs at least
  // 900 minutes" on a page whose real bar is 180 is worse than saying
  // nothing. It gates nothing: the view applies the floor itself.
  const minutesFloor = scope
    ? await getPercentileFloor(scope.competitionCode, scope.seasonStartYear)
    : null;

  // Labels for the radar header and footer. Derived from the season row the
  // page resolved rather than left to RadarChart's EPL-shaped defaults, and
  // the season half falls back to the radar's OWN season_start_year so the
  // caption can never name a season the polygon was not computed from.
  const seasonLabel =
    activeSeason?.season_label ??
    (scope ? `${scope.seasonStartYear}/${String((scope.seasonStartYear + 1) % 100).padStart(2, "0")}` : undefined);
  const competitionLabel =
    activeSeason && seasonLabel
      ? `${activeSeason.competition_name} ${seasonLabel}`
      : seasonLabel;
  // The maps and heatmaps caption themselves the other way round
  // ("2026/27 · La Liga"). Same two facts, each component's own order kept so
  // this change is a label fix and not a restyle.
  const vizLabel =
    activeSeason && seasonLabel
      ? `${seasonLabel} · ${activeSeason.competition_name}`
      : seasonLabel;

  // getPlayerBySlug had to run before the season list existed, so it reads
  // the v_display_* views — which only ever expose the current season. Left
  // as-is, the headline stat cards ignored the season toggle: Bruno
  // Fernandes' 2025/26 tab showed 0 goals and 0 assists (his 2026/27 return
  // after one appearance) beside a correctly-scoped 88th-percentile bar.
  //
  // Merging rather than replacing: identity (name, photo, club, market
  // value) does not vary by season, and the scoped read deliberately
  // returns null where a player has no row for the selected season, so
  // those fields render "—" instead of the other season's number.
  const seasonStats = scope
    ? await getPlayerSeasonStats(identity.lens_player_id, scope)
    : null;
  const player = seasonStats ? { ...identity, ...seasonStats } : identity;

  const positionCategory = classifyPosition(player.positions_ws, player.position);

  // Fetch shots, event stats, heatmap grid, touch events, passes,
  // defensive actions, and the compare-modal candidate list in parallel.
  //
  // Compare candidates span every league, led by the player's own.
  //
  // This call used to pass no arguments at all, so the RPC fell back to its
  // 'EPL' default: opening Compare on Pedri offered Premier League players,
  // and there was no route from one La Liga player to another anywhere in
  // the UI. Passing the player's own competition fixed that; pooling the
  // rest behind it makes the cross-league comparison the route has always
  // permitted actually reachable.
  //
  // Position stays unfiltered — the compare route dropped its bucket guard
  // and allows any-to-any, so narrowing here would only hide valid pairs.
  const [shots, eventStats, heatmapCells, touchEvents, passes, defensiveActions, radarData, longBalls, appearanceStats, teams, compareCandidates] = await Promise.all([
    scope ? getPlayerShots(player.lens_player_id, scope) : Promise.resolve([]),
    scope ? getPlayerEventStats(player.lens_player_id, scope) : Promise.resolve(null),
    scope ? getPlayerHeatmap(player.lens_player_id, scope) : Promise.resolve([]),
    scope ? getPlayerTouchEvents(player.lens_player_id, scope) : Promise.resolve([]),
    scope ? getPlayerPasses(player.lens_player_id, scope) : Promise.resolve([]),
    scope ? getPlayerDefensiveActions(player.lens_player_id, scope) : Promise.resolve([]),
    scope ? getPlayerRadar(player.lens_player_id, scope) : Promise.resolve(null),
    scope ? getPlayerLongBallStats(player.lens_player_id, scope) : Promise.resolve(null),
    scope ? getPlayerAppearanceStats(player.lens_player_id, scope) : Promise.resolve(null),
    getTeamsForBadges(),
    scope ? getCompareCandidatePool(scope.competitionCode) : Promise.resolve([]),
  ]);

  // Fetch GK events only for goalkeepers.
  //
  // `scope &&` rather than the `scope!` that was here. The assertion was not
  // true: resolvePlayerScope returns null for a player with no season we
  // hold, and a goalkeeper is exactly the case that then dereferenced it —
  // David Button (Ipswich, outside our leagues this season) threw
  // "Cannot read properties of null (reading 'competitionCode')" inside the
  // cached read on every request. safeFallback swallowed it to [] so the page
  // looked fine, which is why it survived: a thrown error inside a "use
  // cache" function is also never cached, so it re-threw every single load.
  // Every sibling fetch on the Promise.all above already guards this way.
  const [gkEvents, shotsFaced] =
    positionCategory === "Goalkeeper" && scope
      ? await Promise.all([
          getGoalkeeperEvents(player.lens_player_id, scope),
          getGoalkeeperShotsFaced(player.lens_player_id, scope),
        ])
      : [[], []];

  // ONE CLUB PER MAP. A player who played for two clubs this season gets a
  // club switcher, and the maps (save, shot, heat, pass, defensive) draw one
  // club's matches, his current club by default: a defender's actions for two
  // different sides on one pitch describe neither. The season totals above
  // the maps still cover both clubs, and say so. lib/viz/player-club.ts holds
  // the grouping, shared with the viz API.
  const clubGroups = scope ? await loadClubGroups(player.lens_player_id, scope) : [];
  const mapClub =
    clubGroups.length >= 2
      ? clubGroups.find((g) => g.slug === club) ??
        clubGroups.find((g) => g.slug === identity.team_slug) ??
        clubGroups[0]
      : null;
  // The club this season's numbers were earned at, for the former-club notice.
  // It comes from the matches he played, not from activeSeason.team_name:
  // that is one provider row per season, and for a player who moved mid-season
  // it can still name the club he left (Daniel Muñoz, 15 of 16 matches for
  // Nottingham Forest, was "stats are for Crystal Palace"). It is only the
  // fallback for a season with no match-by-match record. Null when his current
  // club is among them: the two-clubs note already says everything.
  const formerClub = clubGroups.some((g) => g.slug === identity.team_slug)
    ? null
    : clubGroups.length > 0
      ? clubGroups.map((g) => g.name).join(" and ")
      : (activeSeason?.team_name ?? null);
  const forMaps = <T extends { home_team?: string | null; away_team?: string | null; match_date?: string | null }>(rows: T[]): T[] =>
    mapClub ? rows.filter((r) => mapClub.keys.has(`${r.home_team}|${r.away_team}|${r.match_date}`)) : rows;
  const mapShots = forMaps(shots);
  const mapTouch = forMaps(touchEvents);
  const mapPasses = forMaps(passes);
  const mapDefensive = forMaps(defensiveActions);
  const mapShotsFaced = forMaps(shotsFaced);
  const mapGk = forMaps(gkEvents);
  const mapGkSaves = mapGk.filter((e) => e.event_type === "Save");
  const mapGkSweepers = mapGk.filter((e) => e.event_type === "KeeperSweeper");
  const mapTeamName = mapClub?.name ?? player.team_name;
  const mapColour = mapClub?.colour ?? player.colour_primary;

  const derivedStats = calculateDerivedStats(player, shots);

  // Shot map visibility rules per position.
  //
  // Forwards always. Midfielders and defenders need either the volume to make
  // a map read as a pattern (10 shots) OR one goal — the goal clause is there
  // because a centre-back's single header at a corner is the whole reason
  // someone opens his shot map, and a volume bar alone hides exactly that.
  //
  // The two halves come from different providers, which is deliberate rather
  // than sloppy: total_shots_event is WhoScored (the same source as every
  // other counting stat on the page) while goals_us is Understat — the same
  // source as the plotted dots, so "has a goal" can never be true of a map
  // with no goal on it. Both are already scoped to the selected
  // competition-season.
  const shotVolume = eventStats?.total_shots_event ?? 0;
  const hasScored = (player.goals_us ?? 0) >= 1;
  const clearsLowBar = shotVolume >= 10 || hasScored;

  const showShotMap =
    positionCategory === "Forward" ||
    (positionCategory === "Midfielder" && clearsLowBar) ||
    (positionCategory === "Defender" && clearsLowBar);
  // Goalkeepers: never show shot map

  // Defensive actions map visibility rules per position
  const totalDefensive =
    (eventStats?.total_tackles ?? 0) +
    (eventStats?.interceptions ?? 0) +
    (eventStats?.ball_recoveries ?? 0) +
    (eventStats?.total_aerials ?? 0) +
    (eventStats?.clearances ?? 0);

  const showDefensiveMap =
    positionCategory === "Defender" ||
    (positionCategory === "Midfielder" && totalDefensive >= 30) ||
    (positionCategory === "Forward" && totalDefensive >= 20);
  // Goalkeepers: never show defensive map

  const teamColour = player.colour_primary ?? "#2e2b2c";

  // JSON-LD structured data for search engines
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: player.name,
    url: `https://www.flickstat.com/player/${slug}`,
    description: `${player.name} stats, shot map, heatmap, and advanced analytics for ${player.team_name}${activeSeason ? ` — ${activeSeason.competition_name} ${activeSeason.season_label}` : ""}.`,
    memberOf: {
      "@type": "SportsTeam",
      name: player.team_name,
    },
    ...(player.badge_url && { image: player.badge_url }),
  };

  return (
    <div className="min-h-screen relative">
      {/* Lands a shared `?v=` link on the card it was sent for. */}
      <SharedCardArrival />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* Team-colour ambient glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(to bottom, ${teamColour}20 0%, ${teamColour}0A 50%, ${teamColour}06 100%)`,
        }}
      />

      <div className="relative max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-4">
      {/* Back link — history-aware (returns to the WC profile / search /
          wherever you came from), falling back to home for direct visits. */}
      <BackLink />

      <div className="space-y-6 stagger-children">
        {/* Player header with gradient */}
        <PlayerHeader player={player} />

        {/* Which season everything below is showing, and how to change it.
            Directly under the header because it governs the whole page, not
            any one panel. */}
        <SeasonSwitcher
          seasons={seasons}
          activeYear={scope?.seasonStartYear ?? 0}
          className="mt-3"
        />

        {/* Two clubs this season: say so, and which one the maps show. The
            totals above the maps are the season's, across both clubs. */}
        {mapClub && scope && (
          <div className="mt-3 space-y-2">
            <p className="text-body-small text-text-primary/45">
              <span className="text-label-small text-text-primary/70">
                {activeSeason?.season_label ?? "This season"}: two clubs.
              </span>{" "}
              The season totals cover both ({clubGroups.map((g) => `${g.name} ${g.keys.size} ${g.keys.size === 1 ? "match" : "matches"}`).join(", ")}). The maps show one club at a time.
            </p>
            <ClubSwitcher
              clubs={clubGroups.map((g) => ({ slug: g.slug, name: g.name, matches: g.keys.size }))}
              activeSlug={mapClub.slug}
              seasonYear={scope.seasonStartYear}
            />
          </div>
        )}

        {/* Former-club notice.
            Everything below this point belongs to ONE competition-season, and
            the header above it shows the player's club TODAY. Those are
            different facts, and when a player has moved the page silently
            invited the wrong reading of both: Gabriel Jesus showed "FC
            Barcelona" in the header and "3 goals, 14 matches" underneath,
            which are Arsenal's numbers from a season he has no successor to.
            72 players currently have that shape.

            Only rendered when BOTH clubs are known and differ. A season whose
            club could not be resolved returns null from get_player_seasons
            and says nothing, because the alternative — comparing provider
            name strings — reported 532 of 730 players as transferred purely
            because Understat writes "Brentford" and we write "Brentford
            FC". */}
        {activeSeason &&
          formerClub &&
          identity.team_name &&
          formerClub !== identity.team_name && (
            <p className="mt-3 text-body-small text-text-primary/45">
              <span className="text-text-primary/70 text-label-small">
                {activeSeason.season_label} stats are for{" "}
                {formerClub}.
              </span>{" "}
              {identity.name} is now at {identity.team_name}
              {seasons.length === 1
                ? ", and this is the only season we hold for them."
                : "."}
            </p>
          )}

        {/* Compare entry point — opens a search modal scoped to the
            current player's position bucket. Sits directly under the
            header so it's the first interactive surface after meta. */}
        <CompareButton
          currentPlayerSlug={slug}
          currentPlayerName={player.name}
          positionCategory={positionCategory}
          candidates={compareCandidates}
          ownCompetitionCode={scope?.competitionCode ?? ""}
          teamColour={player.colour_primary}
        />

        {/* Key numbers strip — position-aware. radarData drives the percentile
            hairline under each tile and the reveal drawer; when it's absent
            (sub-900-minute players) the strip falls back to plain tiles. */}
        <KeyStatsStrip
          player={player}
          positionCategory={positionCategory}
          eventStats={eventStats}
          teamColour={player.colour_primary}
          radarData={radarData}
          minutesFloor={minutesFloor}
          matchEvents={{ shots, passes, defensiveActions, gkEvents, touchEvents }}
          teams={teams}
        />

        {/* Flickstat Grade — the headline verdict, so it sits above the
            detailed maps rather than under them. Renders an explicit
            "no grade" state rather than a zero when the player's position
            can't be mapped to one role. */}
        <div className="mt-8">
          {roleGrade ? (
            <Shareable
              id="grade"
              filename={`flickstat-grade-${slug}`}
              shareTitle={`${player.name} — Flickstat Grade`}
              exportContext={
                <>
                  <span>{player.name}</span>
                  <span>·</span>
                  <span>Flickstat Grade</span>
                </>
              }
            >
              <PlayerGradeCard grade={roleGrade} />
            </Shareable>
          ) : (
            <PlayerGradeUnavailable
              minutes={player.minutes_us}
              minutesFloor={minutesFloor}
            />
          )}
        </div>

        {/* Fantasy Premier League — the one block on this page that is not
            about the club, so it wears the league's palette rather than the
            club colour every other panel here uses. Renders nothing at all for
            a player who is not in FPL, which is most of this page's surface:
            /player/[slug] serves the top five leagues.

            OUTSIDE the big Promise.all above, inside its own Suspense, exactly
            as the compare page treats its FPL band. The radar and the maps must
            not wait on a lookup that will return null for a La Liga player.

            It is handed the page's resolved season and never picks its own —
            FPL's element row has no season column (it is the live bootstrap),
            so the panel switches to completed-season totals when the switcher
            moves rather than showing live prices under an old heading. */}
        {scope && (
          <Suspense fallback={null}>
            <FplPanel
              lensPlayerId={player.lens_player_id}
              seasonStartYear={scope.seasonStartYear}
              playerName={player.name}
              teamName={player.team_name}
              slug={slug}
            />
          </Suspense>
        )}

        {/* Radar + Position — side by side on lg+, stacked on mobile. The
            radar alone left a wide empty column on desktop; the position card
            fills it and drops below the radar on narrow screens. */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Radar chart — shown for all positions when data available.
              Players below the season's minutes floor are excluded from
              mv_player_radar to prevent small-sample outliers from landing in
              inflated percentiles, and get_player_radar additionally withholds
              a rank computed against fewer than MIN_PERCENTILE_POOL peers.
              Early in a season the pool is usually what withholds it. We show a placeholder card so
              users understand why no radar is rendered. */}
          {radarData && (radarData.full || radarData.percentiles) ? (
            <Shareable
              id="radar"
              filename={`flickstat-radar-${slug}`}
              shareTitle={`${player.name} — Player Radar`}
              bgColor="#0a0a0a"
              // Match RadarChart's own `lg:max-w-md` so the Shareable wrapper
              // doesn't stretch wider than the card. Without this the share
              // button sits far to the right of the radar and html-to-image
              // captures a landscape frame with a large empty area.
              className="lg:max-w-md lg:flex-1 lg:min-w-0"
              exportContext={
                <>
                  <span>{player.name}</span>
                  <span>·</span>
                  <span>{player.team_name}</span>
                  {player.position && (
                    <>
                      <span>·</span>
                      <span>{player.position}</span>
                    </>
                  )}
                </>
              }
            >
              {/* Both labels MUST be passed. RadarChart defaults them to
                  "2025/26" and "Premier League 2025/26" — fine when this page
                  only ever rendered one league and one season, and wrong the
                  moment it did not. Kylian Mbappe's radar was captioned
                  "2025/26" over percentiles computed from La Liga 2026/27,
                  against the right 171 players under the wrong heading. Only
                  visible once the season's floor dropped far enough for a
                  2026/27 radar to render at all. */}
              <RadarChart
                radarData={radarData}
                playerName={player.name}
                positionCategory={positionCategory}
                teamColour={player.colour_primary}
                seasonLabel={seasonLabel}
                competitionLabel={competitionLabel}
              />
            </Shareable>
          ) : (
            <div className="lg:max-w-md lg:flex-1 lg:min-w-0">
              <h2 className="text-text-muted text-eyebrow mb-3">
                Player Radar
              </h2>
              <div
                className="rounded-[var(--radius-card)] border border-text-primary/[0.06] p-5"
                style={{ background: "#0a0a0a" }}
              >
                <p className="text-[#e8e8e8] text-label-medium mb-1">
                  Not enough minutes yet
                </p>
                <p className="text-text-primary/45 text-body-small">
                  {player.minutes_us != null ? `${player.minutes_us} minutes played` : "Limited minutes played"} · {minutesFloor != null
                    ? `radar requires at least ${minutesFloor} minutes this season so per-90 percentiles stay honest for low-sample players. That bar rises as the season is played.`
                    : "radar needs more minutes this season so per-90 percentiles stay honest for low-sample players."}
                </p>
              </div>
            </div>
          )}

          {/* Right column: position, then contract. Stacked rather than
              added as a third flex child so the row stays two columns — a
              third would squeeze the radar, which needs the width. Both are
              identity rather than performance, so they belong together. */}
          <div className="flex flex-col gap-6 lg:max-w-md lg:flex-1 lg:min-w-0">
            {/* Preferred position — TM `position` is the primary role, the
                WhoScored `positions_ws` roles are the secondaries. */}
            <PositionCard
              position={player.position}
              positionsWs={player.positions_ws}
              teamColour={player.colour_primary}
            />
            {/* Renders nothing when Transfermarkt has no expiry for him. */}
            <ContractCard
              contractExpires={player.contract_expires_tm}
              teamColour={player.colour_primary}
            />
          </div>
        </div>

        {/* Goalkeeper report — 3 separate cards */}
        {/* Save map: every on-target shot faced, with the shooter. Falls back
            to the old goal-frame card while get_goalkeeper_shots_faced
            (migration 0162) returns nothing, e.g. before it is applied. */}
        {positionCategory === "Goalkeeper" && mapShotsFaced.length > 0 ? (
          <Shareable
            id="savemap"
            filename={`flickstat-savemap-${slug}`}
            shareTitle={`${player.name} — Save Map`}
            // greys-950: the export canvas can't read the class.
            bgColor="#0b0b0b"
            exportContext={
              <>
                <span>{player.name}</span>
                <span>·</span>
                <span>{mapTeamName}</span>
              </>
            }
          >
            <SaveMapFull shotsFaced={mapShotsFaced} playerName={player.name} teamColour={mapColour} teamName={mapTeamName} teams={teams} competitionLabel={vizLabel} />
          </Shareable>
        ) : (
          positionCategory === "Goalkeeper" && mapGkSaves.length > 0 && (
            <GkSaveMap saves={mapGkSaves} playerName={player.name} teamColour={mapColour} competitionLabel={vizLabel} />
          )
        )}
        {positionCategory === "Goalkeeper" && eventStats && (
          <GkActionBreakdown eventStats={eventStats} competitionLabel={vizLabel} />
        )}
        {positionCategory === "Goalkeeper" && mapGkSweepers.length > 0 && (
          <GkSweeperMap sweepers={mapGkSweepers} playerName={player.name} teamColour={mapColour} competitionLabel={vizLabel} />
        )}

        {/* Visualizations — stacked full-width so the shot/heat/pass/defensive
            maps render at the same dimensions as the WC player page
            (components/wc/wc-player-maps.tsx). These pitch components are fluid
            (w-full + aspectRatio), so the parent width is what sets their size;
            the previous lg:grid-cols-2 halved them relative to /worldcup/player. */}
        <div className="space-y-6">
          {/* Shot map — conditional based on position. Wrapped in Shareable
              so users can save/share the current filter state as a watermarked
              PNG. Context header on export shows player + team + position. */}
          {showShotMap && mapShots.length > 0 && (
            <Shareable
              id="shotmap"
              filename={`flickstat-shotmap-${slug}`}
              shareTitle={`${player.name} — Shot Map`}
              // ShotMapFull card is #0a0a0a — match it so the PNG is uniform
              // instead of showing page-bg gaps above the h2 / below the card.
              bgColor="#0a0a0a"
              // Plain text — Shareable sets uniform typography (mono uppercase
              // tracking muted) to match the viz's "SHOT MAP" h2 styling.
              exportContext={
                <>
                  <span>{player.name}</span>
                  <span>·</span>
                  <span>{mapTeamName}</span>
                  {player.position && (
                    <>
                      <span>·</span>
                      <span>{player.position}</span>
                    </>
                  )}
                </>
              }
            >
              <ShotMapFull shots={mapShots} playerName={player.name} teamColour={mapColour} teamName={mapTeamName} teams={teams} competitionLabel={vizLabel} />
            </Shareable>
          )}

          {/* Touch heatmap — shown for all positions. Wrapped in Shareable
              so the user's current filter state (All / Ball Progression /
              etc.) is captured in the shared image. */}
          <Shareable
            id="heatmap"
            filename={`flickstat-heatmap-${slug}`}
            shareTitle={`${player.name} — Heatmap`}
            // HeatmapZones' card is a translucent wash over the page bg, so the
            // export needs the page colour (Shareable's default) underneath.
            exportContext={
              <>
                <span>{player.name}</span>
                <span>·</span>
                <span>{mapTeamName}</span>
                {player.position && (
                  <>
                    <span>·</span>
                    <span>{player.position}</span>
                  </>
                )}
              </>
            }
          >
            <HeatmapZones
              touchEvents={mapTouch}
              playerName={player.name}
              isGoalkeeper={positionCategory === "Goalkeeper"}
              teamName={mapTeamName}
              teams={teams}
              competitionLabel={vizLabel}
            />
          </Shareable>

          {/* Pass map — shown for all outfield positions. Wrapped in Shareable;
              same export-context shape as the shot map above. */}
          {mapPasses.length > 0 && (
            <Shareable
              id="passmap"
              filename={`flickstat-passmap-${slug}`}
              shareTitle={`${player.name} — Pass Map`}
              // PassMapFlow's card is a translucent white wash over the page
              // bg (only the pitch itself is #0a0a0a), so the export needs
              // the page colour underneath or the wash composites too dark.
              exportContext={
                <>
                  <span>{player.name}</span>
                  <span>·</span>
                  <span>{mapTeamName}</span>
                  {player.position && (
                    <>
                      <span>·</span>
                      <span>{player.position}</span>
                    </>
                  )}
                </>
              }
            >
              <PassMapFlow
                passes={mapPasses}
                playerName={player.name}
                teamColour={mapColour}
                teamName={mapTeamName}
                teams={teams}
                competitionLabel={vizLabel}
              />
            </Shareable>
          )}

          {/* Defensive actions map — conditional based on position + threshold.
              Wrapped in Shareable so the user's selected action-type filter
              and match filter state are captured in the shared image. */}
          {showDefensiveMap && mapDefensive.length > 0 && (
            <Shareable
              id="defensive"
              filename={`flickstat-defensive-${slug}`}
              shareTitle={`${player.name} — Defensive Actions`}
              bgColor="#0a0a0a"
              exportContext={
                <>
                  <span>{player.name}</span>
                  <span>·</span>
                  <span>{mapTeamName}</span>
                  {player.position && (
                    <>
                      <span>·</span>
                      <span>{player.position}</span>
                    </>
                  )}
                </>
              }
            >
              <DefensiveActionsMap
                actions={mapDefensive}
                playerName={player.name}
                teamName={mapTeamName}
                teams={teams}
                competitionLabel={vizLabel}
              />
            </Shareable>
          )}
        </div>

        {/* Advanced derived stats — position-aware, per-90 normalised, with percentile bars */}
        <AdvancedStats
          competitionLabel={competitionLabel}
          stats={derivedStats}
          positionCategory={positionCategory}
          eventStats={eventStats}
          longBalls={longBalls}
          appearanceStats={appearanceStats}
          minutes={player.minutes_us}
          radarData={radarData}
          teamColour={player.colour_primary}
        />
      </div>
      </div>
    </div>
  );
}
