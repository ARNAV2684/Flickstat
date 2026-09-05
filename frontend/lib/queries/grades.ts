import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import {
  computeRoleGrades,
  isPlayerRole,
  roleStandout,
  PLAYER_ROLES,
  type PlayerRole,
  type RoleGrades,
} from "@/lib/utils/grades-club";
import { MIN_PERCENTILE_MINUTES } from "@/lib/constants/percentiles";
import type { GradeTier } from "@/lib/utils/wc/grades";

/**
 * Flickstat Grades for club football.
 *
 * Grades were built for the World Cup and had only ever run there. The engine
 * is competition-agnostic — a weighted average over a percentile map — so the
 * work was never the maths, it was having percentiles for club players at
 * all. Migration 0050 added those; 0053 added the role-pooled ones this uses.
 *
 * Reads get_player_role_percentile_pool, NOT get_player_percentile_pool. The
 * difference is which players a percentile is measured against: the role pool
 * compares a striker to other strikers. The four-bucket pool put wingers and
 * centre-forwards in one group and produced a leaderboard where the league's
 * top scorer graded 56 and finished fourth. See lib/utils/grades-club.ts.
 *
 * Grading happens here rather than in SQL on purpose: the aspect weights are
 * the definition of a Flickstat Grade, and a second copy in a migration would
 * drift from the one the player page renders.
 *
 * PERCENTILE SCOPE. `league` percentiles are within-role AND
 * within-competition. Cross-league comparison needs the `euro` scope, which
 * exists in the view but isn't used yet: with one league's data in the table
 * a "European" percentile is the Premier League wearing a different label.
 */

export interface GradedPlayer {
  lens_player_id: string;
  name: string;
  slug: string;
  photo_url: string | null;
  team_name: string | null;
  role: PlayerRole;
  minutes: number;
  grades: RoleGrades;
  standout: { label: string; score: number } | null;
}

interface PoolRow {
  lens_player_id: string;
  name: string;
  slug: string;
  photo_url: string | null;
  team_name: string | null;
  role: string | null;
  minutes: number;
  percentiles: Record<string, number | null> | null;
}

/**
 * Minutes floor for leaderboards and tiers.
 *
 * This used to be a local 900 sitting above the view's own 270, on the
 * reasoning that 270 was right for a player's own radar but wrong for a
 * superlative. That split is what let the same player be above the bar on one
 * surface and below it on another. Migration 0113 moved 900 into
 * mv_player_radar itself, so the floor is now the same everywhere and this
 * passes the shared constant rather than a second opinion.
 */
const LEADERBOARD_MIN_MINUTES = MIN_PERCENTILE_MINUTES;

async function _getGradedPlayersCached(
  competitionCode: string,
  seasonStartYear: number,
  minMinutes: number,
): Promise<GradedPlayer[]> {
  "use cache";
  cacheLife("max");
  cacheTag("player", "landing");

  const { data, error } = await supabase.rpc(
    "get_player_role_percentile_pool",
    {
      p_competition_code: competitionCode,
      p_season_start_year: seasonStartYear,
      p_scope: "league",
      p_min_minutes: minMinutes,
    },
  );
  if (error) {
    throw new Error(`get_player_role_percentile_pool failed: ${error.message}`);
  }

  const rows = (data ?? []) as PoolRow[];

  return rows
    .filter((r) => isPlayerRole(r.role) && r.percentiles != null)
    .map((r) => {
      const role = r.role as PlayerRole;
      const grades = computeRoleGrades(role, r.percentiles ?? {});
      const top = roleStandout(grades);
      return {
        lens_player_id: r.lens_player_id,
        name: r.name,
        slug: r.slug,
        photo_url: r.photo_url,
        team_name: r.team_name,
        role,
        minutes: r.minutes,
        grades,
        standout: top ? { label: top.label, score: top.score } : null,
      };
    })
    .sort((a, b) => b.grades.overall - a.grades.overall);
}

export async function getGradedPlayers(
  competitionCode: string,
  seasonStartYear: number,
  minMinutes = LEADERBOARD_MIN_MINUTES,
): Promise<GradedPlayer[]> {
  return safeFallback(
    () => _getGradedPlayersCached(competitionCode, seasonStartYear, minMinutes),
    [],
    "getGradedPlayers",
  );
}

/**
 * Flattened row for the leaderboard. Defined here rather than in the
 * component so the shape travels with the data that produces it.
 */
export interface GradeLeaderRow {
  slug: string;
  name: string;
  team_name: string | null;
  photo_url: string | null;
  overall: number;
  tier: GradeTier;
  minutes: number;
  standoutLabel: string | null;
}

function toLeaderRow(p: GradedPlayer): GradeLeaderRow {
  return {
    slug: p.slug,
    name: p.name,
    team_name: p.team_name,
    photo_url: p.photo_url,
    overall: p.grades.overall,
    tier: p.grades.tier,
    minutes: p.minutes,
    standoutLabel: p.standout?.label ?? null,
  };
}

/** Top `limit` players in each role, keyed by role. */
export async function getGradeLeadersByRole(
  competitionCode: string,
  seasonStartYear: number,
  limit = 5,
): Promise<Record<PlayerRole, GradeLeaderRow[]>> {
  const all = await getGradedPlayers(competitionCode, seasonStartYear);
  const out = {} as Record<PlayerRole, GradeLeaderRow[]>;
  for (const role of PLAYER_ROLES) {
    out[role] = all
      .filter((p) => p.role === role)
      .slice(0, limit)
      .map(toLeaderRow);
  }
  return out;
}

export interface GradeTierGroup {
  tier: GradeTier;
  players: { slug: string; name: string; overall: number }[];
}

/**
 * The season's players bucketed into grade tiers, best tier first.
 *
 * Tiers use the same thresholds the player page badges with, so a name in
 * "Elite" here carries an Elite badge there. Capped per tier because the
 * lower bands hold hundreds of players and a tier list is a glance, not a
 * directory.
 *
 * Roles are mixed here by design. That's the one comparison the grade IS
 * built to support: every score means "how good at your own job", so a 90
 * centre-back and a 90 striker genuinely belong on the same row.
 */
export async function getGradeTiers(
  competitionCode: string,
  seasonStartYear: number,
  perTier = 12,
): Promise<GradeTierGroup[]> {
  const all = await getGradedPlayers(competitionCode, seasonStartYear);
  const order: GradeTier[] = [
    "Elite",
    "Excellent",
    "Strong",
    "Solid",
    "Developing",
  ];

  return order
    .map((tier) => ({
      tier,
      players: all
        .filter((p) => p.grades.tier === tier)
        .slice(0, perTier)
        .map((p) => ({
          slug: p.slug,
          name: p.name,
          overall: p.grades.overall,
        })),
    }))
    .filter((g) => g.players.length > 0);
}

/* ── Single player ────────────────────────────────────────────────────── */

export interface PlayerRoleGrade {
  role: PlayerRole;
  competitionCode: string;
  seasonStartYear: number;
  minutes: number;
  /** How many players share this role in the same competition-season. */
  roleSize: number;
  grades: RoleGrades;
}

interface RoleGradeRow {
  lens_player_id: string;
  role: string | null;
  competition_code: string;
  season_start_year: number;
  minutes: number;
  role_size: number;
  percentiles: Record<string, number | null> | null;
}

async function _getPlayerRoleGradeCached(
  slug: string,
  competitionCode: string,
  seasonStartYear: number,
): Promise<PlayerRoleGrade | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_role_grade", {
    p_slug: slug,
    p_competition_code: competitionCode,
    p_season_start_year: seasonStartYear,
  });
  if (error) {
    throw new Error(`get_player_role_grade failed: ${error.message}`);
  }

  const row = (data ?? [])[0] as RoleGradeRow | undefined;
  if (!row || !isPlayerRole(row.role) || !row.percentiles) return null;

  const role = row.role as PlayerRole;
  return {
    role,
    competitionCode: row.competition_code,
    seasonStartYear: row.season_start_year,
    minutes: row.minutes,
    roleSize: row.role_size,
    grades: computeRoleGrades(role, row.percentiles),
  };
}

/**
 * One player's Flickstat Grade for a specific competition-season.
 *
 * THE SEASON IS REQUIRED, and that is the whole point of the argument. This
 * used to take a slug alone and resolve the season itself with `order by
 * season_start_year desc limit 1`, which meant it answered a different
 * question from every other panel on the page: the page resolves one scope
 * through resolvePlayerScope() and hands it to the shot map, the heatmap, the
 * radar and the stat cards, and the grade quietly went and picked its own.
 * Cody Gakpo's 2026/27 page therefore showed a grade he earned in 2025/26,
 * against a pool of 61 wingers who were not in the season being displayed.
 *
 * Returns null in three cases the caller cannot tell apart from the return
 * value alone, so the empty state must not assert a specific one:
 *   - no placeable role (a WhoScored composite position like "Defender
 *     (Left, Right), Midfielder (Right)" that normalize_player_role() won't
 *     guess at),
 *   - fewer than MIN_PERCENTILE_MINUTES in this competition-season,
 *   - a role pool below MIN_PERCENTILE_POOL, where a rank carries no
 *     information.
 *
 * The minutes floor is no longer a leaderboard-only rule. It lives in
 * mv_player_role_radar's source view now, so a player's own page and the
 * leaderboards agree about who qualifies.
 */
export async function getPlayerRoleGrade(
  slug: string,
  scope: { competitionCode: string; seasonStartYear: number },
): Promise<PlayerRoleGrade | null> {
  return safeFallback(
    () =>
      _getPlayerRoleGradeCached(
        slug,
        scope.competitionCode,
        scope.seasonStartYear,
      ),
    null,
    "getPlayerRoleGrade",
  );
}
