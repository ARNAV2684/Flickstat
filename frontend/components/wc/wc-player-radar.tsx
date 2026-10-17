import { RadarChart } from "@/components/player/radar-chart";
import { Shareable } from "@/components/ui/shareable";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { getWcAxesByProfile } from "@/lib/utils/wc/radar-axes";
import { getWcPlayerRadar } from "@/lib/queries/wc/player-analysis";
import type { WcPlayerProfile } from "@/types/wc";

const NEUTRAL = "#9ca3af";

/**
 * Tournament radar for the WC player page — percentile profile vs THIS World
 * Cup's pool (migration 0025 `mv_wc_player_radar`), reusing the EPL
 * `RadarChart`. The RPC carries the player's `position_category` (the same
 * bucket the percentiles were ranked within), so we pass it straight through —
 * no re-derivation that could drift from the pool. Data-gated: renders nothing
 * until the player clears the minutes floor, so it appears as the tournament
 * progresses. Shareable + tagged `wc-player`, refreshed each pipeline run.
 */
export async function WcPlayerRadar({ player }: { player: WcPlayerProfile }) {
  const radar = await getWcPlayerRadar(player.lens_wc_player_id);
  if (!radar) return null;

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
        Tournament radar
      </h2>
      <Shareable
        filename={`${fileBase}-radar`}
        shareTitle={`${name} — World Cup Radar`}
        exportContext={context}
      >
        <RadarChart
          radarData={radar}
          playerName={name}
          positionCategory={radar.position_category}
          teamColour={colour}
          seasonLabel="World Cup 2026"
          competitionLabel="World Cup 2026"
          axesByProfile={getWcAxesByProfile(radar.position_category)}
        />
      </Shareable>
    </section>
  );
}
