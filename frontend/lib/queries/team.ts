import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import type {
  TeamProfile,
  TeamSquadPlayer,
  TeamFormationData,
  MatchWithTeams,
  StandingsRow,
  TeamAnalytics,
  FormTableRow,
  XgTableRow,
  TeamTrajectoryPoint,
} from "@/types/team";

/**
 * Get all team slugs for static generation (generateStaticParams).
 * Returns normalized_name which is used as the URL slug.
 *
 * Not cached: called only at build time by generateStaticParams.
 */
export async function getAllTeamSlugs(): Promise<string[]> {
  const { data, error } = await supabase.rpc("get_all_team_slugs");

  if (error) {
    console.error("getAllTeamSlugs error:", error);
    return [];
  }

  return (data ?? []).map((row: { slug: string }) => row.slug);
}

/**
 * Get full team profile by URL slug (e.g. "manchester-united")
 */
async function _getTeamBySlugCached(slug: string): Promise<TeamProfile | null> {
  "use cache";
  cacheLife("max");
  cacheTag("team", `team-${slug}`);

  const { data, error } = await supabase.rpc("get_team_by_slug", {
    p_slug: slug,
  });

  if (error) throw new Error(`getTeamBySlug RPC failed: ${error.message}`);
  return data ?? null;
}

export async function getTeamBySlug(slug: string): Promise<TeamProfile | null> {
  return safeFallback(() => _getTeamBySlugCached(slug), null, "getTeamBySlug");
}

/**
 * Get all players in a team's squad
 */
async function _getTeamSquadCached(lensTeamId: string): Promise<TeamSquadPlayer[]> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_squad", {
    p_lens_team_id: lensTeamId,
  });

  if (error) throw new Error(`getTeamSquad RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTeamSquad(lensTeamId: string): Promise<TeamSquadPlayer[]> {
  return safeFallback(() => _getTeamSquadCached(lensTeamId), [], "getTeamSquad");
}

/**
 * Get latest match formation + starting XI with position codes
 */
async function _getTeamFormationCached(
  lensTeamId: string,
): Promise<TeamFormationData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_latest_formation", {
    p_lens_team_id: lensTeamId,
  });

  if (error) throw new Error(`getTeamFormation RPC failed: ${error.message}`);
  return data ?? null;
}

export async function getTeamFormation(
  lensTeamId: string,
): Promise<TeamFormationData | null> {
  return safeFallback(
    () => _getTeamFormationCached(lensTeamId),
    null,
    "getTeamFormation",
  );
}

/**
 * Get all matches for a team with badges
 */
async function _getTeamMatchesCached(lensTeamId: string): Promise<MatchWithTeams[]> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_matches", {
    p_lens_team_id: lensTeamId,
  });

  if (error) throw new Error(`getTeamMatches RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTeamMatches(lensTeamId: string): Promise<MatchWithTeams[]> {
  return safeFallback(
    () => _getTeamMatchesCached(lensTeamId),
    [],
    "getTeamMatches",
  );
}

/**
 * Get full 20-team league standings
 */
async function _getLeagueStandingsCached(competitionCode: string): Promise<StandingsRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("standings");

  const { data, error } = await supabase.rpc("get_league_standings", {
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getLeagueStandings RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getLeagueStandings(
  competitionCode = "EPL",
): Promise<StandingsRow[]> {
  return safeFallback(
    () => _getLeagueStandingsCached(competitionCode),
    [],
    "getLeagueStandings",
  );
}

/**
 * Last-5 form for every team, sorted by form points descending.
 */
async function _getTeamFormTableCached(competitionCode: string): Promise<FormTableRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("standings");

  const { data, error } = await supabase.rpc("get_team_form_table", {
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getTeamFormTable RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTeamFormTable(
  competitionCode = "EPL",
): Promise<FormTableRow[]> {
  return safeFallback(
    () => _getTeamFormTableCached(competitionCode),
    [],
    "getTeamFormTable",
  );
}

/**
 * Season xG for/against per team, sorted by xG difference descending.
 */
async function _getTeamXgTableCached(competitionCode: string): Promise<XgTableRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("standings");

  const { data, error } = await supabase.rpc("get_team_xg_table", {
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getTeamXgTable RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTeamXgTable(
  competitionCode = "EPL",
): Promise<XgTableRow[]> {
  return safeFallback(
    () => _getTeamXgTableCached(competitionCode),
    [],
    "getTeamXgTable",
  );
}

/**
 * Per-gameweek league position + cumulative stats for a single team.
 * Used by the Season Trajectory chart on the team page.
 *
 * Tagged with a per-team key so a future flush has a tight blast radius
 * (one team's trajectory), and with "standings" so the daily pipeline's
 * existing standings revalidation also picks this up after new results
 * land.
 */
async function _getTeamPositionHistoryCached(
  lensTeamId: string,
): Promise<TeamTrajectoryPoint[]> {
  "use cache";
  cacheLife("max");
  cacheTag("standings", `team-trajectory-${lensTeamId}`);

  const { data, error } = await supabase.rpc("get_team_position_history", {
    p_lens_team_id: lensTeamId,
  });

  if (error) throw new Error(`getTeamPositionHistory RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTeamPositionHistory(
  lensTeamId: string,
): Promise<TeamTrajectoryPoint[]> {
  return safeFallback(
    () => _getTeamPositionHistoryCached(lensTeamId),
    [],
    "getTeamPositionHistory",
  );
}

/**
 * Get team analytics bundle (chance creation, goal timing, press height, fouls, pass network)
 */
async function _getTeamAnalyticsCached(
  lensTeamId: string,
): Promise<TeamAnalytics | null> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_analytics", {
    p_lens_team_id: lensTeamId,
  });

  if (error) throw new Error(`getTeamAnalytics RPC failed: ${error.message}`);
  return data ?? null;
}

export async function getTeamAnalytics(
  lensTeamId: string,
): Promise<TeamAnalytics | null> {
  return safeFallback(
    () => _getTeamAnalyticsCached(lensTeamId),
    null,
    "getTeamAnalytics",
  );
}
