import Link from "next/link";
import type { Metadata } from "next";
import { WcShell } from "@/components/world-cup/wc-shell";
import { TeamsGrid } from "@/components/world-cup/teams-grid";
import type { NationCardData } from "@/components/world-cup/nation-card";
import wcGroups from "@/lib/constants/wc-groups.json";

export const metadata: Metadata = {
  title: "World Cup 2026 Teams — All 48 Nations | FlickStat",
  description:
    "Every nation at the 2026 FIFA World Cup. Browse all 48 qualified teams, their groups, and squads on FlickStat.",
  openGraph: {
    title: "World Cup 2026 Teams — All 48 Nations | FlickStat",
    description:
      "Browse all 48 nations at the 2026 FIFA World Cup — badges, groups, and squads.",
  },
};

/**
 * World Cup 2026 — nations directory (`/worldcup/teams`). A flat A–Z grid of
 * all 48 qualified teams. Fully static: reads the frozen wc-groups.json (the
 * same source the hub + player page use), flattens the 12 groups to 48 nations
 * (attaching each team's group label), and sorts alphabetically. Each tile
 * links to its nation page (`/worldcup/team/[slug]`, built later).
 */
export default function WorldCupTeamsPage() {
  const nations: NationCardData[] = wcGroups.groups
    .flatMap((group) =>
      group.teams.map((team) => ({
        country_name: team.country_name,
        normalized_name: team.normalized_name,
        fifa_code: team.fifa_code,
        colour_primary: team.colour_primary,
        badge_url: team.badge_url,
        group_label: group.group_label,
      })),
    )
    .sort((a, b) => a.country_name.localeCompare(b.country_name));

  return (
    <WcShell>
      {/* Back link + World Cup banner — mirrors the player page chrome */}
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-sm text-text-muted transition-colors hover:text-accent"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0">
            <path
              d="M10 12L6 8L10 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Back
        </Link>
        <div className="flex items-center gap-2">
          <img
            src="/2026_FIFA_World_Cup.svg"
            alt="FIFA World Cup 2026"
            className="h-8 w-auto opacity-80"
          />
          <span className="text-[11px] font-bold uppercase tracking-wider text-text-primary/50">
            World Cup 2026
          </span>
        </div>
      </div>

      {/* Page heading */}
      <header className="mb-6 md:mb-8">
        <p className="mb-2 font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25">
          Teams
        </p>
        <h1 className="text-[26px] font-black tracking-tight text-text-primary/90 md:text-[32px]">
          All 48 Nations
        </h1>
      </header>

      <TeamsGrid nations={nations} />
    </WcShell>
  );
}
