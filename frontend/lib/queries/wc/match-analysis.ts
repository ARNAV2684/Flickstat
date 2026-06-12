import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type { MatchTeamStats } from "@/types/match";

/**
 * World Cup 2026 — post-match analysis readers.
 *
 * The match page's analysis section reuses the EPL viz components, so these
 * readers transform the WC raw provider tables (BSD / WhoScored) into the exact
 * shapes those components expect (see `@/types/match`). House cache pattern:
 * an inner `"use cache"` fn that THROWS on error, behind `safeFallback` so a
 * transient failure can't poison the cache with a permanent null
 * (see `lib/queries/safe-cache.ts`).
 *
 * Keyed by FIFA `match_no` (the page's param) and tagged `wc-match-<n>` so the
 * scrape pipeline's revalidate bust refreshes them.
 */

/** num(v) — coerce a possibly-string/undefined BSD numeric to a finite number. */
function num(v: unknown): number {
  const n = typeof v === "string" ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
}

interface BsdTeamStats {
  ball_possession?: number;
  total_shots?: number;
  shots_on_target?: number;
  passes?: number;
  pass_accuracy_pct?: number;
  corner_kicks?: number;
  total_tackles?: number;
  tackles?: number;
  interceptions?: number;
  fouls?: number;
  clearances?: number;
  aerial_duels?: { value?: number };
}

/**
 * Aggregated team stats for the broadcast-style StatBars, from BSD's
 * `team_stats_home/away` JSONB (a full stat block). `key_passes` isn't in the
 * team block, so it's summed from `wc_raw_bsd_player_stats`.
 */
async function _getWcMatchTeamStatsCached(
  matchNo: number,
): Promise<MatchTeamStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);

  const { data: matchRows, error: matchErr } = await supabase
    .from("wc_matches")
    .select("bsd_event_id")
    .eq("match_no", matchNo)
    .limit(1);
  if (matchErr)
    throw new Error(`getWcMatchTeamStats match lookup failed: ${matchErr.message}`);
  const bsdEventId = matchRows?.[0]?.bsd_event_id;
  if (!bsdEventId) return null;

  const [bsdRes, psRes] = await Promise.all([
    supabase
      .from("wc_raw_bsd_matches")
      .select("home_team_id, away_team_id, team_stats_home, team_stats_away")
      .eq("bsd_event_id", bsdEventId)
      .limit(1),
    supabase
      .from("wc_raw_bsd_player_stats")
      .select("team_id, key_pass")
      .eq("bsd_event_id", bsdEventId),
  ]);
  if (bsdRes.error)
    throw new Error(`getWcMatchTeamStats bsd select failed: ${bsdRes.error.message}`);
  if (psRes.error)
    throw new Error(`getWcMatchTeamStats player-stats select failed: ${psRes.error.message}`);

  const m = bsdRes.data?.[0];
  const home = (m?.team_stats_home ?? null) as BsdTeamStats | null;
  const away = (m?.team_stats_away ?? null) as BsdTeamStats | null;
  if (!home || !away) return null; // not played / stats not scraped yet

  // key_passes: sum BSD per-player key_pass, split by team into home/away.
  let keyHome = 0;
  let keyAway = 0;
  for (const r of psRes.data ?? []) {
    if (r.team_id === m?.home_team_id) keyHome += num(r.key_pass);
    else if (r.team_id === m?.away_team_id) keyAway += num(r.key_pass);
  }

  return {
    possession_home: num(home.ball_possession),
    possession_away: num(away.ball_possession),
    shots_home: num(home.total_shots),
    shots_away: num(away.total_shots),
    shots_on_target_home: num(home.shots_on_target),
    shots_on_target_away: num(away.shots_on_target),
    passes_home: num(home.passes),
    passes_away: num(away.passes),
    pass_accuracy_home: num(home.pass_accuracy_pct),
    pass_accuracy_away: num(away.pass_accuracy_pct),
    key_passes_home: keyHome,
    key_passes_away: keyAway,
    corners_home: num(home.corner_kicks),
    corners_away: num(away.corner_kicks),
    tackles_home: num(home.total_tackles ?? home.tackles),
    tackles_away: num(away.total_tackles ?? away.tackles),
    interceptions_home: num(home.interceptions),
    interceptions_away: num(away.interceptions),
    fouls_home: num(home.fouls),
    fouls_away: num(away.fouls),
    aerials_won_home: num(home.aerial_duels?.value),
    aerials_won_away: num(away.aerial_duels?.value),
    clearances_home: num(home.clearances),
    clearances_away: num(away.clearances),
  };
}

export async function getWcMatchTeamStats(
  matchNo: number,
): Promise<MatchTeamStats | null> {
  return safeFallback(
    () => _getWcMatchTeamStatsCached(matchNo),
    null,
    "getWcMatchTeamStats",
  );
}
