import { getWcGroupsWithStandings } from "@/lib/queries/wc/groups";
import { getWcBracketPreview } from "@/lib/queries/wc/matches";
import { WcShell } from "@/components/world-cup/wc-shell";
import { WcHero } from "@/components/world-cup/wc-hero";
import { GroupsGrid } from "@/components/world-cup/groups-grid";
import { BracketTeaser } from "@/components/world-cup/bracket-teaser";

/**
 * World Cup 2026 tournament hub — the new Flickstat homepage while the
 * Premier League is in cold storage. Hero (countdown → matchday heroes),
 * the 12 groups, and a knockout bracket teaser. All data is anon-read +
 * cached; standings are zero pre-tournament (correct).
 */
export async function WcHubContent() {
  const [groups, bracket] = await Promise.all([
    getWcGroupsWithStandings(),
    getWcBracketPreview(),
  ]);

  return (
    <WcShell>
      <WcHero />
      <div className="space-y-10 md:space-y-14">
        <GroupsGrid groups={groups} />
        <BracketTeaser matches={bracket} />
      </div>
    </WcShell>
  );
}
