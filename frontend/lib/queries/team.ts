import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import type {
  TeamProfile,
  TeamSquadPlayer,
  TeamFormationData,
  MatchWithTeams,
  StandingsRow,
  TeamAnalytics,
  FormTableRow,
  XgTableRow,
} from "@/types/team";

/**
 * Get all team slugs for static generation (generateStaticParams).
 * Returns normalized_name which is used as the URL slug.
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
export async function getTeamBySlug(
  slug: string
): Promise<TeamProfile | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("team", `team-${slug}`);

  const { data, error } = await supabase.rpc("get_team_by_slug", {
    p_slug: slug,
  });

  if (error) {
    console.error("getTeamBySlug error:", error);
    return null;
  }

  return data ?? null;
}

/**
 * Get all players in a team's squad
 */
export async function getTeamSquad(
  lensTeamId: string
): Promise<TeamSquadPlayer[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_squad", {
    p_lens_team_id: lensTeamId,
  });

  if (error) {
    console.error("getTeamSquad error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get latest match formation + starting XI with position codes
 */
export async function getTeamFormation(
  lensTeamId: string
): Promise<TeamFormationData | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_latest_formation", {
    p_lens_team_id: lensTeamId,
  });

  if (error) {
    console.error("getTeamFormation error:", error);
    return null;
  }

  return data ?? null;
}

/**
 * Get all matches for a team with badges
 */
export async function getTeamMatches(
  lensTeamId: string
): Promise<MatchWithTeams[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_matches", {
    p_lens_team_id: lensTeamId,
  });

  if (error) {
    console.error("getTeamMatches error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get full 20-team league standings
 */
export async function getLeagueStandings(): Promise<StandingsRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("standings");

  const { data, error } = await supabase.rpc("get_league_standings");

  if (error) {
    console.error("getLeagueStandings error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Last-5 form for every team, sorted by form points descending.
 */
export async function getTeamFormTable(): Promise<FormTableRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("standings");

  const { data, error } = await supabase.rpc("get_team_form_table");

  if (error) {
    console.error("getTeamFormTable error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Season xG for/against per team, sorted by xG difference descending.
 */
export async function getTeamXgTable(): Promise<XgTableRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("standings");

  const { data, error } = await supabase.rpc("get_team_xg_table");

  if (error) {
    console.error("getTeamXgTable error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Get team analytics bundle (chance creation, goal timing, press height, fouls, pass network)
 */
export async function getTeamAnalytics(
  lensTeamId: string
): Promise<TeamAnalytics | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_analytics", {
    p_lens_team_id: lensTeamId,
  });

  if (error) {
    console.error("getTeamAnalytics error:", error);
    return null;
  }

  return data ?? null;
}
