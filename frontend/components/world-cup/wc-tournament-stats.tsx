import { getWcPlayerTournamentStats } from "@/lib/queries/wc/player-analysis";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { WC_THEME } from "@/lib/constants/wc";
import type { WcPlayerProfile } from "@/types/wc";
import { WcTournamentStatsClient } from "./wc-tournament-stats-client";

/**
 * Tournament key-stats strip for the WC player page — the WC analogue of the
 * EPL KeyStatsStrip, driven by this player's BSD per-match stats aggregated
 * across the World Cup (absolute totals, meaningful from game one). Carries a
 * light WC "spark" (FIFA mark + gold/blue + nation-accent glow) so it reads
 * clearly as World-Cup-only stats. Responsive 3→4→6 column grid for mobile.
 * Server-rendered, tagged `wc-player`; renders nothing until the player plays.
 */

const NEUTRAL = WC_THEME.neutralAccent;

export async function WcTournamentStats({ player }: { player: WcPlayerProfile }) {
  const s = await getWcPlayerTournamentStats(player.lens_wc_player_id);
  if (!s) return null;

  const accent = lightenIfVisible(player.nation?.colour_primary ?? NEUTRAL);

  return <WcTournamentStatsClient player={player} stats={s} accent={accent} />;
}
