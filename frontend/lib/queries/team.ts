import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import { getCompetitions } from "./competitions";
import { getTeamPastSeason } from "./team-past-season";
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
  LeagueRace,
  PressingZones,
  TimelineGoal,
  ChanceCreation,
  PressingBoardRow,
  FoulBoardRow,
  TeamSeason,
  TeamFixtureDetail,
} from "@/types/team";

/**
 * Which competition-season a team page is showing. Same shape and purpose as
 * PlayerScope in lib/queries/player.ts -- the page resolves it once and
 * passes the same object to every scoped query, so no two panels can end up
 * on different seasons.
 */
export interface TeamScope {
  competitionCode: string;
  seasonStartYear: number;
}

/**
 * Every (competition, season) this team has completed matches in, newest
 * first. Drives the team page's season switcher.
 */
async function _getTeamSeasonsCached(lensTeamId: string): Promise<TeamSeason[]> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_seasons", {
    p_lens_team_id: lensTeamId,
  });

  if (error) throw new Error(`getTeamSeasons RPC failed: ${error.message}`);
  return (data ?? []) as TeamSeason[];
}

export async function getTeamSeasons(lensTeamId: string): Promise<TeamSeason[]> {
  return safeFallback(() => _getTeamSeasonsCached(lensTeamId), [], "getTeamSeasons");
}

/**
 * Resolve `?season=` (or its absence) against a team's known seasons.
 * Mirrors resolvePlayerScope: an unrecognised or missing param falls back to
 * the newest season rather than rendering an empty page, since get_team_seasons()
 * already orders newest-first.
 */
export function resolveTeamScope(
  seasons: TeamSeason[],
  param?: string | null,
): TeamScope | null {
  if (seasons.length === 0) return null;

  const year = param ? Number.parseInt(param, 10) : NaN;
  const match = Number.isNaN(year)
    ? null
    : seasons.find((s) => s.season_start_year === year);

  const chosen = match ?? seasons[0];
  return {
    competitionCode: chosen.competition_code,
    seasonStartYear: chosen.season_start_year,
  };
}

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

/**
 * Is this season over? The squad and formation RPCs only know the season
 * under way, so a past one is rebuilt from its own matches instead
 * (team-past-season.ts). "Under way" is the database's own display season,
 * the one those RPCs read.
 */
async function isPastSeason(scope: TeamScope): Promise<boolean> {
  const current = (await getCompetitions()).find(
    (c) => c.code === scope.competitionCode,
  )?.current_season_year;
  return current != null && scope.seasonStartYear < current;
}

/** The squad of one season; without a scope, today's. */
export async function getTeamSquad(
  lensTeamId: string,
  scope: TeamScope | null = null,
): Promise<TeamSquadPlayer[]> {
  if (scope && (await isPastSeason(scope))) {
    return safeFallback(
      async () =>
        (await getTeamPastSeason(lensTeamId, scope.competitionCode, scope.seasonStartYear)).squad,
      [],
      "getTeamSquad",
    );
  }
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

/** The last lineup of one season; without a scope, the latest there is. */
export async function getTeamFormation(
  lensTeamId: string,
  scope: TeamScope | null = null,
): Promise<TeamFormationData | null> {
  if (scope && (await isPastSeason(scope))) {
    return safeFallback(
      async () =>
        (await getTeamPastSeason(lensTeamId, scope.competitionCode, scope.seasonStartYear)).formation,
      null,
      "getTeamFormation",
    );
  }
  return safeFallback(
    () => _getTeamFormationCached(lensTeamId),
    null,
    "getTeamFormation",
  );
}

/**
 * Get all matches for a team with badges
 */
async function _getTeamMatchesCached(
  lensTeamId: string,
  scope: TeamScope,
): Promise<MatchWithTeams[]> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_matches", {
    p_lens_team_id: lensTeamId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getTeamMatches RPC failed: ${error.message}`);
  return data ?? [];
}

/**
 * Every played fixture's expanded detail, for the whole season, in one call.
 *
 * The fixtures list opens goalscorers and three stat tiles when a result is
 * tapped. Per-match functions for those already exist, but a season is up to
 * 38 rows: fetching on tap is a hundred round trips and prefetching them
 * individually is worse. One call, cached with the page, means the tap opens
 * data already in memory. See migration 0135.
 */
async function _getTeamFixtureDetailsCached(
  lensTeamId: string,
  scope: TeamScope,
): Promise<TeamFixtureDetail[]> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_fixture_details", {
    p_lens_team_id: lensTeamId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getTeamFixtureDetails RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTeamFixtureDetails(
  lensTeamId: string,
  scope: TeamScope,
): Promise<TeamFixtureDetail[]> {
  return safeFallback(
    () => _getTeamFixtureDetailsCached(lensTeamId, scope),
    [],
    "getTeamFixtureDetails",
  );
}

export async function getTeamMatches(
  lensTeamId: string,
  scope: TeamScope,
): Promise<MatchWithTeams[]> {
  return safeFallback(
    () => _getTeamMatchesCached(lensTeamId, scope),
    [],
    "getTeamMatches",
  );
}

/**
 * Get full 20-team league standings
 */
async function _getLeagueStandingsCached(competitionCode: string, seasonStartYear: number | null): Promise<StandingsRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("standings");

  // A season reads that season's matches; none means the display season
  // (migration 0182). A past-season team page must pass its season, or it
  // shows this season's table under last season's name.
  const { data, error } = await supabase.rpc("get_league_standings", {
    p_competition_code: competitionCode,
    ...(seasonStartYear != null ? { p_season_start_year: seasonStartYear } : {}),
  });

  if (error) throw new Error(`getLeagueStandings RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getLeagueStandings(
  competitionCode = "EPL",
  seasonStartYear: number | null = null,
): Promise<StandingsRow[]> {
  return safeFallback(
    () => _getLeagueStandingsCached(competitionCode, seasonStartYear),
    [],
    "getLeagueStandings",
  );
}

/**
 * Last-5 form for every team, sorted by form points descending.
 */
async function _getTeamFormTableCached(competitionCode: string, seasonStartYear: number | null): Promise<FormTableRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("standings");

  // A season reads that season's matches; none means the display season
  // (migration 0182). A past-season team page must pass its season, or it
  // shows this season's table under last season's name.
  const { data, error } = await supabase.rpc("get_team_form_table", {
    p_competition_code: competitionCode,
    ...(seasonStartYear != null ? { p_season_start_year: seasonStartYear } : {}),
  });

  if (error) throw new Error(`getTeamFormTable RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTeamFormTable(
  competitionCode = "EPL",
  seasonStartYear: number | null = null,
): Promise<FormTableRow[]> {
  return safeFallback(
    () => _getTeamFormTableCached(competitionCode, seasonStartYear),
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
  scope: TeamScope,
): Promise<TeamTrajectoryPoint[]> {
  "use cache";
  cacheLife("max");
  cacheTag("standings", `team-trajectory-${lensTeamId}`);

  const { data, error } = await supabase.rpc("get_team_position_history", {
    p_lens_team_id: lensTeamId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getTeamPositionHistory RPC failed: ${error.message}`);
  return data ?? [];
}

/**
 * This club's season line against its nearest rivals, plus the top four as it
 * stood after each of its games.
 *
 * Six clubs, not the division: every club's full series is ~58 KB of JSON by
 * May, and the chart can only usefully draw a handful of lines. The top-four
 * snapshots are computed over ALL clubs in SQL, so the mini table stays exact
 * without paying for the rest.
 */
async function _getLeagueRaceCached(
  lensTeamId: string,
  scope: TeamScope,
  limit: number,
): Promise<LeagueRace> {
  "use cache";
  cacheLife("max");
  cacheTag("standings");

  const { data, error } = await supabase.rpc("get_league_position_history", {
    p_lens_team_id: lensTeamId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
    p_limit: limit,
  });

  if (error) throw new Error(`getLeagueRace RPC failed: ${error.message}`);
  return (data as LeagueRace) ?? { teams: [], snapshots: [] };
}

export async function getLeagueRace(
  lensTeamId: string,
  scope: TeamScope,
  limit = 6,
): Promise<LeagueRace> {
  return safeFallback(
    () => _getLeagueRaceCached(lensTeamId, scope, limit),
    { teams: [], snapshots: [] },
    "getLeagueRace",
  );
}

/**
 * Pressing zones, binned into the 9x6 grid the card draws, with the league
 * average on every cell.
 *
 * Measured at 21 ms for a whole division. The league half is the same answer
 * for all twenty clubs, but it rides along in this one call rather than being
 * a second round trip, and every team page caches it with the rest of itself.
 */
async function _getTeamPressingZonesCached(
  lensTeamId: string,
  scope: TeamScope,
): Promise<PressingZones | null> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_pressing_zones", {
    p_lens_team_id: lensTeamId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getTeamPressingZones RPC failed: ${error.message}`);
  return (data as PressingZones) ?? null;
}

export async function getTeamPressingZones(
  lensTeamId: string,
  scope: TeamScope,
): Promise<PressingZones | null> {
  return safeFallback(
    () => _getTeamPressingZonesCached(lensTeamId, scope),
    null,
    "getTeamPressingZones",
  );
}

/**
 * Every goal in this club's season: minute, scorer, opponent, match.
 *
 * About 38 goals seven games in and roughly 130 across a season, so a few KB.
 * The band totals in get_team_analytics cannot answer the card's questions
 * (who scored, against whom, when exactly), and own goals sit on the wrong
 * side in that aggregate.
 */
async function _getTeamGoalTimelineCached(
  lensTeamId: string,
  scope: TeamScope,
): Promise<TimelineGoal[]> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_goal_timeline", {
    p_lens_team_id: lensTeamId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getTeamGoalTimeline RPC failed: ${error.message}`);
  return (data as TimelineGoal[]) ?? [];
}

export async function getTeamGoalTimeline(
  lensTeamId: string,
  scope: TeamScope,
): Promise<TimelineGoal[]> {
  return safeFallback(
    () => _getTeamGoalTimelineCached(lensTeamId, scope),
    [],
    "getTeamGoalTimeline",
  );
}

/**
 * Every chance this club created: where the key pass came from, who played
 * it, and what the shot did.
 *
 * Replaces analytics.chance_creation, which carried only {x, y, event_type}
 * and whose event_type was a distinction without a difference (is_key_pass
 * and is_shot_assist are set on identical rows). See migration 0140.
 */
async function _getTeamChanceCreationCached(
  lensTeamId: string,
  scope: TeamScope,
): Promise<ChanceCreation | null> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_chance_creation", {
    p_lens_team_id: lensTeamId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getTeamChanceCreation RPC failed: ${error.message}`);
  return (data as ChanceCreation) ?? null;
}

export async function getTeamChanceCreation(
  lensTeamId: string,
  scope: TeamScope,
): Promise<ChanceCreation | null> {
  return safeFallback(
    () => _getTeamChanceCreationCached(lensTeamId, scope),
    null,
    "getTeamChanceCreation",
  );
}

/**
 * Every club in the division on two pressing measures: PPDA and press height.
 *
 * Measured at 107 ms. PPDA is new to the club pages; the World Cup has had it
 * since migration 0040, and this uses the same definition so the numbers mean
 * the same thing in both places.
 */
async function _getLeaguePressingBoardCached(
  lensTeamId: string,
  scope: TeamScope,
): Promise<PressingBoardRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_league_pressing_board", {
    p_lens_team_id: lensTeamId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getLeaguePressingBoard RPC failed: ${error.message}`);
  return (data as PressingBoardRow[]) ?? [];
}

export async function getLeaguePressingBoard(
  lensTeamId: string,
  scope: TeamScope,
): Promise<PressingBoardRow[]> {
  return safeFallback(
    () => _getLeaguePressingBoardCached(lensTeamId, scope),
    [],
    "getLeaguePressingBoard",
  );
}

/**
 * Fouls committed per match and how high up the pitch, for every club.
 *
 * Counts the offender's row only. mv_team_foul_data counts both rows of each
 * foul, so its totals are double and its avg_x mixes two mirrored frames; the
 * view is left alone because the World Cup pages read it (migration 0142).
 */
async function _getLeagueFoulBoardCached(
  lensTeamId: string,
  scope: TeamScope,
): Promise<FoulBoardRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_league_foul_board", {
    p_lens_team_id: lensTeamId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getLeagueFoulBoard RPC failed: ${error.message}`);
  return (data as FoulBoardRow[]) ?? [];
}

export async function getLeagueFoulBoard(
  lensTeamId: string,
  scope: TeamScope,
): Promise<FoulBoardRow[]> {
  return safeFallback(
    () => _getLeagueFoulBoardCached(lensTeamId, scope),
    [],
    "getLeagueFoulBoard",
  );
}

export async function getTeamPositionHistory(
  lensTeamId: string,
  scope: TeamScope,
): Promise<TeamTrajectoryPoint[]> {
  return safeFallback(
    () => _getTeamPositionHistoryCached(lensTeamId, scope),
    [],
    "getTeamPositionHistory",
  );
}

/**
 * Get team analytics bundle (chance creation, goal timing, press height, fouls, pass network)
 */
async function _getTeamAnalyticsCached(
  lensTeamId: string,
  scope: TeamScope,
): Promise<TeamAnalytics | null> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase.rpc("get_team_analytics", {
    p_lens_team_id: lensTeamId,
    p_competition_code: scope.competitionCode,
    p_season_start_year: scope.seasonStartYear,
  });

  if (error) throw new Error(`getTeamAnalytics RPC failed: ${error.message}`);
  if (!data) return null;

  /* DROP THE RAW PRESSING POINTS ON THE WAY OUT.
     The RPC returns every defensive action as its own {x, y, event_type}:
     410 objects and 21.5 KB for Barcelona seven games in, which is half of
     this whole blob, rising to about 115 KB by May. Nothing reads a single
     action -- the pressing card bins them, and get_team_pressing_zones now
     does that binning in SQL. Deleting the field here keeps it out of the
     page payload without touching the RPC six other visuals depend on. */
  const { pressing_zones: _raw, ...rest } = data as TeamAnalytics;
  void _raw;
  return rest as TeamAnalytics;
}

export async function getTeamAnalytics(
  lensTeamId: string,
  scope: TeamScope,
): Promise<TeamAnalytics | null> {
  return safeFallback(
    () => _getTeamAnalyticsCached(lensTeamId, scope),
    null,
    "getTeamAnalytics",
  );
}
