import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import { PERCENTILE_MINUTES_CAP } from "@/lib/constants/percentiles";

/**
 * The minutes floor currently in force for a competition-season.
 *
 * The floor is no longer a constant the frontend can state from memory. It is
 * half the leading player's minutes in that competition-season, clamped to
 * [180, 900], so it rises every gameweek and settles at 900 around GW20 (see
 * migration 0115). That exists so profiles are not empty for the first ten
 * weeks of a season, and it means any copy explaining an empty section has to
 * ask the database what the bar actually is rather than asserting 900.
 *
 * This is only ever used for EXPLANATION and for leaderboard parameters. It
 * is not a gate: mv_player_radar applies the floor itself, so a player who
 * has a radar row has already cleared it and the frontend must not re-check.
 * Re-checking is what made the compare page hide players it had valid
 * percentiles for.
 */
async function _getPercentileFloorCached(
  competitionCode: string,
  seasonStartYear: number,
): Promise<number> {
  "use cache";
  cacheLife("max");
  cacheTag("player", "landing");

  const { data, error } = await supabase.rpc("get_percentile_floor", {
    p_competition_code: competitionCode,
    p_season_start_year: seasonStartYear,
  });
  if (error) {
    throw new Error(`get_percentile_floor failed: ${error.message}`);
  }
  return typeof data === "number" ? data : PERCENTILE_MINUTES_CAP;
}

/**
 * Falls back to the 900 cap rather than the 180 minimum. Both are wrong if we
 * get here, but they are wrong in opposite directions: the cap overstates the
 * bar in copy and narrows a leaderboard, while the minimum would understate
 * the bar and widen one. Overstating is the safer failure.
 */
export async function getPercentileFloor(
  competitionCode: string,
  seasonStartYear: number,
): Promise<number> {
  return safeFallback(
    () => _getPercentileFloorCached(competitionCode, seasonStartYear),
    PERCENTILE_MINUTES_CAP,
    "getPercentileFloor",
  );
}
