import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { HeatmapZones } from "@/components/player/heatmap-zones";
import { PassMapFlow } from "@/components/player/pass-map-flow";
import { DefensiveActionsMap } from "@/components/player/defensive-actions-map";
import { ShotMapFull } from "@/components/player/shot-map-full";
import { SaveMapFull } from "@/components/player/save-map-full";
import { FplPlayerCard } from "@/components/player/fpl/fpl-player-card";
import { PriceBoard } from "@/components/fantasy/prices/price-board";
import { MatchPassNetwork } from "@/components/match/match-pass-network";
import { MatchAttackRoutes } from "@/components/match/match-attack-routes";
import { MatchZoneDominance } from "@/components/match/match-zone-dominance";
import { ShotMap as MatchShotMap } from "@/components/match/shot-map";
import { PlayerScatter as MatchPlayerScatter } from "@/components/match/player-scatter";
import { MatchKeyEvents } from "@/components/match/match-key-events";
import { MatchLineups } from "@/components/match/match-lineups";
import { MatchHeader } from "@/components/match/match-header";
import { MatchExpectedGoals } from "@/components/match/match-expected-goals";
import { MatchMomentumTide } from "@/components/match/match-momentum-tide";
import { StatBars } from "@/components/match/stat-bars";
import { TeamPressingZones } from "@/components/team/team-pressing-zones";
import { TeamPressingBoard } from "@/components/team/team-pressing-board";
import { TeamFoulBoard } from "@/components/team/team-foul-board";
import { PassNetwork as TeamPassNetwork } from "@/components/team/pass-network";
import { TeamChanceCreation } from "@/components/team/team-chance-creation";
import { TeamGoalTiming } from "@/components/team/team-goal-timing";
import { SeasonTrajectory } from "@/components/team/season-trajectory";
import { TeamStandings } from "@/components/team/team-standings";
import { TeamFixtures } from "@/components/team/team-fixtures";
import { SquadList } from "@/components/team/squad-list";
import { TeamHeader } from "@/components/team/team-header";
import { FormationPitch } from "@/components/team/formation-pitch";
import { EmbedFrame } from "@/components/viz-embed/embed-frame";
import { RENDER_SIZES, type RenderSize } from "@/lib/viz/common";
import { cleanParams, getViz, vizLinks } from "@/lib/viz/registry";
import type { PlayerHeatmapData } from "@/lib/viz/player-heatmap";
import type { PlayerPassMapData } from "@/lib/viz/player-pass-map";
import type { PlayerDefensiveMapData } from "@/lib/viz/player-defensive-map";
import type { PlayerShotMapData } from "@/lib/viz/player-shot-map";
import type { PlayerSaveMapData } from "@/lib/viz/player-save-map";
import type { PlayerFplData } from "@/lib/viz/player-fpl";
import type { FplPriceBoardData } from "@/lib/viz/fpl-price-board";
import type { PassNetworkData } from "@/lib/viz/match-pass-network";
import type { AttackRoutesData } from "@/lib/viz/match-attack-routes";
import type { ZoneDominanceData } from "@/lib/viz/match-zone-dominance";
import type { MatchShotMapData } from "@/lib/viz/match-shot-map";
import type { ScatterData } from "@/lib/viz/match-player-scatter";
import type { KeyEventsData } from "@/lib/viz/match-key-events";
import type { LineupsData } from "@/lib/viz/match-lineups";
import type { ExpectedGoalsData, HeaderData, MomentumData, StatsData } from "@/lib/viz/match-static";
import type { PressingZonesData } from "@/lib/viz/team-pressing-zones";
import type { FoulBoardData, PressingBoardData } from "@/lib/viz/team-boards";
import type { TeamPassNetworkData } from "@/lib/viz/team-pass-network";
import type { ChanceCreationData } from "@/lib/viz/team-chance-creation";
import type { GoalTimingData } from "@/lib/viz/team-goal-timing";
import type { FixturesData, FormationData, SquadData, StandingsData as TeamStandingsData, TeamHeaderData, TrajectoryData } from "@/lib/viz/team-more";

/* ═══════════════════════════════════════════════════════════
   /embed/{viz}/{slug}?filters

   A Flickstat card on its own, for an iframe on someone else's page, opened
   with the requested filters already set (docs/VIZ_API_MCP_PLAN.md 3.1).
   The root layout drops the site chrome on this path (ChromeGate), and
   next.config.ts lets any site frame it.

   ?render=static is the PNG renderer's view of the same card: the export
   layout Shareable uses, no live footer. Not a filter, and not documented
   for embedders.
   ═══════════════════════════════════════════════════════════ */

export const metadata: Metadata = {
  title: "FlickStat",
  // The card lives on its own page; the embed copy must not compete with it.
  robots: { index: false, follow: true },
};

// One stub prebuilt, every other embed rendered on request: the same lazy
// pattern as /match/[slug] and /player/[slug]. It is also what lets the root
// layout's ChromeGate read the pathname at prerender; a route with no params
// at all makes Next prerender an unknown-path shell, where it cannot.
export function generateStaticParams() {
  return [{ viz: "player-heatmap", slug: "elliot-anderson" }];
}

interface PageProps {
  params: Promise<{ viz: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default function EmbedPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <EmbedContent {...props} />
    </Suspense>
  );
}

async function EmbedContent({ params, searchParams }: PageProps) {
  const { viz, slug } = await params;
  const sp = await searchParams;
  const spec = getViz(viz);
  if (!spec) notFound();

  const raw: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(sp)) raw[k] = Array.isArray(v) ? v[0] : v;
  const filters = cleanParams(spec, raw);

  const result = await spec.load(slug, filters);
  if (!result.ok) {
    if (result.status === 404) notFound();
    return <EmbedError message={result.error} />;
  }

  const mode = raw.render === "static" ? "static" : "live";
  const size = (raw.size && raw.size in RENDER_SIZES ? raw.size : "wide") as RenderSize;
  const links = vizLinks(spec, slug, filters, spec.pagePath(slug, result.data));

  const card = cardFor(spec.id, result.data);
  if (!card) notFound();
  // Match and team cards carry their own context line; player cards are
  // named by the player, as Shareable's export on the player page.
  const d = result.data as { context?: string[]; player?: { name: string; team: string | null; position: string | null } };
  const context = d.context ?? [d.player?.name, d.player?.team, d.player?.position].filter((x): x is string => !!x);
  return (
    <EmbedFrame
      mode={mode}
      context={context}
      pageUrl={links.page_url}
      minHeight={mode === "static" ? RENDER_SIZES[size].minHeight || undefined : undefined}
    >
      {card}
    </EmbedFrame>
  );
}

/** The site's own component for each registry card, with its props. */
function cardFor(id: string, data: unknown): React.ReactNode | null {
  switch (id) {
    case "player-heatmap":
      return <HeatmapZones {...(data as PlayerHeatmapData).props} />;
    case "player-pass-map":
      return <PassMapFlow {...(data as PlayerPassMapData).props} />;
    case "player-defensive-map":
      return <DefensiveActionsMap {...(data as PlayerDefensiveMapData).props} />;
    case "player-shot-map":
      return <ShotMapFull {...(data as PlayerShotMapData).props} />;
    case "player-save-map":
      return <SaveMapFull {...(data as PlayerSaveMapData).props} />;
    case "player-fpl":
      return <FplPlayerCard profile={(data as PlayerFplData).props.profile} />;
    case "fpl-price-board": {
      const { board, now, initial } = (data as FplPriceBoardData).props;
      return <PriceBoard board={board} now={now} signedIn={false} initialWatchlist={null} squad={{ state: "unlinked" }} initialView="all" initial={initial} readOnly />;
    }
    case "match-pass-network":
      return <MatchPassNetwork {...(data as PassNetworkData).props} />;
    case "match-attack-routes":
      return <MatchAttackRoutes {...(data as AttackRoutesData).props} />;
    case "match-zone-dominance":
      return <MatchZoneDominance {...(data as ZoneDominanceData).props} />;
    case "match-shot-map":
      return <MatchShotMap {...(data as MatchShotMapData).props} />;
    case "match-player-scatter":
      return <MatchPlayerScatter {...(data as ScatterData).props} />;
    case "match-key-events":
      return <MatchKeyEvents {...(data as KeyEventsData).props} />;
    case "match-lineups":
      return <MatchLineups {...(data as LineupsData).props} />;
    case "match-header":
      return <MatchHeader {...(data as HeaderData).props} />;
    case "match-expected-goals":
      return <MatchExpectedGoals {...(data as ExpectedGoalsData).props} />;
    case "match-momentum":
      return <MatchMomentumTide {...(data as MomentumData).props} />;
    case "match-stats":
      return <StatBars {...(data as StatsData).props} />;
    case "team-pressing-zones":
      return <TeamPressingZones {...(data as PressingZonesData).props} />;
    case "team-pressing-board":
      return <TeamPressingBoard {...(data as PressingBoardData).props} />;
    case "team-foul-board":
      return <TeamFoulBoard {...(data as FoulBoardData).props} />;
    case "team-pass-network":
      return <TeamPassNetwork {...(data as TeamPassNetworkData).props} />;
    case "team-chance-creation":
      return <TeamChanceCreation {...(data as ChanceCreationData).props} />;
    case "team-goal-timing":
      return <TeamGoalTiming {...(data as GoalTimingData).props} />;
    case "team-season-trajectory":
      return <SeasonTrajectory {...((data as TrajectoryData).props as unknown as React.ComponentProps<typeof SeasonTrajectory>)} />;
    case "team-standings":
      return <TeamStandings {...((data as TeamStandingsData).props as unknown as React.ComponentProps<typeof TeamStandings>)} />;
    case "team-fixtures":
      return <TeamFixtures {...((data as FixturesData).props as unknown as React.ComponentProps<typeof TeamFixtures>)} />;
    case "team-squad":
      return <SquadList {...((data as SquadData).props as unknown as React.ComponentProps<typeof SquadList>)} />;
    case "team-header":
      return <TeamHeader {...((data as TeamHeaderData).props as unknown as React.ComponentProps<typeof TeamHeader>)} />;
    case "team-formation":
      return <FormationPitch {...((data as FormationData).props as unknown as React.ComponentProps<typeof FormationPitch>)} />;
    default:
      return null;
  }
}

function EmbedError({ message }: { message: string }) {
  return (
    <div data-embed-root="" className="bg-bg-primary p-6">
      <p className="text-body-medium text-text-muted">{message}</p>
    </div>
  );
}
