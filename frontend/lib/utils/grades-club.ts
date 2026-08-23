import {
  ASPECTS_BY_POSITION,
  tierFor,
  weightedAvg,
  type Aspect,
  type AspectScore,
  type GradeTier,
  type Percentiles,
} from "@/lib/utils/wc/grades";

/**
 * Flickstat Grades for club football — role-pooled.
 *
 * WHY THIS EXISTS SEPARATELY FROM THE WORLD CUP ENGINE
 *
 * The World Cup grades against four buckets: Goalkeeper, Defender,
 * Midfielder, Forward. Over a 48-team tournament with a handful of games
 * each, that's about as fine as the sample supports. Over a 38-game league
 * season it isn't, and the failure is not subtle:
 *
 *   Erling Haaland   finishing 100   progression 6    overall 56
 *   Jérémy Doku      finishing 44    progression 99   overall 71
 *
 * Both were graded as "Forward". Haaland's 6th-percentile progression is not
 * a flaw — a number 9 is not meant to carry the ball from deep. He was being
 * measured against wingers doing a different job.
 *
 * Two things change here, and both matter:
 *
 *   1. The POOL. mv_player_role_radar (migration 0053) re-ranks the same
 *      per-90 rates within eight roles, so Haaland's percentiles are against
 *      other strikers. His progression moved 6 → 34 on that change alone,
 *      without a single weight being touched.
 *
 *   2. The WEIGHTS. What a role is FOR differs. A centre-back is judged on
 *      defending and distribution; a striker overwhelmingly on finishing; a
 *      full-back on a genuine mix because the modern job is a mix.
 *
 * The aspect definitions themselves (which percentiles feed Finishing, etc.)
 * are imported from the WC engine rather than restated, so there is one
 * definition of what "Creativity" means across the product. Only the blend
 * is role-specific.
 */

export type PlayerRole =
  | "Goalkeeper"
  | "Centre-Back"
  | "Full-Back"
  | "Defensive Midfielder"
  | "Central Midfielder"
  | "Attacking Midfielder"
  | "Winger"
  | "Striker";

export const PLAYER_ROLES: PlayerRole[] = [
  "Goalkeeper",
  "Centre-Back",
  "Full-Back",
  "Defensive Midfielder",
  "Central Midfielder",
  "Attacking Midfielder",
  "Winger",
  "Striker",
];

/** Compact labels — eight full role names don't fit a mobile rail. */
export const ROLE_SHORT: Record<PlayerRole, string> = {
  Goalkeeper: "GK",
  "Centre-Back": "CB",
  "Full-Back": "FB",
  "Defensive Midfielder": "DM",
  "Central Midfielder": "CM",
  "Attacking Midfielder": "AM",
  Winger: "W",
  Striker: "ST",
};

const OUTFIELD_ASPECTS = ASPECTS_BY_POSITION.Forward;
const GK_ASPECTS = ASPECTS_BY_POSITION.Goalkeeper;

export const ASPECTS_BY_ROLE: Record<PlayerRole, typeof OUTFIELD_ASPECTS> = {
  Goalkeeper: GK_ASPECTS,
  "Centre-Back": OUTFIELD_ASPECTS,
  "Full-Back": OUTFIELD_ASPECTS,
  "Defensive Midfielder": OUTFIELD_ASPECTS,
  "Central Midfielder": OUTFIELD_ASPECTS,
  "Attacking Midfielder": OUTFIELD_ASPECTS,
  Winger: OUTFIELD_ASPECTS,
  Striker: OUTFIELD_ASPECTS,
};

/**
 * Overall = role-weighted blend of aspect scores.
 *
 * Read each row as a description of the job. A striker is 58% finishing
 * because that is what the role is for; the remaining weight stops a pure
 * poacher from grading identically to a striker who also links play. A
 * full-back is spread almost evenly, which is the honest description of a
 * position that now defends a flank and supplies one.
 *
 * Finishing keeps a small weight even for centre-backs — set-piece goals are
 * a real part of the job — but small enough that it can't decide the grade.
 */
export const ROLE_OVERALL_WEIGHTS: Record<
  PlayerRole,
  Partial<Record<Aspect, number>>
> = {
  Goalkeeper: {
    shot_stopping: 0.5,
    command: 0.2,
    sweeping: 0.15,
    distribution: 0.15,
  },
  "Centre-Back": {
    defending: 0.5,
    distribution: 0.26,
    progression: 0.12,
    finishing: 0.08,
    creativity: 0.04,
  },
  "Full-Back": {
    defending: 0.28,
    creativity: 0.26,
    progression: 0.24,
    distribution: 0.16,
    finishing: 0.06,
  },
  "Defensive Midfielder": {
    defending: 0.36,
    distribution: 0.3,
    progression: 0.2,
    creativity: 0.12,
    finishing: 0.02,
  },
  "Central Midfielder": {
    distribution: 0.26,
    progression: 0.24,
    creativity: 0.22,
    defending: 0.2,
    finishing: 0.08,
  },
  "Attacking Midfielder": {
    creativity: 0.36,
    finishing: 0.24,
    progression: 0.22,
    distribution: 0.12,
    defending: 0.06,
  },
  Winger: {
    creativity: 0.3,
    progression: 0.28,
    finishing: 0.28,
    distribution: 0.08,
    defending: 0.06,
  },
  Striker: {
    finishing: 0.58,
    creativity: 0.2,
    progression: 0.08,
    distribution: 0.06,
    defending: 0.08,
  },
};

export interface RoleGrades {
  role: PlayerRole;
  overall: number;
  tier: GradeTier;
  aspects: AspectScore[];
}

export function computeRoleGrades(
  role: PlayerRole,
  percentiles: Percentiles,
): RoleGrades {
  const defs = ASPECTS_BY_ROLE[role];
  const aspects: AspectScore[] = defs.map((d) => ({
    key: d.key,
    label: d.label,
    blurb: d.blurb,
    score: Math.round(weightedAvg(percentiles, d.weights)),
    components: Object.keys(d.weights).map((k) => ({
      key: k,
      value: Math.round((percentiles[k] ?? 0) as number),
    })),
  }));

  const aspectScores: Percentiles = Object.fromEntries(
    aspects.map((a) => [a.key, a.score]),
  );
  const overall = Math.round(
    weightedAvg(
      aspectScores,
      ROLE_OVERALL_WEIGHTS[role] as Record<string, number>,
    ),
  );

  return { role, overall, tier: tierFor(overall), aspects };
}

/** The player's single best aspect, when it clears a bar worth badging. */
export function roleStandout(
  grades: RoleGrades,
  min = 75,
): AspectScore | null {
  const top = [...grades.aspects].sort((a, b) => b.score - a.score)[0];
  return top && top.score >= min ? top : null;
}

export function isPlayerRole(v: string | null): v is PlayerRole {
  return v != null && (PLAYER_ROLES as string[]).includes(v);
}
