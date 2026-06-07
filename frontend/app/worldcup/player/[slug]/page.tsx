import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getAllPlayerSlugs, getPlayerBySlug, getPlayerShots, getPlayerEventStats, getPlayerHeatmap, getPlayerTouchEvents, getPlayerPasses, getPlayerDefensiveActions, getGoalkeeperEvents, getPlayerRadar, getPlayerLongBallStats, getPlayerAppearanceStats, getTeamsForBadges } from "@/lib/queries/player";
import { getCompareCandidates } from "@/lib/queries/compare";
import { calculateDerivedStats } from "@/lib/utils/stats";
import { classifyPosition, longToShort } from "@/lib/utils/position";
import { PlayerHeader } from "@/components/player/player-header";
import { CompareButton } from "@/components/compare/compare-button";
import { SeasonStatsTable } from "@/components/player/season-stats-table";
import { KeyStatsStrip } from "@/components/player/key-stats-strip";
import { ShotMapFull } from "@/components/player/shot-map-full";
import { AdvancedStats } from "@/components/player/advanced-stats";
import { TouchHeatmap } from "@/components/player/touch-heatmap";
import { PassMap } from "@/components/player/pass-map";
import { DefensiveActionsMap } from "@/components/player/defensive-actions-map";
import { GkSaveMap } from "@/components/player/gk-save-map";
import { GkActionBreakdown } from "@/components/player/gk-action-breakdown";
import { GkSweeperMap } from "@/components/player/gk-sweeper-map";
import { RadarChart } from "@/components/player/radar-chart";
import { Shareable } from "@/components/ui/shareable";
import { WcTrophyCabinet } from "@/components/world-cup/wc-trophy-cabinet";
import { getWcPlayerExtras } from "@/lib/queries/wc/players";
import wcGroups from "@/lib/constants/wc-groups.json";

interface PageProps {
  params: Promise<{ slug: string }>;
}

// Nation colours keyed by normalized nationality, built once from the WC groups
// data. Lets the WC player page theme itself with the player's national-team
// colours instead of their club colours. Keyed by both normalized_name and
// country_name so lookups resolve regardless of which spelling player data uses.
const WC_COLOURS_BY_COUNTRY: Record<string, { primary: string | null; secondary: string | null }> = (() => {
  const map: Record<string, { primary: string | null; secondary: string | null }> = {};
  for (const group of wcGroups.groups) {
    for (const team of group.teams) {
      const entry = { primary: team.colour_primary, secondary: team.colour_secondary };
      for (const key of [team.normalized_name, team.country_name]) {
        if (key) map[key.trim().toLowerCase()] = entry;
      }
    }
  }
  return map;
})();

// Tailwind --color-accent. Final fallback when a nation has no primary/secondary.
const WC_ACCENT_FALLBACK = "#FF4F38";

/** colour_primary → colour_secondary → accent, matched by nationality. */
function getWorldCupTeamColour(nationality: string | null | undefined): string {
  const key = (nationality ?? "").trim().toLowerCase();
  const entry = WC_COLOURS_BY_COUNTRY[key];
  return entry?.primary ?? entry?.secondary ?? WC_ACCENT_FALLBACK;
}

export async function generateStaticParams() {
  const slugs = await getAllPlayerSlugs();
  return slugs.map((slug) => ({ slug }));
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

export default async function PlayerPage({ params }: PageProps) {
  const { slug } = await params;
  const player = await getPlayerBySlug(slug);

  if (!player) {
    notFound();
  }

  const positionCategory = classifyPosition(player.positions_ws, player.position);

  // Fetch shots, event stats, heatmap grid, touch events, passes,
  // defensive actions, and the compare-modal candidate list in parallel.
  // Compare candidates are scoped to the same position bucket as the
  // current player so cross-bucket comparisons (which the route would
  // refuse anyway) aren't even reachable from the UI.
  const [shots, eventStats, heatmapCells, touchEvents, passes, defensiveActions, radarData, longBalls, appearanceStats, teams, compareCandidates, wcExtras] = await Promise.all([
    player.player_id_us ? getPlayerShots(player.player_id_us) : Promise.resolve([]),
    getPlayerEventStats(player.lens_player_id),
    getPlayerHeatmap(player.lens_player_id),
    getPlayerTouchEvents(player.lens_player_id),
    getPlayerPasses(player.lens_player_id),
    getPlayerDefensiveActions(player.lens_player_id),
    getPlayerRadar(player.lens_player_id),
    getPlayerLongBallStats(player.lens_player_id),
    getPlayerAppearanceStats(player.lens_player_id),
    getTeamsForBadges(),
    getCompareCandidates(),
    getWcPlayerExtras(player.lens_player_id),
  ]);

  // Authoritative WC squad nation — single, clean value that always resolves a
  // badge/colour, unlike the EPL `players.nationality` (which lists every
  // citizenship, ~41% multi-country). Fall back to the EPL value if this EPL
  // player has no WC squad row.
  const wcNationality = wcExtras.nationality ?? player.nationality;
  const wcPlayer = { ...player, nationality: wcNationality };

  // Fetch GK events only for goalkeepers
  const gkEvents = positionCategory === "Goalkeeper"
    ? await getGoalkeeperEvents(player.lens_player_id)
    : [];

  const gkSaves = gkEvents.filter((e) => e.event_type === "Save");
  const gkSweepers = gkEvents.filter((e) => e.event_type === "KeeperSweeper");

  const derivedStats = calculateDerivedStats(player, shots);

  // Shot map visibility rules per position
  const showShotMap =
    positionCategory === "Forward" ||
    (positionCategory === "Midfielder" && (eventStats?.total_shots_event ?? 0) >= 15) ||
    (positionCategory === "Defender" && (eventStats?.total_shots_event ?? 0) >= 15);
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

  // Nation colour (primary → secondary → accent) themes the whole WC player
  // page — ambient background glow plus every viz accent — instead of the
  // player's club colour.
  const teamColour = getWorldCupTeamColour(wcNationality);

  // JSON-LD structured data for search engines
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: player.name,
    url: `https://www.flickstat.com/player/${slug}`,
    description: `${player.name} stats, shot map, heatmap, and advanced analytics for ${player.team_name} — Premier League 2025/26.`,
    memberOf: {
      "@type": "SportsTeam",
      name: player.team_name,
    },
    ...(player.badge_url && { image: player.badge_url }),
  };

  return (
    <div className="min-h-screen relative">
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

      {/* World Cup SVG background image layer */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03] mix-blend-lighten"
        style={{
          backgroundImage: "url('/2026_FIFA_World_Cup.svg')",
          backgroundPosition: "center 200px",
          backgroundSize: "900px",
          backgroundRepeat: "no-repeat",
        }}
      />

      <div className="relative max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-4">
      {/* Back link and World Cup logo banner */}
      <div className="flex items-center justify-between mb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-text-muted text-sm hover:text-accent transition-colors"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            className="shrink-0"
          >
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
        <div className="flex items-center gap-2">
          <img
            src="/2026_FIFA_World_Cup.svg"
            alt="FIFA World Cup 2026"
            className="h-8 w-auto opacity-80"
          />
          <span className="text-[11px] font-bold tracking-wider text-white/50 uppercase">
            World Cup 2026
          </span>
        </div>
      </div>

      <div className="space-y-6 stagger-children">
        {/* Player header with gradient */}
        <PlayerHeader player={wcPlayer} isWorldCup={true} />

        {/* Compare entry point — opens a search modal scoped to the
            current player's position bucket. Sits directly under the
            header so it's the first interactive surface after meta. */}
        <CompareButton
          currentPlayerSlug={slug}
          currentPlayerName={player.name}
          positionCategory={positionCategory}
          candidates={compareCandidates}
          teamColour={teamColour}
        />

        {/* Key numbers strip — position-aware */}
        <KeyStatsStrip
          player={player}
          positionCategory={positionCategory}
          eventStats={eventStats}
          teamColour={teamColour}
        />

        {/* Radar chart — shown for all positions when data available.
            Players with fewer than 900 mins (~10 full matches) are excluded
            from mv_player_radar to prevent small-sample outliers from
            landing in inflated percentiles. We show a placeholder card so
            users understand why no radar is rendered. */}
        {radarData && (radarData.full || radarData.percentiles) ? (
          <Shareable
            filename={`flickstat-radar-${slug}`}
            shareTitle={`${player.name} — Player Radar`}
            bgColor="#0a0a0a"
            // Match RadarChart's own `lg:max-w-md` so the Shareable wrapper
            // doesn't stretch wider than the card. Without this the share
            // button sits far to the right of the radar and html-to-image
            // captures a landscape frame with a large empty area.
            className="lg:max-w-md"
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
            <RadarChart
              radarData={radarData}
              playerName={player.name}
              positionCategory={positionCategory}
              teamColour={teamColour}
            />
          </Shareable>
        ) : (
          <div className="lg:max-w-md">
            <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
              Player Radar
            </h2>
            <div
              className="rounded-[var(--radius-card)] border border-white/[0.06] p-5"
              style={{ background: "#0a0a0a" }}
            >
              <p className="text-[#e8e8e8] text-[15px] font-medium mb-1">
                Not enough minutes yet
              </p>
              <p className="text-white/45 text-[12px] leading-relaxed">
                {player.minutes_us != null ? `${player.minutes_us} minutes played` : "Limited minutes played"} · radar requires at least 10 full matches (900 minutes) this season so per-90 percentiles stay honest for low-sample players.
              </p>
            </div>
          </div>
        )}

        {/* Goalkeeper report — 3 separate cards */}
        {positionCategory === "Goalkeeper" && gkSaves.length > 0 && (
          <GkSaveMap saves={gkSaves} playerName={player.name} teamColour={teamColour} />
        )}
        {positionCategory === "Goalkeeper" && eventStats && (
          <GkActionBreakdown eventStats={eventStats} />
        )}
        {positionCategory === "Goalkeeper" && gkSweepers.length > 0 && (
          <GkSweeperMap sweepers={gkSweepers} playerName={player.name} teamColour={teamColour} />
        )}

        {/* Visualizations — flowing 2-col grid on lg+ so items fill without gaps */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Shot map — conditional based on position. Wrapped in Shareable
              so users can save/share the current filter state as a watermarked
              PNG. Context header on export shows player + team + position. */}
          {showShotMap && shots.length > 0 && (
            <Shareable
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
              <ShotMapFull shots={shots} playerName={player.name} teamColour={teamColour} teamName={player.team_name} teams={teams} />
            </Shareable>
          )}

          {/* Touch heatmap — shown for all positions. Wrapped in Shareable
              so the user's current filter state (All / Ball Progression /
              etc.) is captured in the shared image. */}
          <Shareable
            filename={`flickstat-heatmap-${slug}`}
            shareTitle={`${player.name} — Heatmap`}
            bgColor="#0a0a0a"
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
            <TouchHeatmap
              initialCells={heatmapCells}
              touchEvents={touchEvents}
              playerName={player.name}
              lensPlayerId={player.lens_player_id}
              isGoalkeeper={positionCategory === "Goalkeeper"}
              teamName={player.team_name}
              teams={teams}
            />
          </Shareable>

          {/* Pass map — shown for all outfield positions. Wrapped in Shareable;
              same export-context shape as the shot map above. */}
          {passes.length > 0 && (
            <Shareable
              filename={`flickstat-passmap-${slug}`}
              shareTitle={`${player.name} — Pass Map`}
              // PassMap card is #0a0a0a — match so exports don't show a
              // lighter frame around the dark card.
              bgColor="#0a0a0a"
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
              <PassMap
                passes={passes}
                playerName={player.name}
                teamColour={teamColour}
                teamName={player.team_name}
                teams={teams}
              />
            </Shareable>
          )}

          {/* Defensive actions map — conditional based on position + threshold.
              Wrapped in Shareable so the user's selected action-type filter
              and match filter state are captured in the shared image. */}
          {showDefensiveMap && defensiveActions.length > 0 && (
            <Shareable
              filename={`flickstat-defensive-${slug}`}
              shareTitle={`${player.name} — Defensive Actions`}
              bgColor="#0a0a0a"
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
              <DefensiveActionsMap
                actions={defensiveActions}
                playerName={player.name}
                teamColour={teamColour}
                teamName={player.team_name}
                eventStats={eventStats}
                teams={teams}
              />
            </Shareable>
          )}
        </div>

        {/* Advanced derived stats — position-aware, per-90 normalised, with percentile bars */}
        <AdvancedStats
          stats={derivedStats}
          positionCategory={positionCategory}
          eventStats={eventStats}
          longBalls={longBalls}
          appearanceStats={appearanceStats}
          minutes={player.minutes_us}
          radarData={radarData}
          teamColour={teamColour}
        />

        {/* Trophy cabinet — WC legends only (renders nothing for non-legends) */}
        <WcTrophyCabinet honours={wcExtras.honours} teamColour={teamColour} />
      </div>
      </div>
    </div>
  );
}
