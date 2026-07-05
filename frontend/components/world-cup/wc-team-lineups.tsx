import Image from "next/image";
import { getWcMatch } from "@/lib/queries/wc/matches";
import { getWcMatchLineups } from "@/lib/queries/wc/match-analysis";
import { getWcTeamMatches } from "@/lib/queries/wc/team-analysis";
import { FormationDisplay } from "@/components/match/formation-display";
import { WcComingSoon } from "@/components/world-cup/wc-coming-soon";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import type { WcTeamProfile } from "@/types/wc";

/**
 * Lineups tab for the WC nation page: the team's starting XI + formation for
 * each match they've played, newest first. Reuses the match-page readers
 * (getWcMatch + getWcMatchLineups) and FormationDisplay, so it shares their
 * `wc-match-<n>` cache and refreshes each pipeline run. Empty-state until the
 * nation has a played match with lineups.
 */

const NEUTRAL = "#9ca3af";

function shortDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export async function WcTeamLineups({ team }: { team: WcTeamProfile }) {
  const matches = await getWcTeamMatches(team.lens_wc_team_id);
  const played = matches.filter((m) => m.status === "finished");

  if (played.length === 0) {
    return (
      <WcComingSoon
        title="Lineups"
        description={`Starting XI and formation for each of ${team.country_name}'s matches, as they're played.`}
        footer="From the group stage · June 11"
      />
    );
  }

  const blocks = await Promise.all(
    played
      .slice()
      .reverse() // newest first
      .map(async (ref) => {
        const [match, lineups] = await Promise.all([
          getWcMatch(ref.match_no),
          getWcMatchLineups(ref.match_no),
        ]);
        return { ref, match, lineups };
      }),
  );

  const withData = blocks.filter((b) => b.match && b.lineups.length > 0);
  if (withData.length === 0) {
    return (
      <WcComingSoon
        title="Lineups"
        description={`Starting XI and formation for each of ${team.country_name}'s matches, as they're played.`}
        footer="From the group stage · June 11"
      />
    );
  }

  return (
    <div className="space-y-8">
      {withData.map(({ ref, match, lineups }) => {
        if (!match) return null;
        const homeName = match.home?.country_name ?? match.home_slot_label ?? "Home";
        const awayName = match.away?.country_name ?? match.away_slot_label ?? "Away";
        return (
          <div key={ref.match_no}>
            {/* Compact match header */}
            <div className="mb-3 flex items-center justify-center gap-3 text-[13px]">
              <span className="flex items-center gap-1.5 font-medium text-text-primary/80">
                {match.home?.badge_url && (
                  <Image src={match.home.badge_url} alt="" width={18} height={18} className="object-contain" />
                )}
                {homeName}
              </span>
              <span className="font-mono font-bold tabular-nums text-text-primary/90">
                {match.home_score ?? 0}<span className="px-1 text-text-primary/30">–</span>{match.away_score ?? 0}
              </span>
              <span className="flex items-center gap-1.5 font-medium text-text-primary/80">
                {awayName}
                {match.away?.badge_url && (
                  <Image src={match.away.badge_url} alt="" width={18} height={18} className="object-contain" />
                )}
              </span>
              <span className="ml-1 font-mono text-[10px] uppercase tracking-wide text-text-primary/30">
                {shortDate(match.kickoff_utc)}
              </span>
            </div>

            <FormationDisplay
              lineups={lineups}
              homeTeam={homeName}
              awayTeam={awayName}
              homeBadge={match.home?.badge_url ?? null}
              awayBadge={match.away?.badge_url ?? null}
              homeColour={lightenIfVisible(match.home?.colour_primary ?? NEUTRAL)}
              awayColour={lightenIfVisible(match.away?.colour_primary ?? NEUTRAL)}
              playerHrefBase="/worldcup/player/"
            />
          </div>
        );
      })}
    </div>
  );
}
