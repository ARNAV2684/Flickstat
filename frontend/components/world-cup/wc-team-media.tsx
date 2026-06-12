import { MediaGrid } from "@/components/team/media-grid";
import { WcComingSoon } from "@/components/world-cup/wc-coming-soon";
import { getWcTeamMedia } from "@/lib/queries/wc/media";
import type { WcTeamProfile } from "@/types/wc";

/**
 * Highlights tab for the WC nation page. Reuses the EPL team MediaGrid, fed by
 * this nation's attributed YouTube videos (wc_media_teams). Empty-state until
 * the FIFA channel posts content the ingester attributes to this nation.
 */
export async function WcTeamMedia({ team, accent }: { team: WcTeamProfile; accent: string }) {
  const media = await getWcTeamMedia(team.lens_wc_team_id);
  if (media.length === 0) {
    return (
      <WcComingSoon
        title="Highlights"
        description={`Match highlights and clips for ${team.country_name} will appear here as they're published.`}
        footer="Released during the tournament"
      />
    );
  }
  return <MediaGrid media={media} teamColour={accent} />;
}
