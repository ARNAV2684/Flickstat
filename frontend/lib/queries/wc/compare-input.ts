import type { PlayerProfile, PlayerEventStats, PlayerAppearanceStats, DerivedPlayerStats } from "@/types/player";
import type { PlayerCompareInput } from "@/lib/utils/compare-stats";
import type { WcPlayerProfile } from "@/types/wc";
import type { WcPlayerTournamentStats, WcDefensiveRecord } from "@/lib/queries/wc/player-analysis";
import type { Shot } from "@/types/feed";
import { lightenIfVisible } from "@/lib/utils/match-colors";

/**
 * Adapt WC player data into the EPL compare-page shapes so the WC compare page
 * can reuse the EPL components verbatim (CompareHeader / CompareStatTable /
 * CompareShotMap / CompareHeatmap) — same polish, WC data + branding.
 *
 * `PlayerProfile` extends `PlayerWithStats` and carries many EPL/Understat-only
 * fields with no WC source, so we populate only the fields the compare surfaces
 * actually read (verified):
 *   • header   → name, colour_primary, photo/cutout, badge_url, team_name, position
 *   • stat tbl → the `_us` stat fields the `buildCompareTable` accessors pull
 *   • shot/heat→ name, team_name
 * `team_slug`/`normalized_name` are left null so the header renders plain text
 * (no links into EPL routes). Everything else is cast away.
 */

const NEUTRAL = "#9ca3af";

export function wcCompareProfile(
  player: WcPlayerProfile,
  ts: WcPlayerTournamentStats,
  events: PlayerEventStats | null,
): PlayerProfile {
  return {
    name: player.full_name,
    normalized_name: null,
    team_name: player.nation?.country_name ?? null,
    team_slug: null,
    position: player.position,
    photo_url: player.photo_url,
    cutout_url: player.cutout_url,
    badge_url: player.nation?.badge_url ?? null,
    colour_primary: lightenIfVisible(player.nation?.colour_primary ?? NEUTRAL),
    colour_secondary: player.nation?.colour_secondary ?? null,
    // ── stat-table `_us` fields, sourced from BSD tournament aggregates ──
    goals_us: ts.goals,
    npg_us: ts.goals, // BSD tournament totals don't split penalties; ≈ goals
    npxg_us: ts.xg, // BSD xG (incl. pens) as npxG proxy — same as the radar
    assists_us: ts.assists,
    xa_us: ts.xa,
    key_passes_us: ts.key_passes,
    minutes_us: ts.minutes,
    yellow_cards_us: events?.yellow_cards ?? null,
    red_cards_us: events?.straight_red_cards ?? null,
  } as unknown as PlayerProfile;
}

export function wcCompareInput(
  player: WcPlayerProfile,
  ts: WcPlayerTournamentStats,
  events: PlayerEventStats | null,
  shots: Shot[],
  defensive: WcDefensiveRecord | null = null,
  isGoalkeeper = false,
): PlayerCompareInput {
  // Set-piece + headed-shot counts from BSD shots (body_part='head',
  // situation='penalty'/'free-kick'). Penalties/FK goals are rare → null when
  // none, so the row reads "—" rather than a noisy "0" (matches EPL's intent).
  const headed = shots.filter((s) => s.last_action === "head").length;
  const pens = shots.filter((s) => s.situation === "penalty");
  const pensScored = pens.filter((s) => s.result === "Goal").length;
  const fkGoals = shots.filter((s) => s.situation === "free-kick" && s.result === "Goal").length;

  const derived: DerivedPlayerStats = {
    goalsPerNinety: null,
    assistsPerNinety: null,
    xgPerShot: ts.shots > 0 ? ts.xg / ts.shots : null,
    shotAccuracy: ts.shots > 0 ? (ts.shots_on_target / ts.shots) * 100 : null,
    conversionRate: ts.shots > 0 ? (ts.goals / ts.shots) * 100 : null,
    xgDifference: ts.goals - ts.xg,
    minutesPerGoal: ts.goals > 0 ? ts.minutes / ts.goals : null,
    headedShots: shots.length > 0 ? headed : null,
    headedShotsOnTargetPct: null,
    penaltiesTaken: pens.length > 0 ? pens.length : null,
    penaltiesScored: pens.length > 0 ? pensScored : null,
    freeKickGoals: fkGoals > 0 ? fkGoals : null,
  };

  return {
    profile: wcCompareProfile(player, ts, events),
    events,
    longBalls: null,
    // Keepers: derive Save% / Goals Conceded / Clean Sheets from the same
    // match-score record. Penalties faced/saved have no WC source (those rows
    // are hidden on the WC table). Null for outfielders.
    gkStats:
      isGoalkeeper && defensive
        ? {
            matches_played: ts.apps,
            goals_conceded: defensive.goals_conceded,
            clean_sheets: defensive.clean_sheets,
            penalties_faced: 0,
            penalties_saved: 0,
          }
        : null,
    // matches_played always set; goals_conceded/clean_sheets only when a
    // defensive record was derived (defenders) — otherwise left undefined so
    // those rows render "—" rather than a misleading 0.
    appearanceStats: {
      matches_played: ts.apps,
      ...(defensive
        ? { goals_conceded: defensive.goals_conceded, clean_sheets: defensive.clean_sheets }
        : {}),
    } as unknown as PlayerAppearanceStats,
    derived,
  };
}
