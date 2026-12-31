import "server-only";

import { clubMatches } from "./team-aliases";

import { getTeamBySlug, getTeamSeasons, resolveTeamScope, type TeamScope } from "@/lib/queries/team";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TeamProfile, TeamSeason } from "@/types/team";
import { bad, type VizResult } from "./common";

/* Shared by every team card the viz API serves. Every team card takes the
   team page's season switcher (`season`), resolved as the page resolves it. */

export interface LoadedTeam {
  team: TeamProfile;
  slug: string;
  scope: TeamScope;
  season: TeamSeason;
  seasons: TeamSeason[];
  colour: string;
  seasonLabel: string;
  competitionName: string;
  /** "Manchester City · Premier League · 2026/27", as the team page's export. */
  context: string[];
}

export async function loadTeam(slug: string, seasonParam?: string): Promise<VizResult<LoadedTeam>> {
  const team = await getTeamBySlug(slug);
  if (!team) return { ok: false, status: 404, error: `No team with slug "${slug}". Use find_team / /v1/resolve?type=team to look one up.` };
  const seasons = await getTeamSeasons(team.lens_team_id);
  if (seasonParam && !seasons.some((s) => String(s.season_start_year) === seasonParam)) {
    return bad("season", seasonParam, seasons.map((s) => String(s.season_start_year)));
  }
  const scope = resolveTeamScope(seasons, seasonParam);
  const season = seasons.find((s) => s.season_start_year === scope?.seasonStartYear);
  if (!scope || !season) return { ok: false, status: 404, error: `${team.name} has no completed matches yet.` };
  return {
    ok: true,
    data: {
      team,
      slug,
      scope,
      season,
      seasons,
      colour: team.colour_primary ?? "#2e2b2c",
      seasonLabel: season.season_label,
      competitionName: season.competition_name,
      context: [team.name, season.competition_name, season.season_label],
    },
  };
}

/** Club teams by name, for find_team and /v1/resolve?type=team. */
export async function resolveTeams(q: string) {
  // A team lookup lists every club the name could mean, exact first:
  // "deportivo" is Deportivo A Coruña and Deportivo Alavés.
  const { exact, partial } = await clubMatches(q);
  const clubs = [...exact, ...partial];
  if (!clubs.length) return [];
  const { data } = await createAdminClient()
    .from("teams")
    .select("lens_team_id, name, normalized_name, league")
    .in("lens_team_id", clubs.slice(0, 50).map((c) => c.id))
    .not("league", "is", null)
    .limit(10);
  const rank = new Map(clubs.map((c, i) => [c.id, i]));
  return (data ?? [])
    .sort((a, b) => (rank.get(a.lens_team_id) ?? 99) - (rank.get(b.lens_team_id) ?? 99))
    .map((t) => ({ slug: t.normalized_name.replace(/ /g, "-"), name: t.name, league: t.league }));
}

export const seasonParamDoc = {
  name: "season",
  description: "Season start year, as the team page's season switcher (2026 = 2026/27).",
  default: "the team's latest season",
};
