import { PassNetwork } from "@/components/team/pass-network";
import { GoalTimingChart } from "@/components/team/goal-timing-chart";
import { ChanceHeatmap } from "@/components/team/chance-heatmap";
import { PressingZoneHeatmap } from "@/components/team/pressing-zone-heatmap";
import { PressHeightTable } from "@/components/team/press-height-table";
import { PpdaTable } from "@/components/team/ppda-table";
import { FoulMatrix } from "@/components/team/foul-matrix";
import { Shareable } from "@/components/ui/shareable";
import { WcComingSoon } from "@/components/world-cup/wc-coming-soon";
import { getWcTeamAnalytics } from "@/lib/queries/wc/team-analysis";
import type { WcTeamProfile } from "@/types/wc";

/**
 * Team analytics tab for the WC nation page — the team-side analogue of the EPL
 * team analytics, aggregated over the nation's tournament matches (WhoScored
 * events) via get_wc_team_analytics: Pass Network, Goal Timing, Chance Creation,
 * Pressing Zones. Each is Shareable and tagged `wc-team`, so it refreshes each
 * pipeline run. (League-wide comparison panels — press height / foul matrix —
 * are deferred like the player radar.) Empty-state until the nation has played.
 */

export async function WcTeamAnalytics({ team, accent }: { team: WcTeamProfile; accent: string }) {
  const a = await getWcTeamAnalytics(team.lens_wc_team_id);

  const hasAny =
    !!a &&
    (a.chance_creation.length > 0 ||
      a.goal_timing.length > 0 ||
      a.pass_network.players.length > 0 ||
      a.pressing_zones.length > 0);

  if (!a || !hasAny) {
    return (
      <WcComingSoon
        title="Team analytics"
        description="Shot maps, pass networks, xG and momentum — populated once matches are played."
        footer="Live once the tournament begins"
      />
    );
  }

  const name = team.country_name;
  const context = (
    <>
      <span>{name}</span>
      <span>·</span>
      <span>World Cup 2026</span>
    </>
  );

  return (
    <div className="space-y-6">
      {a.pass_network.players.length > 0 && (
        <Shareable filename={`flickstat-wc-${team.normalized_name}-pass-network`} shareTitle={`${name} — Pass Network`} exportContext={context}>
          <PassNetwork
            players={a.pass_network.players}
            connections={a.pass_network.connections}
            teamName={name}
            teamColour={accent}
            competitionLabel="World Cup 2026"
          />
        </Shareable>
      )}

      {a.pressing_zones.length > 0 && (
        <Shareable filename={`flickstat-wc-${team.normalized_name}-pressing-zones`} shareTitle={`${name} — Pressing Zones`} exportContext={context}>
          <PressingZoneHeatmap actions={a.pressing_zones} teamName={name} teamColour={accent} pressRank={a.press_rank} />
        </Shareable>
      )}

      {a.chance_creation.length > 0 && (
        <Shareable filename={`flickstat-wc-${team.normalized_name}-chance-creation`} shareTitle={`${name} — Chance Creation`} exportContext={context}>
          <ChanceHeatmap chances={a.chance_creation} teamName={name} teamColour={accent} />
        </Shareable>
      )}

      {a.goal_timing.length > 0 && (
        <Shareable filename={`flickstat-wc-${team.normalized_name}-goal-timing`} shareTitle={`${name} — Goal Timing`} exportContext={context}>
          <GoalTimingChart bands={a.goal_timing} teamName={name} teamColour={accent} />
        </Shareable>
      )}

      {a.press_height.length > 0 && (
        <Shareable filename={`flickstat-wc-${team.normalized_name}-press-height`} shareTitle={`${name} — Press Height`} exportContext={context}>
          <PressHeightTable rows={a.press_height} currentTeamName={name} teamColour={accent} competitionLabel="World Cup 2026" />
        </Shareable>
      )}

      {a.ppda_board.length > 0 && (
        <Shareable filename={`flickstat-wc-${team.normalized_name}-ppda`} shareTitle={`${name} — PPDA`} exportContext={context}>
          <PpdaTable rows={a.ppda_board} currentTeamName={name} teamColour={accent} />
        </Shareable>
      )}

      {a.foul_data.length > 0 && (
        <Shareable filename={`flickstat-wc-${team.normalized_name}-fouls`} shareTitle={`${name} — Fouls`} exportContext={context}>
          <FoulMatrix data={a.foul_data} currentTeamName={name} teamColour={accent} />
        </Shareable>
      )}
    </div>
  );
}
