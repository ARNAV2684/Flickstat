import { ShotMapFull } from "@/components/player/shot-map-full";
import { PassMap } from "@/components/player/pass-map";
import { TouchHeatmap } from "@/components/player/touch-heatmap";
import { DefensiveActionsMap } from "@/components/player/defensive-actions-map";
import { GkSaveMap } from "@/components/player/gk-save-map";
import { SaveMapFull } from "@/components/player/save-map-full";
import { GkSweeperMap } from "@/components/player/gk-sweeper-map";
import { GkActionBreakdown } from "@/components/player/gk-action-breakdown";
import { Shareable } from "@/components/ui/shareable";
import { WcMapsPlaceholder } from "@/components/wc/wc-maps-placeholder";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import {
  getWcPlayerShots,
  getWcPlayerPasses,
  getWcPlayerTouchEvents,
  getWcPlayerDefensiveActions,
  getWcGoalkeeperEvents,
  getWcGoalkeeperShotsFaced,
  getWcPlayerEventStats,
  getWcTeamBadges,
} from "@/lib/queries/wc/player-analysis";
import type { WcPlayerProfile } from "@/types/wc";

const WC_LABEL = "World Cup 2026";
const NEUTRAL = "#9ca3af";

/**
 * Per-tournament event maps for the WC player page — the player-side analogue
 * of the match page's analysis section. Reuses the EPL player viz components,
 * fed by `lib/queries/wc/player-analysis` (this player's BSD shots + WhoScored
 * events across all their WC matches). Goalkeepers get the keeper maps (save /
 * sweeper / action breakdown) instead of the shot/pass/defensive set; both get
 * the touch heatmap. Each map is Shareable and tagged `wc-player`, so the live
 * pipeline refreshes them every run. Until the player has on-pitch data we keep
 * the original empty-state scaffold.
 */

function isKeeper(position: string | null): boolean {
  const s = (position ?? "").toLowerCase();
  return s.includes("keeper") || s === "gk";
}

export async function WcPlayerMaps({ player }: { player: WcPlayerProfile }) {
  const id = player.lens_wc_player_id;
  const keeper = isKeeper(player.position);

  const [shots, passes, touches, defensive, gkEvents, shotsFaced, eventStats, teams] = await Promise.all([
    keeper ? Promise.resolve([]) : getWcPlayerShots(id),
    keeper ? Promise.resolve([]) : getWcPlayerPasses(id),
    getWcPlayerTouchEvents(id),
    keeper ? Promise.resolve([]) : getWcPlayerDefensiveActions(id),
    keeper ? getWcGoalkeeperEvents(id) : Promise.resolve([]),
    keeper ? getWcGoalkeeperShotsFaced(id) : Promise.resolve([]),
    getWcPlayerEventStats(id),
    getWcTeamBadges(),
  ]);

  const gkSaves = gkEvents.filter((e) => e.event_type === "Save");
  const gkSweepers = gkEvents.filter((e) => e.event_type === "KeeperSweeper");

  const hasAny = keeper
    ? gkEvents.length > 0 || shotsFaced.length > 0 || touches.length > 0
    : shots.length > 0 || passes.length > 0 || touches.length > 0 || defensive.length > 0;
  if (!hasAny) {
    return <WcMapsPlaceholder nation={player.nation?.country_name ?? null} />;
  }

  const name = player.full_name;
  const colour = lightenIfVisible(player.nation?.colour_primary ?? NEUTRAL);
  const teamName = player.nation?.country_name ?? null;
  const fileBase = `flickstat-wc-${player.slug}`;
  const context = (
    <>
      <span>{name}</span>
      <span>·</span>
      <span>{teamName ?? "World Cup 2026"}</span>
      <span>·</span>
      <span>World Cup 2026</span>
    </>
  );

  return (
    <section className="space-y-6">
      <h2 className="font-mono text-[18px] uppercase tracking-[2.5px] text-orange-500">
        Tournament maps
      </h2>

      {keeper ? (
        <>
          {/* Falls back to the old goal-frame card if the shots-faced read
              comes back empty (e.g. BSD shots not landed for his matches). */}
          {shotsFaced.length > 0 ? (
            <Shareable filename={`${fileBase}-savemap`} shareTitle={`${name} — World Cup Save Map`} exportContext={context}>
              <SaveMapFull shotsFaced={shotsFaced} playerName={name} teamColour={colour} teamName={teamName} teams={teams} competitionLabel={WC_LABEL} neutralVenue />
            </Shareable>
          ) : (
            gkSaves.length > 0 && (
              <Shareable filename={`${fileBase}-savemap`} shareTitle={`${name} — World Cup Save Map`} exportContext={context}>
                <GkSaveMap saves={gkSaves} playerName={name} teamColour={colour} teamName={teamName} teams={teams} competitionLabel={WC_LABEL} neutralVenue />
              </Shareable>
            )
          )}

          {eventStats && <GkActionBreakdown eventStats={eventStats} />}

          {gkSweepers.length > 0 && (
            <Shareable filename={`${fileBase}-sweeper`} shareTitle={`${name} — World Cup Sweeper Map`} exportContext={context}>
              <GkSweeperMap sweepers={gkSweepers} playerName={name} teamColour={colour} teamName={teamName} teams={teams} competitionLabel={WC_LABEL} neutralVenue />
            </Shareable>
          )}

          {touches.length > 0 && (
            <Shareable filename={`${fileBase}-heatmap`} shareTitle={`${name} — World Cup Touch Map`} exportContext={context}>
              <TouchHeatmap touchEvents={touches} playerName={name} isGoalkeeper teamName={teamName} teams={teams} competitionLabel={WC_LABEL} neutralVenue />
            </Shareable>
          )}
        </>
      ) : (
        <>
          {shots.length > 0 && (
            <Shareable filename={`${fileBase}-shotmap`} shareTitle={`${name} — World Cup Shot Map`} exportContext={context}>
              <ShotMapFull shots={shots} playerName={name} teamColour={colour} teamName={teamName} teams={teams} competitionLabel={WC_LABEL} neutralVenue />
            </Shareable>
          )}

          {touches.length > 0 && (
            <Shareable filename={`${fileBase}-heatmap`} shareTitle={`${name} — World Cup Touch Map`} exportContext={context}>
              <TouchHeatmap touchEvents={touches} playerName={name} isGoalkeeper={false} teamName={teamName} teams={teams} competitionLabel={WC_LABEL} neutralVenue />
            </Shareable>
          )}

          {passes.length > 0 && (
            <Shareable filename={`${fileBase}-passmap`} shareTitle={`${name} — World Cup Pass Map`} exportContext={context}>
              <PassMap passes={passes} playerName={name} teamColour={colour} teamName={teamName} teams={teams} competitionLabel={WC_LABEL} neutralVenue />
            </Shareable>
          )}

          {defensive.length > 0 && (
            <Shareable filename={`${fileBase}-defensive`} shareTitle={`${name} — World Cup Defensive Actions`} exportContext={context}>
              <DefensiveActionsMap actions={defensive} playerName={name} teamName={teamName} teams={teams} competitionLabel={WC_LABEL} neutralVenue />
            </Shareable>
          )}
        </>
      )}
    </section>
  );
}
