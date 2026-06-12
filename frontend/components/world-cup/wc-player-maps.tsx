import { ShotMapFull } from "@/components/player/shot-map-full";
import { PassMap } from "@/components/player/pass-map";
import { TouchHeatmap } from "@/components/player/touch-heatmap";
import { DefensiveActionsMap } from "@/components/player/defensive-actions-map";
import { Shareable } from "@/components/ui/shareable";
import { WcMapsPlaceholder } from "@/components/world-cup/wc-maps-placeholder";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import {
  getWcPlayerShots,
  getWcPlayerPasses,
  getWcPlayerTouchEvents,
  getWcPlayerDefensiveActions,
  getWcPlayerEventStats,
  getWcTeamBadges,
} from "@/lib/queries/wc/player-analysis";
import type { WcPlayerProfile } from "@/types/wc";

const WC_LABEL = "World Cup 2026";

/**
 * Per-tournament event maps for the WC player page — the player-side analogue
 * of the match page's analysis section. Reuses the EPL player viz components,
 * fed by `lib/queries/wc/player-analysis` (this player's BSD shots + WhoScored
 * events across all their WC matches). Each map is Shareable and tagged
 * `wc-player`, so the live pipeline refreshes them every run as new games land.
 * Until the player has on-pitch data we keep the original empty-state scaffold.
 */

const NEUTRAL = "#9ca3af";

function isKeeper(position: string | null): boolean {
  const s = (position ?? "").toLowerCase();
  return s.includes("keeper") || s === "gk";
}

export async function WcPlayerMaps({ player }: { player: WcPlayerProfile }) {
  const id = player.lens_wc_player_id;
  const [shots, passes, touches, defensive, eventStats, teams] = await Promise.all([
    getWcPlayerShots(id),
    getWcPlayerPasses(id),
    getWcPlayerTouchEvents(id),
    getWcPlayerDefensiveActions(id),
    getWcPlayerEventStats(id),
    getWcTeamBadges(),
  ]);

  const hasAny =
    shots.length > 0 || passes.length > 0 || touches.length > 0 || defensive.length > 0;
  if (!hasAny) {
    return <WcMapsPlaceholder nation={player.nation?.country_name ?? null} />;
  }

  const name = player.full_name;
  const colour = lightenIfVisible(player.nation?.colour_primary ?? NEUTRAL);
  const teamName = player.nation?.country_name ?? null;
  const keeper = isKeeper(player.position);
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
      <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-white/25">
        Tournament maps
      </h2>

      {shots.length > 0 && (
        <Shareable
          filename={`${fileBase}-shotmap`}
          shareTitle={`${name} — World Cup Shot Map`}
          exportContext={context}
        >
          <ShotMapFull shots={shots} playerName={name} teamColour={colour} teamName={teamName} teams={teams} competitionLabel={WC_LABEL} neutralVenue />
        </Shareable>
      )}

      {touches.length > 0 && (
        <Shareable
          filename={`${fileBase}-heatmap`}
          shareTitle={`${name} — World Cup Touch Map`}
          exportContext={context}
        >
          <TouchHeatmap
            touchEvents={touches}
            playerName={name}
            isGoalkeeper={keeper}
            teamName={teamName}
            teams={teams}
            competitionLabel={WC_LABEL}
            neutralVenue
          />
        </Shareable>
      )}

      {passes.length > 0 && (
        <Shareable
          filename={`${fileBase}-passmap`}
          shareTitle={`${name} — World Cup Pass Map`}
          exportContext={context}
        >
          <PassMap passes={passes} playerName={name} teamColour={colour} teamName={teamName} teams={teams} competitionLabel={WC_LABEL} neutralVenue />
        </Shareable>
      )}

      {defensive.length > 0 && (
        <Shareable
          filename={`${fileBase}-defensive`}
          shareTitle={`${name} — World Cup Defensive Actions`}
          exportContext={context}
        >
          <DefensiveActionsMap
            actions={defensive}
            playerName={name}
            teamColour={colour}
            teamName={teamName}
            eventStats={eventStats}
            teams={teams}
            competitionLabel={WC_LABEL}
            neutralVenue
          />
        </Shareable>
      )}
    </section>
  );
}
