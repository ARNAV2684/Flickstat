import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import { PERCENTILE_MINUTES_CAP } from "@/lib/constants/percentiles";
import type {
  PlayerWithStats,
  SeasonScatterPlayer,
  TopDribbler,
  TopDefensiveWorkhorse,
  GameweekTopShooter,
  GameweekTopCreator,
  GameweekTopDribbler,
  GameweekTopGoalkeeper,
  GameweekTopDefender,
} from "@/types/player";
import type { Match } from "@/types/match";
import type { Team, MatchWithTeams } from "@/types/team";
import type { Shot } from "@/types/feed";

/**
 * Matches for a given calendar month (with badges + colours).
 */
async function _getMatchesByMonthCached(
  year: number,
  month: number,
): Promise<MatchWithTeams[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_matches_by_month", {
    yr: year,
    mo: month,
  });

  if (error) throw new Error(`getMatchesByMonth RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getMatchesByMonth(
  year: number,
  month: number,
): Promise<MatchWithTeams[]> {
  return safeFallback(
    () => _getMatchesByMonthCached(year, month),
    [],
    "getMatchesByMonth",
  );
}

/**
 * Query 1: Top scorers with full context
 * Canonical -> external IDs -> raw tables
 */
async function _getTopScorersCached(limit = 20, competitionCode = "EPL"): Promise<PlayerWithStats[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_top_scorers", {
    lim: limit,
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getTopScorers RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTopScorers(limit = 20,
  competitionCode = "EPL",
): Promise<PlayerWithStats[]> {
  return safeFallback(() => _getTopScorersCached(limit, competitionCode), [], "getTopScorers");
}

/**
 * Query 2: Shots for given player IDs (for mini shot maps)
 */
async function _getShotsForPlayersCached(playerIds: string[]): Promise<Shot[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase
    .from("raw_understat_shots_players")
    .select("x, y, xg, result, situation, shot_type, last_action, minute, player_id_us")
    .in("player_id_us", playerIds)
    .order("xg", { ascending: false });

  if (error) throw new Error(`getShotsForPlayers query failed: ${error.message}`);

  // Landing page shots don't need match context — fill defaults for type compatibility
  return (data ?? []).map((s) => ({
    ...s,
    home_team: "",
    away_team: "",
    match_date: "",
  })) as Shot[];
}

export async function getShotsForPlayers(playerIds: string[]): Promise<Shot[]> {
  return safeFallback(
    () => _getShotsForPlayersCached(playerIds),
    [],
    "getShotsForPlayers",
  );
}

/**
 * Query 3: Recent matches with scores
 */
async function _getRecentMatchesCached(limit = 20): Promise<Match[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase
    .from("matches")
    .select(
      "lens_match_id, match_date, home_team, away_team, home_score, away_score"
    )
    .not("home_score", "is", null)
    .order("match_date", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`getRecentMatches query failed: ${error.message}`);
  return data ?? [];
}

export async function getRecentMatches(limit = 20): Promise<Match[]> {
  return safeFallback(
    () => _getRecentMatchesCached(limit),
    [],
    "getRecentMatches",
  );
}

/**
 * Query: Top creative players by xA (for Did You Know facts)
 * Separate from top scorers — different ordering
 */
async function _getTopCreatorsCached(limit = 5, competitionCode = "EPL"): Promise<PlayerWithStats[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_top_creators", {
    lim: limit,
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getTopCreators RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTopCreators(limit = 5,
  competitionCode = "EPL",
): Promise<PlayerWithStats[]> {
  return safeFallback(() => _getTopCreatorsCached(limit, competitionCode), [], "getTopCreators");
}

/**
 * Query 5: All teams (for badges + colours on all cards)
 */
async function _getAllTeamsCached(): Promise<Team[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase
    .from("teams")
    .select(
      "lens_team_id, name, normalized_name, badge_url, logo_url, colour_primary, colour_secondary"
    );

  if (error) throw new Error(`getAllTeams query failed: ${error.message}`);
  return data ?? [];
}

export async function getAllTeams(): Promise<Team[]> {
  return safeFallback(_getAllTeamsCached, [], "getAllTeams");
}

/**
 * Query 6: Upcoming fixtures (future matches with badges)
 */
async function _getUpcomingFixturesCached(
  limit = 5,
  competitionCode = "EPL",
): Promise<MatchWithTeams[]> {
  // REMOTE, not in-memory: this runs on nearly every page, and plain "use
  // cache" lives in each server instance's memory, so every new instance
  // refetched it. Supabase logs on 2026-10-17 showed queries like this one
  // running thousands of times a day behind a "max" cache. The remote cache
  // is shared by every instance.
  "use cache: remote";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_upcoming_fixtures", {
    lim: limit,
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getUpcomingFixtures RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getUpcomingFixtures(
  limit = 5,
  competitionCode = "EPL",
): Promise<MatchWithTeams[]> {
  return safeFallback(
    () => _getUpcomingFixturesCached(limit, competitionCode),
    [],
    "getUpcomingFixtures",
  );
}

/**
 * Query 7: Recent results with badges and colours
 */
async function _getRecentResultsCached(
  limit = 6,
  competitionCode = "EPL",
): Promise<MatchWithTeams[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_recent_results", {
    lim: limit,
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getRecentResults RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getRecentResults(
  limit = 6,
  competitionCode = "EPL",
): Promise<MatchWithTeams[]> {
  return safeFallback(
    () => _getRecentResultsCached(limit, competitionCode),
    [],
    "getRecentResults",
  );
}

/**
 * Per-match xG totals (home/away) for a set of lens match ids.
 *
 * The matches table carries no xG — it lives shot-level, from Understat, or
 * from BSD for a match Understat never delivered. get_match_xg_totals sums
 * the club_shots view by side. Matches with no shots from either provider
 * are simply absent from the result.
 */
export interface MatchXgTotals {
  home: number;
  away: number;
}

async function _getMatchXgTotalsCached(
  ids: string[],
): Promise<Record<string, MatchXgTotals>> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  if (ids.length === 0) return {};

  const { data, error } = await supabase.rpc("get_match_xg_totals", { p_lens_match_ids: ids });
  if (error) throw new Error(`getMatchXgTotals RPC failed: ${error.message}`);

  const out: Record<string, MatchXgTotals> = {};
  for (const r of (data ?? []) as { lens_match_id: string; home_xg: number; away_xg: number }[]) {
    out[r.lens_match_id] = {
      home: Math.round(Number(r.home_xg) * 100) / 100,
      away: Math.round(Number(r.away_xg) * 100) / 100,
    };
  }
  return out;
}

export async function getMatchXgTotals(
  ids: string[],
): Promise<Record<string, MatchXgTotals>> {
  return safeFallback(() => _getMatchXgTotalsCached(ids), {}, "getMatchXgTotals");
}

/**
 * Top dribblers by successful TakeOn events (WhoScored).
 * Backed by get_top_dribblers RPC. Keeps the full-season 900 bar rather than
 * the season's moving floor: this is a superlative ("top dribblers"), and the
 * whole point of the higher bar is to stop a substitute topping it off a
 * part-season. Callers wanting the moving floor pass it explicitly.
 */
async function _getTopDribblersCached(
  limit = 5,
  minMinutes = PERCENTILE_MINUTES_CAP,
  competitionCode = "EPL",
): Promise<TopDribbler[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_top_dribblers", {
    lim: limit,
    min_minutes: minMinutes,
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getTopDribblers RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTopDribblers(
  limit = 5,
  minMinutes = PERCENTILE_MINUTES_CAP,
  competitionCode = "EPL",
): Promise<TopDribbler[]> {
  return safeFallback(
    () => _getTopDribblersCached(limit, minMinutes, competitionCode),
    [],
    "getTopDribblers",
  );
}

/**
 * Top defensive workhorses (tackles + interceptions + recoveries + clearances + blocks).
 * Backed by get_top_defensive_workhorses RPC — min-minutes floor defaults to 1200.
 */
async function _getTopDefensiveWorkhorsesCached(
  limit = 5,
  minMinutes = 1200,
  competitionCode = "EPL",
): Promise<TopDefensiveWorkhorse[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_top_defensive_workhorses", {
    lim: limit,
    min_minutes: minMinutes,
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getTopDefensiveWorkhorses RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getTopDefensiveWorkhorses(
  limit = 5,
  minMinutes = 1200,
  competitionCode = "EPL",
): Promise<TopDefensiveWorkhorse[]> {
  return safeFallback(
    () => _getTopDefensiveWorkhorsesCached(limit, minMinutes, competitionCode),
    [],
    "getTopDefensiveWorkhorses",
  );
}

/**
 * Query: Season-wide player scatter data.
 * Returns one row per qualifying player (minutes >= min_minutes AND
 * the player's position string maps to GK/DEF/MID/FWD via normalize_position).
 * Frontend picks X/Y axes client-side from the returned stat columns.
 */
async function _getSeasonScatterCached(
  minMinutes = 450,
  competitionCode = "EPL",
): Promise<SeasonScatterPlayer[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_season_player_scatter", {
    min_minutes: minMinutes,
    p_competition_code: competitionCode,
  });

  if (error) throw new Error(`getSeasonScatter RPC failed: ${error.message}`);
  return data ?? [];
}

export async function getSeasonScatter(
  minMinutes = 450,
  competitionCode = "EPL",
): Promise<SeasonScatterPlayer[]> {
  return safeFallback(
    () => _getSeasonScatterCached(minMinutes, competitionCode),
    [],
    "getSeasonScatter",
  );
}

/**
 * Query 8: Featured match profile (most recent played match with full data)
 *
 * NOTE: uses .single() which returns an error of code PGRST116 when no
 * matches exist yet (start of season). That's a legitimate "no featured
 * match" state and shouldn't poison the cache, so we treat it as a null
 * return rather than throwing.
 */
async function _getFeaturedMatchSlugCached(): Promise<string | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase
    .from("matches")
    .select("home_team, away_team, match_date")
    .not("home_score", "is", null)
    .order("match_date", { ascending: false })
    .limit(1)
    .single();

  // PGRST116 = "no rows returned" from .single() — not an error condition
  // for us, just an empty state we want to cache.
  if (error && error.code !== "PGRST116") {
    throw new Error(`getFeaturedMatchSlug query failed: ${error.message}`);
  }
  if (!data) return null;

  const home = data.home_team.toLowerCase().replace(/\s+/g, "-");
  const away = data.away_team.toLowerCase().replace(/\s+/g, "-");
  return `${home}-vs-${away}-${data.match_date}`;
}

export async function getFeaturedMatchSlug(): Promise<string | null> {
  return safeFallback(_getFeaturedMatchSlugCached, null, "getFeaturedMatchSlug");
}

/* ══════════════════════════════════════════════════════════════════════
   Gameweek stat-card leaders
   Each RPC returns the single top performer from the latest gameweek of
   completed fixtures: the last run of consecutive match days, capped at
   Fri-Mon (migration 0144). `lookbackDays` is still accepted but no longer
   affects the window; it used to be an 8-day lookback that bled into the
   previous round.
   ══════════════════════════════════════════════════════════════════════ */

/** The leader row with a guaranteed `name`, or null if it has none to show.
 *
 *  The RPCs can return a player whose `name` is NULL (seen in La Liga),
 *  though the type says string. Every card calls `name.charAt` / `.split`,
 *  so one such row failed the whole /leagues/la-liga prerender. Fall back to
 *  the title-cased `normalized_name`; with neither, drop the leader, which
 *  the hub already handles (the slot gets its fallback card). */
function withLeaderName<T extends { name: string | null; normalized_name: string | null }>(
  row: T | undefined,
): (T & { name: string }) | null {
  if (!row) return null;
  const name =
    row.name?.trim() ||
    row.normalized_name?.trim().replace(/\b\w/g, (c) => c.toUpperCase()) ||
    null;
  return name ? { ...row, name } : null;
}

async function _getGameweekTopShooterCached(
  lookbackDays = 7,
  competitionCode = "EPL",
): Promise<GameweekTopShooter | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_gameweek_top_shooter", {
    lookback_days: lookbackDays,
    p_competition_code: competitionCode,
  });
  if (error) throw new Error(`getGameweekTopShooter RPC failed: ${error.message}`);
  return withLeaderName(data?.[0]);
}

export async function getGameweekTopShooter(
  lookbackDays = 7,
  competitionCode = "EPL",
): Promise<GameweekTopShooter | null> {
  return safeFallback(
    () => _getGameweekTopShooterCached(lookbackDays, competitionCode),
    null,
    "getGameweekTopShooter",
  );
}

async function _getGameweekTopCreatorCached(
  lookbackDays = 7,
  competitionCode = "EPL",
): Promise<GameweekTopCreator | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_gameweek_top_creator", {
    lookback_days: lookbackDays,
    p_competition_code: competitionCode,
  });
  if (error) throw new Error(`getGameweekTopCreator RPC failed: ${error.message}`);
  return withLeaderName(data?.[0]);
}

export async function getGameweekTopCreator(
  lookbackDays = 7,
  competitionCode = "EPL",
): Promise<GameweekTopCreator | null> {
  return safeFallback(
    () => _getGameweekTopCreatorCached(lookbackDays, competitionCode),
    null,
    "getGameweekTopCreator",
  );
}

async function _getGameweekTopDribblerCached(
  lookbackDays = 7,
  competitionCode = "EPL",
): Promise<GameweekTopDribbler | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_gameweek_top_dribbler", {
    lookback_days: lookbackDays,
    p_competition_code: competitionCode,
  });
  if (error) throw new Error(`getGameweekTopDribbler RPC failed: ${error.message}`);
  return withLeaderName(data?.[0]);
}

export async function getGameweekTopDribbler(
  lookbackDays = 7,
  competitionCode = "EPL",
): Promise<GameweekTopDribbler | null> {
  return safeFallback(
    () => _getGameweekTopDribblerCached(lookbackDays, competitionCode),
    null,
    "getGameweekTopDribbler",
  );
}

async function _getGameweekTopGoalkeeperCached(
  lookbackDays = 7,
  competitionCode = "EPL",
): Promise<GameweekTopGoalkeeper | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_gameweek_top_goalkeeper", {
    lookback_days: lookbackDays,
    p_competition_code: competitionCode,
  });
  if (error) throw new Error(`getGameweekTopGoalkeeper RPC failed: ${error.message}`);
  return withLeaderName(data?.[0]);
}

export async function getGameweekTopGoalkeeper(
  lookbackDays = 7,
  competitionCode = "EPL",
): Promise<GameweekTopGoalkeeper | null> {
  return safeFallback(
    () => _getGameweekTopGoalkeeperCached(lookbackDays, competitionCode),
    null,
    "getGameweekTopGoalkeeper",
  );
}

async function _getGameweekTopDefenderCached(
  lookbackDays = 7,
  competitionCode = "EPL",
): Promise<GameweekTopDefender | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_gameweek_top_defender", {
    lookback_days: lookbackDays,
    p_competition_code: competitionCode,
  });
  if (error) throw new Error(`getGameweekTopDefender RPC failed: ${error.message}`);
  return withLeaderName(data?.[0]);
}

export async function getGameweekTopDefender(
  lookbackDays = 7,
  competitionCode = "EPL",
): Promise<GameweekTopDefender | null> {
  return safeFallback(
    () => _getGameweekTopDefenderCached(lookbackDays, competitionCode),
    null,
    "getGameweekTopDefender",
  );
}
