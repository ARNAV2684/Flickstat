import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import {
  getAllTeamSlugs,
  getTeamBySlug,
  getTeamSquad,
  getTeamFormation,
  getTeamMatches,
  getTeamFixtureDetails,
  getLeagueStandings,
  getTeamFormTable,
  getTeamAnalytics,
  getTeamPositionHistory,
  getTeamPressingZones,
  getTeamGoalTimeline,
  getTeamChanceCreation,
  getLeaguePressingBoard,
  getLeagueFoulBoard,
  getLeagueRace,
  getTeamSeasons,
  resolveTeamScope,
} from "@/lib/queries/team";
import { SeasonSwitcher } from "@/components/season-switcher";
import { TeamHeader } from "@/components/team/team-header";
import { TeamTabs } from "@/components/team/team-tabs";
import { MediaGrid } from "@/components/team/media-grid";
import { getTrendingForTeam } from "@/lib/queries/media";
import { FormationPitch } from "@/components/team/formation-pitch";
import { SquadList } from "@/components/team/squad-list";
import { TeamFixtures } from "@/components/team/team-fixtures";
import { buildRows } from "@/components/team/team-fixtures-model";
import { TeamStandings } from "@/components/team/team-standings";
import { TeamChanceCreation } from "@/components/team/team-chance-creation";
import { PassNetwork } from "@/components/team/pass-network";
import { TeamGoalTiming } from "@/components/team/team-goal-timing";
import { TeamPressingBoard } from "@/components/team/team-pressing-board";
import { TeamFoulBoard } from "@/components/team/team-foul-board";
import { TeamPressingZones } from "@/components/team/team-pressing-zones";
import { SeasonTrajectory } from "@/components/team/season-trajectory";
import { Shareable } from "@/components/ui/shareable";
import { SharedCardArrival } from "@/components/ui/shared-card-arrival";

interface PageProps {
  params: Promise<{ slug: string }>;
  /** ?season= -- which season's data every scoped panel below uses. */
  searchParams: Promise<{ season?: string }>;
}

// LAZY / ON-DEMAND ISR (deliberate — kept for the live club-football era, not just cold
// storage): prebuild only ONE page at deploy; every other team page renders on first visit
// and caches (cacheLife "max"), refreshed via the "team" revalidate tag when the scrape
// pipeline POSTs it. Chosen over full prebuild so deploys never re-render all 20 PL team
// pages — new 2026/27 slugs appear automatically (`dynamicParams` stays default true).
// See frontend/RENDERING_STRATEGY_PLAN.md (Part A).
export async function generateStaticParams() {
  const slugs = await getAllTeamSlugs();
  return slugs.slice(0, 1).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const team = await getTeamBySlug(slug);

  if (!team) {
    return { title: "Team Not Found | FlickStat" };
  }

  // team.wins/draws/losses come from get_team_by_slug, which sums every
  // finished match the club has ever played regardless of competition or
  // season — Manchester City's title read "25W 9D 6L · 83 Goals", two
  // seasons added together, in the browser tab and every social card.
  // The standings table is scoped, so take the record from there.
  const seasons = await getTeamSeasons(team.lens_team_id);
  const current = resolveTeamScope(seasons, undefined);
  const standing = current
    ? (await getLeagueStandings(current.competitionCode, current.seasonStartYear)).find(
        (s) => s.lens_team_id === team.lens_team_id,
      )
    : undefined;

  // Competition of the season being described, not the club's current
  // league — those differ for a relegated club, whose newest season here
  // is the one it played in the division it has since left.
  const metaCompetition =
    seasons.find((s) => s.season_start_year === current?.seasonStartYear)
      ?.competition_name ??
    team.league ??
    "Premier League";

  const description = standing
    ? `${standing.won}W ${standing.drawn}D ${standing.lost}L · ${standing.gf} Goals · ${metaCompetition}`
    : `${team.wins}W ${team.draws}D ${team.losses}L · ${team.goals_for} Goals · ${metaCompetition}`;

  return {
    title: `${team.name} — ${description} | FlickStat`,
    description: `Squad, formation, fixtures, and analytics for ${team.name}`,
    openGraph: {
      title: `${team.name} — ${description} | FlickStat`,
      description: `Squad, formation, fixtures, and analytics for ${team.name}`,
      images: [`/api/og/team/${slug}`],
    },
    twitter: {
      card: "summary_large_image",
      images: [`/api/og/team/${slug}`],
    },
  };
}

export default async function TeamPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { season } = await searchParams;
  const team = await getTeamBySlug(slug);

  if (!team) {
    notFound();
  }

  const teamColour = team.colour_primary ?? "#2e2b2c";

  const seasons = await getTeamSeasons(team.lens_team_id);
  const scope = resolveTeamScope(seasons, season);
  const activeSeason = seasons.find(
    (s) => s.season_start_year === scope?.seasonStartYear,
  );
  const competitionName = activeSeason?.competition_name ?? "Premier League";
  const seasonLabel = activeSeason?.season_label ?? "2025/26";

  /* Shared export context for every Shareable-wrapped team viz. Appears
     only on the exported PNG — renders team name + league + season so the
     image stays self-explanatory after it leaves FlickStat. */
  const teamExportContext = (
    <>
      <span>{team.name}</span>
      <span>·</span>
      <span>{competitionName}</span>
      <span>·</span>
      <span>{seasonLabel}</span>
    </>
  );

  // JSON-LD structured data for search engines
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsTeam",
    name: team.name,
    url: `https://www.flickstat.com/team/${slug}`,
    sport: "Football",
    description: `${team.name} squad, formation, fixtures, and analytics — ${competitionName} ${seasonLabel}.`,
    memberOf: {
      "@type": "SportsOrganization",
      name: competitionName,
    },
    ...(team.badge_url && { logo: team.badge_url }),
  };

  // Fetch all data in parallel
  const [
    squad,
    formation,
    matches,
    standings,
    analytics,
    media,
    trajectory,
    fixtureDetails,
    formTable,
    race,
    pressing,
    goalTimeline,
    chances,
    pressingBoard,
    foulBoard,
  ] = await Promise.all([
    getTeamSquad(team.lens_team_id, scope),
    getTeamFormation(team.lens_team_id, scope),
    scope ? getTeamMatches(team.lens_team_id, scope) : Promise.resolve([]),
    // Was getLeagueStandings() with no argument, which defaults to "EPL" — so
    // a La Liga page rendered the Premier League table, and the header's
    // position lookup missed entirely.
    // And the season's own table: without the season it was always the one
    // under way, so a past-season page showed this season's table (0182).
    getLeagueStandings(scope?.competitionCode ?? "EPL", scope?.seasonStartYear ?? null),
    scope ? getTeamAnalytics(team.lens_team_id, scope) : Promise.resolve(null),
    getTrendingForTeam(team.lens_team_id),
    scope ? getTeamPositionHistory(team.lens_team_id, scope) : Promise.resolve([]),
    // One call for the whole season's expandable detail (goals, possession,
    // shots, xG), rather than three per match when a row is tapped.
    scope ? getTeamFixtureDetails(team.lens_team_id, scope) : Promise.resolve([]),
    // Last-five form for every club in the table. Cached under the same
    // "standings" tag as the table itself, so the two can never show a
    // different set of matches, and measured at 4 ms (migration 0096).
    getTeamFormTable(scope?.competitionCode ?? "EPL", scope?.seasonStartYear ?? null),
    // This club's season line plus its nearest rivals, and the top four as it
    // stood after each game. One call; the division-wide maths happens in SQL.
    scope
      ? getLeagueRace(team.lens_team_id, scope)
      : Promise.resolve({ teams: [], snapshots: [] }),
    // The 9x6 pressing grid with the league average on every cell. Binned in
    // SQL: the raw actions behind it are 21 KB today and 115 KB by May.
    scope ? getTeamPressingZones(team.lens_team_id, scope) : Promise.resolve(null),
    // Every goal with its minute and scorer. The band totals in the analytics
    // bundle cannot say who scored or against whom, and put own goals on the
    // wrong side (migration 0139).
    scope ? getTeamGoalTimeline(team.lens_team_id, scope) : Promise.resolve([]),
    // Key passes with the shot each one created, plus open play vs set piece
    // and xG bridged from Understat (migration 0140).
    scope ? getTeamChanceCreation(team.lens_team_id, scope) : Promise.resolve(null),
    // PPDA plus press height for every club in the division. The two measure
    // different things and disagree often (migration 0141).
    scope ? getLeaguePressingBoard(team.lens_team_id, scope) : Promise.resolve([]),
    // Fouls COMMITTED per match against where on the pitch they happen. The
    // old materialised view counted both rows WhoScored writes per foul, so
    // every total was double and every height near halfway (migration 0142).
    scope ? getLeagueFoulBoard(team.lens_team_id, scope) : Promise.resolve([]),
  ]);

  /* The next few fixtures, shaped by the same model the fixtures tab uses so
     the two tabs can never disagree about which match is next. */
  const upcomingFixtures = buildRows(matches, team.match_names ?? [team.name], [])
    .filter((r) => !r.played)
    .slice(0, 3);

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
        {/* Back link */}
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-text-muted text-label-medium mb-4 hover:text-orange-500 transition-colors"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0">
            <path
              d="M10 12L6 8L10 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Back
        </Link>

        <div className="space-y-6">
          {/* Team header */}
          <TeamHeader
            team={team}
            standing={standings.find(
              (s) => s.lens_team_id === team.lens_team_id,
            )}
            // Both already fetched above for the standings and fixtures tabs,
            // so the header's position rail, form strip and clean-sheet count
            // cost no extra query.
            standings={standings}
            matches={matches}
            seasonLabel={seasonLabel}
            competitionName={competitionName}
          />

          <SeasonSwitcher
            seasons={seasons}
            activeYear={scope?.seasonStartYear ?? 0}
          />

          {/* Tabs */}
          <TeamTabs
            teamColour={teamColour}
            formationSquadTab={
              <div className="space-y-6">
                {/* Formation pitch */}
                {formation && formation.players.length > 0 && (
                  <div>
                    <p className="text-eyebrow text-text-primary/45 mb-3.5">
                      {activeSeason && activeSeason !== seasons[0]
                        ? `Last Match Formation · ${seasonLabel}`
                        : "Latest Match Formation"}
                    </p>
                    <FormationPitch
                      formation={formation.formation}
                      players={formation.players}
                      teamColour={teamColour}
                    />
                  </div>
                )}

                {/* Squad list */}
                {squad.length > 0 && (
                  <SquadList players={squad} teamColour={teamColour} />
                )}
              </div>
            }
            fixturesTab={
              <div className="space-y-6">
                <TeamFixtures
                  matches={matches}
                  details={fixtureDetails}
                  standings={standings}
                  teamName={team.name}
                  teamMatchNames={team.match_names ?? [team.name]}
                  seasonLabel={seasonLabel}
                  competitionName={competitionName}
                />
              </div>
            }
            standingsTab={
              <div className="space-y-6">
                {standings.length > 0 && (
                  <TeamStandings
                    standings={standings}
                    formTable={formTable}
                    teamId={team.lens_team_id}
                    teamName={team.name}
                    seasonLabel={seasonLabel}
                    competitionName={competitionName}
                  />
                )}
              </div>
            }
            analyticsTab={
              <div className="space-y-6">
                {/* ONE COLUMN, FULL WIDTH, AT EVERY SIZE. These cards used to
                    sit two to a row on large screens, and because no two of
                    them are the same height the shorter one left a void beside
                    the taller: 393px, 488px and 503px of empty card on a 1440
                    desktop. Each card now takes the whole width and splits its
                    own chart and list side by side instead, through the
                    container queries it already carries, so the width is spent
                    inside the card rather than left blank next to it. */}
                {/* Season trajectory — full-width, top of analytics */}
                {trajectory.length > 0 && (
                  <Shareable
                    id="season-trajectory"
                    filename={`flickstat-season-trajectory-${slug}`}
                    shareTitle={`${team.name} — Season Trajectory`}
                    bgColor="#0a0a0f"
                    exportContext={teamExportContext}
                  >
                    <SeasonTrajectory
                      points={trajectory}
                      race={race}
                      upcoming={upcomingFixtures}
                      standings={standings}
                      teamName={team.name}
                      teamColour={teamColour}
                      teamMatchNames={team.match_names ?? [team.name]}
                      seasonLabel={seasonLabel}
                      competitionName={competitionName}
                    />
                  </Shareable>
                )}

                  {/* 1. Pass network */}
                  {analytics && analytics.pass_network.players.length > 0 && (
                    <Shareable
                      id="pass-network"
                      filename={`flickstat-pass-network-${slug}`}
                      shareTitle={`${team.name} — Pass Network`}
                      bgColor="#0a0a0f"
                      exportContext={teamExportContext}
                    >
                      <PassNetwork
                        competitionLabel={`${seasonLabel} · ${competitionName}`}
                        players={analytics.pass_network.players}
                        connections={analytics.pass_network.connections}
                        teamName={team.name}
                        teamColour={teamColour}
                      />
                    </Shareable>
                  )}

                  {/* 2. Pressing zones */}
                  {pressing && pressing.cells.length > 0 && (
                    <Shareable
                      id="pressing-zones"
                      filename={`flickstat-pressing-zones-${slug}`}
                      shareTitle={`${team.name} — Pressing Zones`}
                      bgColor="#0a0a0f"
                      exportContext={teamExportContext}
                    >
                      <TeamPressingZones
                        data={pressing}
                        teamName={team.name}
                        teamColour={teamColour}
                        pressRank={analytics?.press_rank ?? 0}
                        seasonLabel={seasonLabel}
                        competitionName={competitionName}
                      />
                    </Shareable>
                  )}

                  {/* 4. Goal timing */}
                  {goalTimeline.length > 0 && (
                    <Shareable
                      id="goal-timing"
                      filename={`flickstat-goal-timing-${slug}`}
                      shareTitle={`${team.name} — Goal Timing`}
                      bgColor="#0a0a0f"
                      exportContext={teamExportContext}
                    >
                      <TeamGoalTiming
                        goals={goalTimeline}
                        teamName={team.name}
                        teamColour={teamColour}
                        seasonLabel={seasonLabel}
                        competitionName={competitionName}
                      />
                    </Shareable>
                  )}

                  {/* 5. Chance creation */}
                  {chances && chances.chances.length > 0 && (
                    <Shareable
                      id="chance-creation"
                      filename={`flickstat-chance-creation-${slug}`}
                      shareTitle={`${team.name} — Chance Creation`}
                      bgColor="#0a0a0f"
                      exportContext={teamExportContext}
                    >
                      <TeamChanceCreation
                        data={chances}
                        teamName={team.name}
                        teamColour={teamColour}
                        seasonLabel={seasonLabel}
                        competitionName={competitionName}
                      />
                    </Shareable>
                  )}

                  {/* 3. Pressing: intensity against height */}
                  {pressingBoard.length > 0 && (
                    <Shareable
                      id="press-height"
                      filename={`flickstat-pressing-${slug}`}
                      shareTitle={`${team.name} — Pressing`}
                      bgColor="#0a0a0f"
                      exportContext={teamExportContext}
                    >
                      <TeamPressingBoard
                        rows={pressingBoard}
                        teamColour={teamColour}
                        seasonLabel={seasonLabel}
                        competitionName={competitionName}
                      />
                    </Shareable>
                  )}

                  {/* 6. Foul DNA: how often, and how high */}
                  {foulBoard.length > 0 && (
                    <Shareable
                      id="foul-dna"
                      filename={`flickstat-foul-dna-${slug}`}
                      shareTitle={`${team.name} — Foul DNA`}
                      bgColor="#0a0a0f"
                      exportContext={teamExportContext}
                    >
                      <TeamFoulBoard
                        rows={foulBoard}
                        teamColour={teamColour}
                        seasonLabel={seasonLabel}
                        competitionName={competitionName}
                      />
                    </Shareable>
                  )}
              </div>
            }
            mediaTab={
              <MediaGrid media={media} teamColour={teamColour} />
            }
          />
        </div>
      </div>
    </div>
  );
}
