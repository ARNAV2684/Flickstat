import type { PositionCategory } from "@/types/player";
import { WC_THEME } from "@/lib/constants/wc";

/**
 * Flickstat Grades — World Cup 2026.
 *
 * Proprietary aspect scores + an overall grade, built ENTIRELY from the
 * within-position percentiles in `mv_wc_player_radar` (migration 0025/0026). An
 * aspect score is a weighted average of the relevant percentiles, so it reads as
 * "vs others in your position" (0–100). The overall grade is a position-weighted
 * blend of the aspects → "how good at YOUR role", which is fair to compare across
 * positions (a 90 forward and a 90 defender are each top-10% at their job).
 *
 * Everything is transparent and tunable: aspect definitions + weights live here,
 * and the player card can show the component percentiles behind each grade.
 * Scoped to THIS tournament only (the engine's pool), minutes-floored.
 *
 * Known v1 limitation: GK Shot-Stopping uses save VOLUME percentile (the engine
 * has no per-keeper save% / goals-prevented). Refine later if we fold GC into
 * the MV.
 */

export type Aspect =
  | "finishing"
  | "creativity"
  | "progression"
  | "distribution"
  | "defending"
  | "shot_stopping"
  | "command"
  | "sweeping";

export interface AspectDef {
  key: Aspect;
  label: string;
  /** Short blurb for the transparent breakdown / tooltip. */
  blurb: string;
  /** percentile key (from the radar `percentiles`) → weight. Need not sum to 1;
   *  the average is weight-normalised over the keys that have data. */
  weights: Record<string, number>;
}

/* ── Aspect definitions ─────────────────────────────────────────────────── */

const FINISHING: AspectDef = {
  key: "finishing", label: "Finishing", blurb: "Goal threat & shot output",
  weights: { goals: 0.45, npxg: 0.35, shots: 0.20 },
};
const CREATIVITY: AspectDef = {
  key: "creativity", label: "Creativity", blurb: "Chance creation",
  weights: { assists: 0.35, xa: 0.35, key_passes: 0.30 },
};
const PROGRESSION: AspectDef = {
  key: "progression", label: "Progression", blurb: "Moving the ball forward",
  weights: { prog_passes: 0.55, take_ons: 0.45 },
};
const DISTRIBUTION: AspectDef = {
  key: "distribution", label: "Distribution", blurb: "Passing quality & volume",
  weights: { pass_accuracy: 0.5, passes: 0.3, prog_passes: 0.2 },
};
const DEFENDING: AspectDef = {
  key: "defending", label: "Defending", blurb: "Ball-winning & duels",
  weights: { tackles: 0.25, interceptions: 0.25, clearances: 0.2, recoveries: 0.15, aerials: 0.15 },
};

const GK_SHOT_STOPPING: AspectDef = {
  key: "shot_stopping", label: "Shot-Stopping", blurb: "Save output",
  weights: { saves: 1.0 },
};
const GK_COMMAND: AspectDef = {
  key: "command", label: "Command", blurb: "Claiming & aerial control",
  weights: { claims: 0.5, aerials: 0.5 },
};
const GK_SWEEPING: AspectDef = {
  key: "sweeping", label: "Sweeping", blurb: "Proactive defending",
  weights: { sweeper: 0.5, recoveries: 0.5 },
};
const GK_DISTRIBUTION: AspectDef = {
  key: "distribution", label: "Distribution", blurb: "Passing quality & volume",
  weights: { pass_accuracy: 0.5, passes: 0.25, prog_passes: 0.25 },
};

const OUTFIELD_ASPECTS: AspectDef[] = [FINISHING, CREATIVITY, PROGRESSION, DISTRIBUTION, DEFENDING];
const GK_ASPECTS: AspectDef[] = [GK_SHOT_STOPPING, GK_COMMAND, GK_SWEEPING, GK_DISTRIBUTION];

export const ASPECTS_BY_POSITION: Record<PositionCategory, AspectDef[]> = {
  Forward: OUTFIELD_ASPECTS,
  Midfielder: OUTFIELD_ASPECTS,
  Defender: OUTFIELD_ASPECTS,
  Goalkeeper: GK_ASPECTS,
};

/** Overall = position-weighted blend of aspect scores. */
const OVERALL_WEIGHTS: Record<PositionCategory, Partial<Record<Aspect, number>>> = {
  Forward:    { finishing: 0.35, creativity: 0.25, progression: 0.15, distribution: 0.1, defending: 0.15 },
  Midfielder: { distribution: 0.25, creativity: 0.22, defending: 0.21, progression: 0.2, finishing: 0.12 },
  Defender:   { defending: 0.42, distribution: 0.25, progression: 0.13, creativity: 0.1, finishing: 0.1 },
  Goalkeeper: { shot_stopping: 0.5, command: 0.2, sweeping: 0.15, distribution: 0.15 },
};

/* ── Tiers ──────────────────────────────────────────────────────────────── */

export type GradeTier = "Elite" | "Excellent" | "Strong" | "Solid" | "Contributor";

/**
 * Tier floors, highest first. The one definition of what each tier means:
 * tierFor() reads it, and the player grade card draws its tier scale from it,
 * so the scale on screen cannot disagree with the label beside it.
 */
export const TIER_FLOORS: readonly { tier: GradeTier; min: number }[] = [
  { tier: "Elite", min: 90 },
  { tier: "Excellent", min: 78 },
  { tier: "Strong", min: 62 },
  { tier: "Solid", min: 45 },
  { tier: "Contributor", min: 0 },
];

export function tierFor(score: number): GradeTier {
  return (TIER_FLOORS.find((t) => score >= t.min) ?? TIER_FLOORS[TIER_FLOORS.length - 1]).tier;
}

/** Shared tier → display colour (used by the grade card + hub leaderboards). */
export const TIER_COLOUR: Record<GradeTier, string> = {
  Elite: WC_THEME.gold,
  Excellent: "#5cd08f",
  Strong: "#56b6e8",
  Solid: "#9aa7b2",
  Contributor: "#7c8696",
};

export function scoreColour(score: number): string {
  return TIER_COLOUR[tierFor(score)];
}

/* ── Computation ────────────────────────────────────────────────────────── */

export type Percentiles = Record<string, number | null | undefined>;

export function weightedAvg(
  p: Percentiles,
  weights: Record<string, number>,
): number {
  let sum = 0;
  let wsum = 0;
  for (const k in weights) {
    const v = p[k];
    if (v == null) continue;
    sum += v * weights[k];
    wsum += weights[k];
  }
  return wsum > 0 ? sum / wsum : 0;
}

export interface AspectScore {
  key: Aspect;
  label: string;
  blurb: string;
  score: number;
  /** The component percentiles behind this aspect, for the transparent breakdown. */
  components: { key: string; value: number }[];
}

export interface PlayerGrades {
  position: PositionCategory;
  overall: number;
  tier: GradeTier;
  aspects: AspectScore[];
}

export function computeGrades(position: PositionCategory, percentiles: Percentiles): PlayerGrades {
  const defs = ASPECTS_BY_POSITION[position];
  const aspects: AspectScore[] = defs.map((d) => ({
    key: d.key,
    label: d.label,
    blurb: d.blurb,
    score: Math.round(weightedAvg(percentiles, d.weights)),
    components: Object.keys(d.weights)
      .map((k) => ({ key: k, value: Math.round((percentiles[k] ?? 0) as number) })),
  }));

  const aspectScores: Percentiles = Object.fromEntries(aspects.map((a) => [a.key, a.score]));
  const overall = Math.round(weightedAvg(aspectScores, OVERALL_WEIGHTS[position] as Record<string, number>));

  return { position, overall, tier: tierFor(overall), aspects };
}

/** The player's single best aspect (for a card badge), if it clears a bar. */
export function standoutAspect(grades: PlayerGrades, min = 80): AspectScore | null {
  const top = [...grades.aspects].sort((a, b) => b.score - a.score)[0];
  return top && top.score >= min ? top : null;
}

/** Aspect → the noun used on a badge ("Elite Finisher"). */
export const ASPECT_NOUN: Record<Aspect, string> = {
  finishing: "Finisher",
  creativity: "Creator",
  progression: "Progressor",
  distribution: "Ball-Player",
  defending: "Defender",
  shot_stopping: "Shot-Stopper",
  command: "Commander",
  sweeping: "Sweeper",
};

/** Top standout aspects (≥ min), strongest first, capped — for badge chips. */
export function badgeAspects(grades: PlayerGrades, min = 80, max = 2): AspectScore[] {
  return [...grades.aspects]
    .sort((a, b) => b.score - a.score)
    .filter((a) => a.score >= min)
    .slice(0, max);
}
