import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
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
import type { Match, MatchProfile } from "@/types/match";
import type { Team, MatchWithTeams } from "@/types/team";

/**
 * Matches for a given calendar month (with badges + colours).
 */
export async function getMatchesByMonth(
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

  if (error) {
    console.error("getMatchesByMonth error:", error);
    return [];
  }

  return data ?? [];
}
import type { Shot } from "@/types/feed";

/**
 * Query 1: Top scorers with full context
 * Canonical -> external IDs -> raw tables
 */
export async function getTopScorers(limit = 20): Promise<PlayerWithStats[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_top_scorers", {
    lim: limit,
  });

  if (error) {
    console.error("getTopScorers error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Query 2: Shots for given player IDs (for mini shot maps)
 */
export async function getShotsForPlayers(
  playerIds: string[]
): Promise<Shot[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase
    .from("raw_understat_shots_players")
    .select("x, y, xg, result, situation, shot_type, last_action, minute, player_id_us")
    .in("player_id_us", playerIds)
    .order("xg", { ascending: false });

  if (error) {
    console.error("getShotsForPlayers error:", error);
    return [];
  }

  // Landing page shots don't need match context — fill defaults for type compatibility
  return (data ?? []).map((s) => ({
    ...s,
    home_team: "",
    away_team: "",
    match_date: "",
  })) as Shot[];
}

/**
 * Query 3: Recent matches with scores
 */
export async function getRecentMatches(limit = 20): Promise<Match[]> {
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

  if (error) {
    console.error("getRecentMatches error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Query: Top creative players by xA (for Did You Know facts)
 * Separate from top scorers — different ordering
 */
export async function getTopCreators(limit = 5): Promise<PlayerWithStats[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_top_creators", {
    lim: limit,
  });

  if (error) {
    console.error("getTopCreators error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Query 5: All teams (for badges + colours on all cards)
 */
export async function getAllTeams(): Promise<Team[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase
    .from("teams")
    .select(
      "lens_team_id, name, normalized_name, badge_url, logo_url, colour_primary, colour_secondary"
    );

  if (error) {
    console.error("getAllTeams error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Query 6: Upcoming fixtures (future matches with badges)
 */
export async function getUpcomingFixtures(limit = 5): Promise<MatchWithTeams[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_upcoming_fixtures", {
    lim: limit,
  });

  if (error) {
    console.error("getUpcomingFixtures error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Query 7: Recent results with badges and colours
 */
export async function getRecentResults(limit = 6): Promise<MatchWithTeams[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_recent_results", {
    lim: limit,
  });

  if (error) {
    console.error("getRecentResults error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Top dribblers by successful TakeOn events (WhoScored).
 * Backed by get_top_dribblers RPC — min-minutes floor defaults to 900.
 */
export async function getTopDribblers(
  limit = 5,
  minMinutes = 900,
): Promise<TopDribbler[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_top_dribblers", {
    lim: limit,
    min_minutes: minMinutes,
  });

  if (error) {
    console.error("getTopDribblers error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Top defensive workhorses (tackles + interceptions + recoveries + clearances + blocks).
 * Backed by get_top_defensive_workhorses RPC — min-minutes floor defaults to 1200.
 */
export async function getTopDefensiveWorkhorses(
  limit = 5,
  minMinutes = 1200,
): Promise<TopDefensiveWorkhorse[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_top_defensive_workhorses", {
    lim: limit,
    min_minutes: minMinutes,
  });

  if (error) {
    console.error("getTopDefensiveWorkhorses error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Query: Season-wide player scatter data.
 * Returns one row per qualifying player (minutes >= min_minutes AND
 * the player's position string maps to GK/DEF/MID/FWD via normalize_position).
 * Frontend picks X/Y axes client-side from the returned stat columns.
 */
export async function getSeasonScatter(
  minMinutes = 450,
): Promise<SeasonScatterPlayer[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_season_player_scatter", {
    min_minutes: minMinutes,
  });

  if (error) {
    console.error("getSeasonScatter error:", error);
    return [];
  }

  return data ?? [];
}

/**
 * Query 8: Featured match profile (most recent played match with full data)
 */
export async function getFeaturedMatchSlug(): Promise<string | null> {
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

  if (error || !data) {
    console.error("getFeaturedMatchSlug error:", error);
    return null;
  }

  const home = data.home_team.toLowerCase().replace(/\s+/g, "-");
  const away = data.away_team.toLowerCase().replace(/\s+/g, "-");
  return `${home}-vs-${away}-${data.match_date}`;
}

/* ══════════════════════════════════════════════════════════════════════
   Gameweek stat-card leaders
   Each RPC returns the single top performer from the last `lookbackDays`
   days (default 7) of completed fixtures.
   ══════════════════════════════════════════════════════════════════════ */

export async function getGameweekTopShooter(
  lookbackDays = 7,
): Promise<GameweekTopShooter | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_gameweek_top_shooter", {
    lookback_days: lookbackDays,
  });
  if (error) {
    console.error("getGameweekTopShooter error:", error);
    return null;
  }
  return data?.[0] ?? null;
}

export async function getGameweekTopCreator(
  lookbackDays = 7,
): Promise<GameweekTopCreator | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_gameweek_top_creator", {
    lookback_days: lookbackDays,
  });
  if (error) {
    console.error("getGameweekTopCreator error:", error);
    return null;
  }
  return data?.[0] ?? null;
}

export async function getGameweekTopDribbler(
  lookbackDays = 7,
): Promise<GameweekTopDribbler | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_gameweek_top_dribbler", {
    lookback_days: lookbackDays,
  });
  if (error) {
    console.error("getGameweekTopDribbler error:", error);
    return null;
  }
  return data?.[0] ?? null;
}

export async function getGameweekTopGoalkeeper(
  lookbackDays = 7,
): Promise<GameweekTopGoalkeeper | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_gameweek_top_goalkeeper", {
    lookback_days: lookbackDays,
  });
  if (error) {
    console.error("getGameweekTopGoalkeeper error:", error);
    return null;
  }
  return data?.[0] ?? null;
}

export async function getGameweekTopDefender(
  lookbackDays = 7,
): Promise<GameweekTopDefender | null> {
  "use cache";
  cacheLife("max");
  cacheTag("landing");

  const { data, error } = await supabase.rpc("get_gameweek_top_defender", {
    lookback_days: lookbackDays,
  });
  if (error) {
    console.error("getGameweekTopDefender error:", error);
    return null;
  }
  return data?.[0] ?? null;
}
