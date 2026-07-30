import { PassNetwork } from "@/components/team/pass-network";
import { PressingZoneHeatmap } from "@/components/team/pressing-zone-heatmap";
import { PressHeightTable } from "@/components/team/press-height-table";
import { PpdaTable } from "@/components/team/ppda-table";
import { Shareable } from "@/components/ui/shareable";
import { getWcTeamAnalytics } from "@/lib/queries/wc/team-analysis";
import type { TeamPrematchProfile } from "@/lib/queries/wc/prematch";

/**
 * Pre-match tactical breakdown — side-by-side pass networks + pressing zones
 * for both teams, plus the tournament-wide press height comparison table.
 * Reuses the same viz components as the team page, just presented in a
 * comparative layout. Renders nothing if neither team has analytics data yet.
 */

export async function WcTacticalBreakdown({
  home,
  away,
  homeColour,
  awayColour,
}: {
  home: TeamPrematchProfile;
  away: TeamPrematchProfile;
  homeColour: string;
  awayColour: string;
}) {
  const [homeAnalytics, awayAnalytics] = await Promise.all([
    getWcTeamAnalytics(home.lens_wc_team_id),
    getWcTeamAnalytics(away.lens_wc_team_id),
  ]);

  const homeHasNetwork = (homeAnalytics?.pass_network.players.length ?? 0) > 0;
  const awayHasNetwork = (awayAnalytics?.pass_network.players.length ?? 0) > 0;
  const homeHasPressing = (homeAnalytics?.pressing_zones.length ?? 0) > 0;
  const awayHasPressing = (awayAnalytics?.pressing_zones.length ?? 0) > 0;
  const hasPressHeight =
    (homeAnalytics?.press_height.length ?? 0) > 0 ||
    (awayAnalytics?.press_height.length ?? 0) > 0;
  const hasPpda =
    (homeAnalytics?.ppda_board.length ?? 0) > 0 ||
    (awayAnalytics?.ppda_board.length ?? 0) > 0;

  if (!homeHasNetwork && !awayHasNetwork && !homeHasPressing && !awayHasPressing && !hasPpda) {
    return null;
  }

  return (
    <section className="space-y-6">
      <p className="font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/40">
        Tactical preview
      </p>

      {/* Pass Networks — side by side */}
      {(homeHasNetwork || awayHasNetwork) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {homeHasNetwork && homeAnalytics && (
            <Shareable
              filename={`flickstat-wc-prematch-${home.country_name.toLowerCase()}-pass-network`}
              shareTitle={`${home.country_name} — Pass Network`}
            >
              <PassNetwork
                players={homeAnalytics.pass_network.players}
                connections={homeAnalytics.pass_network.connections}
                teamName={home.country_name}
                teamColour={homeColour}
                competitionLabel="World Cup 2026"
              />
            </Shareable>
          )}
          {awayHasNetwork && awayAnalytics && (
            <Shareable
              filename={`flickstat-wc-prematch-${away.country_name.toLowerCase()}-pass-network`}
              shareTitle={`${away.country_name} — Pass Network`}
            >
              <PassNetwork
                players={awayAnalytics.pass_network.players}
                connections={awayAnalytics.pass_network.connections}
                teamName={away.country_name}
                teamColour={awayColour}
                competitionLabel="World Cup 2026"
              />
            </Shareable>
          )}
        </div>
      )}

      {/* Pressing Zones — side by side */}
      {(homeHasPressing || awayHasPressing) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {homeHasPressing && homeAnalytics && (
            <Shareable
              filename={`flickstat-wc-prematch-${home.country_name.toLowerCase()}-pressing`}
              shareTitle={`${home.country_name} — Pressing Zones`}
            >
              <PressingZoneHeatmap
                actions={homeAnalytics.pressing_zones}
                teamName={home.country_name}
                teamColour={homeColour}
                pressRank={homeAnalytics.press_rank}
              />
            </Shareable>
          )}
          {awayHasPressing && awayAnalytics && (
            <Shareable
              filename={`flickstat-wc-prematch-${away.country_name.toLowerCase()}-pressing`}
              shareTitle={`${away.country_name} — Pressing Zones`}
            >
              <PressingZoneHeatmap
                actions={awayAnalytics.pressing_zones}
                teamName={away.country_name}
                teamColour={awayColour}
                pressRank={awayAnalytics.press_rank}
              />
            </Shareable>
          )}
        </div>
      )}

      {/* Press Height Table — tournament-wide comparison (show the one with more data) */}
      {hasPressHeight && (
        <Shareable
          filename="flickstat-wc-prematch-press-height"
          shareTitle="World Cup 2026 — Press Height"
        >
          <PressHeightTable
            rows={homeAnalytics?.press_height ?? awayAnalytics?.press_height ?? []}
            currentTeamName={home.country_name}
            teamColour={homeColour}
            competitionLabel="World Cup 2026"
            highlightTeams={[
              { name: home.country_name, colour: homeColour },
              { name: away.country_name, colour: awayColour },
            ]}
          />
        </Shareable>
      )}

      {/* PPDA Table — tournament-wide pressing-intensity comparison */}
      {hasPpda && (
        <Shareable
          filename="flickstat-wc-prematch-ppda"
          shareTitle="World Cup 2026 — PPDA"
        >
          <PpdaTable
            rows={homeAnalytics?.ppda_board ?? awayAnalytics?.ppda_board ?? []}
            currentTeamName={home.country_name}
            teamColour={homeColour}
            highlightTeams={[
              { name: home.country_name, colour: homeColour },
              { name: away.country_name, colour: awayColour },
            ]}
          />
        </Shareable>
      )}
    </section>
  );
}
