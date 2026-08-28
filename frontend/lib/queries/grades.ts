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
 * Higher than the 270 baked into the view, and deliberately so. 270 is right
 * for a player's own radar — a squad player should still see their profile.
 * It is wrong for a superlative. Percentiles are per-90 rates, so a
 * 309-minute substitute posts inflated rates off a third of a season: on the
 * 270 floor the "best forward in the Premier League" came out as a player
 * with 309 minutes, ahead of Saka and Salah. 900 minutes is ten full matches
 * — enough that the rate means something.
 */
const LEADERBOARD_MIN_MINUTES = 900;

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
): Promise<PlayerRoleGrade | null> {
  "use cache";
  cacheLife("max");
  cacheTag("player");

  const { data, error } = await supabase.rpc("get_player_role_grade", {
    p_slug: slug,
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
 * One player's Flickstat Grade, computed against others in the same role.
 *
 * Returns null when the player has no role we can place them in — the
 * dozen-odd players a season whose recorded position is a WhoScored
 * composite string like "Defender (Left, Right), Midfielder (Right)".
 * normalize_player_role() refuses to guess for those, so they keep their
 * radar and simply get no grade. The page must handle null rather than
 * rendering a zero.
 *
 * No minutes floor here, unlike the leaderboards. The 900-minute bar exists
 * to stop a substitute topping a superlative; a squad player looking at
 * their own page should still see their profile. `minutes` comes back so
 * the caller can caveat a small sample.
 */
export async function getPlayerRoleGrade(
  slug: string,
): Promise<PlayerRoleGrade | null> {
  return safeFallback(
    () => _getPlayerRoleGradeCached(slug),
    null,
    "getPlayerRoleGrade",
  );
}
