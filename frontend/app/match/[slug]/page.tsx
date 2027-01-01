import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import {
  getMatchBySlug,
  getAllMatchSlugs,
  getMatchKeyEvents,
  getMatchLineups,
  getMatchShots,
  getMatchHeader,
  getMatchMomentumEvents,
  getMatchTeamStats,
  getMatchAttackRoutes,
  getMatchZoneControl,
  getMatchPassNetwork,
  getMatchPlayerStats,
} from "@/lib/queries/match";
import {
  getTeamBySlug,
  getTeamFormation,
  getTeamSquad,
  getLeagueStandings,
  getTeamFormTable,
} from "@/lib/queries/team";
import { MatchHeader, LEAGUE_TZ } from "@/components/match/match-header";
import { MatchPending } from "@/components/match/match-pending";
import { KickoffGate } from "@/components/match/kickoff-gate";
import { MatchHighlightCard } from "@/components/match/match-highlight-card";
import { MatchTabs } from "@/components/match/match-tabs";
import { getMatchHighlight } from "@/lib/queries/media";
import { MatchPreview } from "@/components/match/match-preview";
import { MatchExpectedGoals } from "@/components/match/match-expected-goals";
import { MatchKeyEvents } from "@/components/match/match-key-events";
import { ShotMap } from "@/components/match/shot-map";
import { MatchMomentumTide } from "@/components/match/match-momentum-tide";
import { StatBars } from "@/components/match/stat-bars";
import { MatchLineups } from "@/components/match/match-lineups";
import { MatchAttackRoutes } from "@/components/match/match-attack-routes";
import { MatchZoneDominance } from "@/components/match/match-zone-dominance";
import { MatchPassNetwork } from "@/components/match/match-pass-network";
import { PlayerScatter } from "@/components/match/player-scatter";
import { getMatchColours, lightenIfVisible } from "@/lib/utils/match-colors";
import { displayTeamName, shortTeamName } from "@/lib/utils/team-name";
import type { MatchHeaderData } from "@/types/match";
import { Shareable } from "@/components/ui/shareable";
import { SharedCardArrival } from "@/components/ui/shared-card-arrival";

/** Short date helper for the Shareable export context, e.g. "Sun 19 Apr 2025". */
function formatMatchDateShort(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * When the match starts, for the waiting state.
 *
 * Without a kickoff time only the date is known, and that day's games run
 * from a 12:30 lunchtime start (10:30 UTC in a Serie A summer) to a 21:00
 * evening one. Any early stand-in would tell an evening fixture it had
 * kicked off hours before it did, so the card waits for 22:00 UTC, when
 * every game that day is over. The stage then reads "full time", which is
 * true by then; the clock-based stages need a real kickoff.
 */
function kickoffOf(matchDate: string, header: MatchHeaderData | null) {
  const known = !!header?.kickoff_utc;
  const ms = known ? Date.parse(header!.kickoff_utc!) : Date.parse(`${matchDate}T22:00:00Z`);
  const label = known
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: LEAGUE_TZ[header!.competition.code] ?? "UTC",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(ms))
    : null;
  return { ms, known, label };
}

// LAZY / ON-DEMAND ISR (deliberate — kept for the live club-football era, not just cold
// storage): prebuild only ONE page at deploy; every other match page renders on first
// visit and caches (cacheLife "max"), refreshed via the "match" revalidate tag when the
// scrape pipeline POSTs it. Chosen over full prebuild so deploys never re-render the whole
// ~380-page PL match surface — new 2026/27 slugs appear automatically (`dynamicParams`
// stays default true). See frontend/RENDERING_STRATEGY_PLAN.md (Part A).
export async function generateStaticParams() {
  const slugs = await getAllMatchSlugs();
  return slugs.slice(0, 1).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const match = await getMatchBySlug(slug);

  if (!match) {
    return { title: "Match Not Found | FlickStat" };
  }

  const played = match.home_score !== null && match.away_score !== null;
  const scoreText = played
    ? `${match.home_team} ${match.home_score}-${match.away_score} ${match.away_team}`
    : `${match.home_team} vs ${match.away_team}`;
  const description = `${scoreText} · ${match.competition ?? "Premier League"} · ${match.match_date}`;

  return {
    title: `${scoreText} | FlickStat`,
    description,
    openGraph: {
      title: `${scoreText} | FlickStat`,
      description,
      images: [`/api/og/match/${slug}`],
    },
    // Without this Twitter renders a small square thumbnail beside the text
    // instead of the card, which is the whole point of drawing one.
    twitter: {
      card: "summary_large_image",
      images: [`/api/og/match/${slug}`],
    },
  };
}

export default async function MatchPage({ params }: PageProps) {
  const { slug } = await params;
  const match = await getMatchBySlug(slug);

  if (!match) {
    notFound();
  }

  // The date is part of the address, and a rescheduled fixture's date moves
  // (migration 0170). get_match_by_slug still finds the match from an old
  // address; send the visitor, and search engines, to the current one.
  if (!slug.endsWith(match.match_date)) {
    permanentRedirect(`/match/${slug.slice(0, -10)}${match.match_date}`);
  }

  const homeColour = match.home_colour ?? "#2e2b2c";
  const awayColour = match.away_colour ?? "#2e2b2c";
  const played = match.home_score !== null && match.away_score !== null;

  /* Shared export context for every Shareable-wrapped match viz. Appears
     only on the exported PNG (not on-screen) — renders a single line of
     match metadata above the captured viz so the image is self-explanatory
     once shared outside FlickStat. Same shape: home · score · away · date. */
  const matchExportContext = (
    <>
      <span>{match.home_team}</span>
      <span>
        {match.home_score}&nbsp;–&nbsp;{match.away_score}
      </span>
      <span>{match.away_team}</span>
      <span>·</span>
      <span>{formatMatchDateShort(match.match_date)}</span>
    </>
  );

  // Clash-resolved colours for the two "mixed-canvas" visualisations only
  // (shot map + xG bar). Home keeps its primary; away falls back to its
  // secondary when the two primaries clash (red-vs-red, blue-vs-blue, etc).
  // All other viz keep the raw primaries since they render teams separately.
  const { homeColor: vizHomeColour, awayColor: vizAwayColour } = getMatchColours(
    { primary: match.home_colour, secondary: match.home_colour_secondary },
    { primary: match.away_colour, secondary: match.away_colour_secondary },
  );

  // Names, crests and legible clash-resolved colours for the redesigned
  // cards (Key Events, Lineups), which mix both teams on one canvas.
  const sideInfo = {
    home: {
      name: displayTeamName(match.home_team),
      short: shortTeamName(match.home_team),
      badge: match.home_badge_url,
      colour: lightenIfVisible(vizHomeColour),
    },
    away: {
      name: displayTeamName(match.away_team),
      short: shortTeamName(match.away_team),
      badge: match.away_badge_url,
      colour: lightenIfVisible(vizAwayColour),
    },
  };

  // First, not with the rest: it names the competition the rest depends on.
  const header = await getMatchHeader(match.lens_match_id);

  // JSON-LD structured data for search engines
  const seasonYear = Number(match.season);
  const competitionSeason = [
    match.competition ?? header?.competition.name,
    seasonYear ? `${seasonYear}/${String((seasonYear + 1) % 100).padStart(2, "0")}` : null,
  ].filter(Boolean).join(" ");
  const scoreText = played
    ? `${match.home_team} ${match.home_score}-${match.away_score} ${match.away_team}`
    : `${match.home_team} vs ${match.away_team}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: scoreText,
    url: `https://www.flickstat.com/match/${slug}`,
    startDate: match.match_date,
    description: `${scoreText} — ${competitionSeason} match stats, shot map, and analysis.`,
    homeTeam: { "@type": "SportsTeam", name: match.home_team },
    awayTeam: { "@type": "SportsTeam", name: match.away_team },
    location: {
      "@type": "Place",
      name: header?.venue ?? `${match.home_team} home ground`,
    },
  };

  /* ── UPCOMING MATCH: fetch preview data ── */
  if (!played) {
    // This match's own league: with none named, both default to the Premier
    // League, and a La Liga preview lost its table and form comparison.
    const competitionCode = header?.competition.code ?? "EPL";
    const [homeTeamProfile, awayTeamProfile, standings, formTable] = await Promise.all([
      getTeamBySlug(match.home_team_slug),
      getTeamBySlug(match.away_team_slug),
      getLeagueStandings(competitionCode),
      getTeamFormTable(competitionCode),
    ]);

    // Fetch formations and squads in parallel (need lens_team_id first)
    const homeId = homeTeamProfile?.lens_team_id;
    const awayId = awayTeamProfile?.lens_team_id;

    const [homeFormation, awayFormation, homeSquad, awaySquad] = await Promise.all([
      homeId ? getTeamFormation(homeId) : Promise.resolve(null),
      awayId ? getTeamFormation(awayId) : Promise.resolve(null),
      homeId ? getTeamSquad(homeId) : Promise.resolve([]),
      awayId ? getTeamSquad(awayId) : Promise.resolve([]),
    ]);

    const homeStanding = standings.find((s) => s.normalized_name === homeTeamProfile?.normalized_name) ?? null;
    const awayStanding = standings.find((s) => s.normalized_name === awayTeamProfile?.normalized_name) ?? null;
    const homeForm = formTable.find((f) => f.normalized_name === homeTeamProfile?.normalized_name) ?? null;
    const awayForm = formTable.find((f) => f.normalized_name === awayTeamProfile?.normalized_name) ?? null;
    const kickoff = kickoffOf(match.match_date, header);

    return (
      <div className="min-h-screen relative">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(135deg, ${homeColour}15 0%, transparent 40%, transparent 60%, ${awayColour}15 100%)`,
          }}
        />

        <div className="relative max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-4">
          <div className="space-y-6">
            <MatchHeader match={match} header={header} />

            {/* No score does not mean not started: the score arrives with the
                post-match scrape. Past kickoff the preview is stale, so the
                waiting card takes its place. Decided in the browser, because
                this HTML is cached across kickoff (see KickoffGate). */}
            <KickoffGate
              kickoffMs={kickoff.ms}
              before={
                <MatchPreview
                  homeStanding={homeStanding}
                  awayStanding={awayStanding}
                  homeForm={homeForm}
                  awayForm={awayForm}
                  homeFormation={homeFormation}
                  awayFormation={awayFormation}
                  homeSquad={homeSquad}
                  awaySquad={awaySquad}
                  homeColour={homeColour}
                  awayColour={awayColour}
                  homeTeam={match.home_team}
                  awayTeam={match.away_team}
                  homeBadge={match.home_badge_url}
                  awayBadge={match.away_badge_url}
                />
              }
              after={
                <MatchPending
                  kickoffMs={kickoff.ms}
                  kickoffKnown={kickoff.known}
                  kickoffLabel={kickoff.label}
                  hasScore={false}
                  home={sideInfo.home}
                  away={sideInfo.away}
                  matchweek={header?.matchweek ?? null}
                />
              }
            />
          </div>
        </div>
      </div>
    );
  }

  /* ── PLAYED MATCH: fetch stats data ── */
  const [keyEvents, shots, momentumEvents, teamStats, attackRoutes, zoneControl, passNetwork, playerStats, highlight, lineups] = await Promise.all([
    match.ws_match_id ? getMatchKeyEvents(match.ws_match_id) : Promise.resolve([]),
    match.ws_match_id ? getMatchShots(match.ws_match_id) : Promise.resolve([]),
    match.ws_match_id ? getMatchMomentumEvents(match.ws_match_id) : Promise.resolve([]),
    match.ws_match_id ? getMatchTeamStats(match.ws_match_id) : Promise.resolve(null),
    getMatchAttackRoutes(match.lens_match_id),
    getMatchZoneControl(match.lens_match_id),
    match.ws_match_id ? getMatchPassNetwork(match.ws_match_id) : Promise.resolve(null),
    match.ws_match_id ? getMatchPlayerStats(match.ws_match_id) : Promise.resolve([]),
    getMatchHighlight(match.lens_match_id),
    match.ws_match_id ? getMatchLineups(match.ws_match_id) : Promise.resolve(null),
  ]);

  // The score can land before the event scrape does. Until then every card
  // below would be skipped and the tabs would open onto nothing.
  const hasDetail =
    keyEvents.length > 0 ||
    shots.length > 0 ||
    teamStats !== null ||
    !!(lineups?.home && lineups?.away) ||
    !!(attackRoutes?.home && attackRoutes?.away) ||
    zoneControl !== null ||
    passNetwork !== null ||
    playerStats.length > 0;
  const kickoff = kickoffOf(match.match_date, header);

  return (
    <div className="min-h-screen relative">
      {/* Lands a shared `?v=` link on the card it was sent for. */}
      <SharedCardArrival />
      {/* Dual-team ambient glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(135deg, ${homeColour}15 0%, transparent 40%, transparent 60%, ${awayColour}15 100%)`,
        }}
      />

      <div className="relative max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-4">
        <div className="space-y-6">
          {/* Match header: back and share live in its top bar */}
          <MatchHeader match={match} header={header} />

          {/* Highlights card — only renders when a YouTube highlight is attributed */}
          {highlight && <MatchHighlightCard media={highlight} />}

          {!hasDetail && (
            <MatchPending
              kickoffMs={kickoff.ms}
              kickoffKnown={kickoff.known}
              kickoffLabel={kickoff.label}
              hasScore
              home={sideInfo.home}
              away={sideInfo.away}
              matchweek={header?.matchweek ?? null}
            />
          )}

          {/* Tabs */}
          {hasDetail && <MatchTabs
            summaryTab={
              <div className="space-y-6">
                {/* Key events timeline */}
                {keyEvents.length > 0 && (
                  <MatchKeyEvents
                    events={keyEvents}
                    home={sideInfo.home}
                    away={sideInfo.away}
                    score={{ home: match.home_score ?? 0, away: match.away_score ?? 0 }}
                    matchweek={header?.matchweek ?? null}
                  />
                )}

                {/* Lineups: both XIs on one pitch, with goals, cards and subs */}
                {lineups?.home && lineups?.away && (
                  <MatchLineups
                    lineups={lineups}
                    home={sideInfo.home}
                    away={sideInfo.away}
                    score={{ home: match.home_score ?? 0, away: match.away_score ?? 0 }}
                    matchweek={header?.matchweek ?? null}
                  />
                )}

                {/* Key stats — condensed 6-row subset; full version lives in Stats tab */}
                {teamStats && (
                  <StatBars
                    variant="compact"
                    stats={teamStats}
                    homeTeam={match.home_team}
                    awayTeam={match.away_team}
                    homeBadge={match.home_badge_url}
                    awayBadge={match.away_badge_url}
                    homeColour={homeColour}
                    awayColour={awayColour}
                  />
                )}

                {/* Shot map — SPIKE: first Shareable-wrapped viz. If the
                    exported output is pixel-good we'll roll Shareable out to
                    the rest (xG bar, heatmap, pass network, stat cards). */}
                {shots.length > 0 && (
                  <Shareable
                    id="shotmap"
                    filename={`flickstat-shotmap-${match.home_team_slug}-vs-${match.away_team_slug}-${match.match_date}`}
                    shareTitle={`${match.home_team} vs ${match.away_team} — Shot Map`}
                    exportContext={matchExportContext}
                  >
                    <ShotMap
                      shots={shots}
                      homeTeam={match.home_team}
                      awayTeam={match.away_team}
                      homeColour={vizHomeColour}
                      awayColour={vizAwayColour}
                      lineups={match.lineups}
                    />
                  </Shareable>
                )}

                {/* Match momentum — territory tide. Not Shareable-wrapped: a
                    PNG of a playback card only captures one frame, so sharing
                    waits until we can export the animation itself. */}
                {(shots.length > 0 || keyEvents.length > 0) && (
                  <MatchMomentumTide
                    shots={shots}
                    keyEvents={keyEvents}
                    momentumEvents={momentumEvents}
                    homeTeam={match.home_team}
                    awayTeam={match.away_team}
                    homeBadge={match.home_badge_url}
                    awayBadge={match.away_badge_url}
                    homeColour={vizHomeColour}
                    awayColour={vizAwayColour}
                  />
                )}

                {/* Expected goals: xG, goals against xG, chance quality */}
                {shots.length > 0 && (
                  <MatchExpectedGoals
                    shots={shots}
                    home={sideInfo.home}
                    away={sideInfo.away}
                    score={{ home: match.home_score ?? 0, away: match.away_score ?? 0 }}
                    matchweek={header?.matchweek ?? null}
                  />
                )}
              </div>
            }
            statsTab={
              <div className="space-y-6">
                {/* Broadcast-style stat bars */}
                {teamStats && (
                  <Shareable
                    id="stats"
                    filename={`flickstat-match-stats-${match.home_team_slug}-vs-${match.away_team_slug}-${match.match_date}`}
                    shareTitle={`${match.home_team} vs ${match.away_team} — Match Stats`}
                    exportContext={matchExportContext}
                  >
                    <StatBars
                      stats={teamStats}
                      homeTeam={match.home_team}
                      awayTeam={match.away_team}
                      homeBadge={match.home_badge_url}
                      awayBadge={match.away_badge_url}
                      homeColour={homeColour}
                      awayColour={awayColour}
                    />
                  </Shareable>
                )}

                {/* How they attacked: routes into the final third (0165) */}
                {attackRoutes?.home && attackRoutes?.away && (
                  <Shareable
                    id="final-third"
                    filename={`flickstat-final-third-${match.home_team_slug}-vs-${match.away_team_slug}-${match.match_date}`}
                    shareTitle={`${match.home_team} vs ${match.away_team}: How They Attacked`}
                    exportContext={matchExportContext}
                  >
                    <MatchAttackRoutes
                      routes={attackRoutes}
                      home={sideInfo.home}
                      away={sideInfo.away}
                      score={{ home: match.home_score ?? 0, away: match.away_score ?? 0 }}
                      matchweek={header?.matchweek ?? null}
                    />
                  </Shareable>
                )}

                {/* Zone dominance: who had the ball where */}
                {zoneControl && (
                  <Shareable
                    id="zone-dominance"
                    filename={`flickstat-zone-dominance-${match.home_team_slug}-vs-${match.away_team_slug}-${match.match_date}`}
                    shareTitle={`${match.home_team} vs ${match.away_team}: Zone Dominance`}
                    exportContext={matchExportContext}
                  >
                    <MatchZoneDominance
                      data={zoneControl}
                      home={sideInfo.home}
                      away={sideInfo.away}
                      score={{ home: match.home_score ?? 0, away: match.away_score ?? 0 }}
                      matchweek={header?.matchweek ?? null}
                    />
                  </Shareable>
                )}

                {/* Pass networks */}
                {passNetwork && (
                  <Shareable
                    id="pass-network"
                    filename={`flickstat-pass-network-${match.home_team_slug}-vs-${match.away_team_slug}-${match.match_date}`}
                    shareTitle={`${match.home_team} vs ${match.away_team} — Pass Networks`}
                    exportContext={matchExportContext}
                  >
                    <MatchPassNetwork
                      passNetwork={passNetwork}
                      homeTeam={match.home_team}
                      awayTeam={match.away_team}
                      homeBadge={match.home_badge_url}
                      awayBadge={match.away_badge_url}
                      homeColour={homeColour}
                      awayColour={awayColour}
                      homeScore={match.home_score}
                      awayScore={match.away_score}
                    />
                  </Shareable>
                )}

                {/* Player comparison scatter */}
                {playerStats.length > 0 && (
                  <Shareable
                    id="player-comparison"
                    filename={`flickstat-player-comparison-${match.home_team_slug}-vs-${match.away_team_slug}-${match.match_date}`}
                    shareTitle={`${match.home_team} vs ${match.away_team} — Player Comparison`}
                    exportContext={matchExportContext}
                  >
                    <PlayerScatter
                      players={playerStats}
                      homeTeam={match.home_team}
                      awayTeam={match.away_team}
                      homeBadge={match.home_badge_url}
                      awayBadge={match.away_badge_url}
                      homeColour={homeColour}
                      awayColour={awayColour}
                      homeScore={match.home_score}
                      awayScore={match.away_score}
                    />
                  </Shareable>
                )}
              </div>
            }
          />}
        </div>
      </div>
    </div>
  );
}
