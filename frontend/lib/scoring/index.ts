import type {
  FlanksPayload,
  FormationPayload,
  PassLinksPayload,
  PossessionPayload,
  PredictionDimension,
  ShotDotPrediction,
  ShotMapPayload,
  ShotsOnTargetPayload,
} from "@/types/prediction";

/**
 * Scoring engine — pure functions, one per dimension, each returning a RAW
 * score in [0, 100]. Banker weighting is applied only to the entry total
 * (not to per-item scores), so tactical-accuracy % stays honest. See spec §7.
 */

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

type Channels = { left: number; center: number; right: number };

/** Possession — distance on the home share (away is complementary). */
export function scorePossession(
  pred: PossessionPayload,
  actual: PossessionPayload,
): number {
  return clamp(100 - Math.abs(pred.home - actual.home), 0, 100);
}

/** Shots on target — per-team distance, ~8 off = 0; averaged. */
const SOT_K = 12;
export function scoreShotsOnTarget(
  pred: ShotsOnTargetPayload,
  actual: ShotsOnTargetPayload,
): number {
  const h = Math.max(0, 100 - SOT_K * Math.abs(pred.home - actual.home));
  const a = Math.max(0, 100 - SOT_K * Math.abs(pred.away - actual.away));
  return (h + a) / 2;
}

/** L/C/R distribution similarity (total-variation): 100 = identical, 0 = disjoint. */
function channelSimilarity(p: Channels, a: Channels): number {
  const diff =
    Math.abs(p.left - a.left) +
    Math.abs(p.center - a.center) +
    Math.abs(p.right - a.right);
  return clamp(100 - diff / 2, 0, 100);
}

export function scoreFlanks(pred: FlanksPayload, actual: FlanksPayload): number {
  return (
    (channelSimilarity(pred.home, actual.home) +
      channelSimilarity(pred.away, actual.away)) /
    2
  );
}

/* Shot map — bin the attacking half into a grid, compare zone distributions. */
const ZONE_COLS = 4; // along x (0.5 → 1.0, toward goal)
const ZONE_ROWS = 3; // along y (0 → 1, across the pitch)
const ZONE_N = ZONE_COLS * ZONE_ROWS;

function zoneIndex(d: { x: number; y: number }): number {
  const cx = clamp(Math.floor(((d.x - 0.5) / 0.5) * ZONE_COLS), 0, ZONE_COLS - 1);
  const cy = clamp(Math.floor(d.y * ZONE_ROWS), 0, ZONE_ROWS - 1);
  return cy * ZONE_COLS + cx;
}

function distribution(dots: { x: number; y: number }[]): number[] {
  const counts = new Array(ZONE_N).fill(0) as number[];
  for (const d of dots) counts[zoneIndex(d)]++;
  const total = dots.length || 1;
  return counts.map((c) => (c / total) * 100);
}

/** One side's shot-pattern similarity. null = no info (both empty) → excluded. */
function sideShotSimilarity(
  pred: ShotDotPrediction[],
  actual: ShotDotPrediction[],
): number | null {
  if (pred.length === 0 && actual.length === 0) return null;
  if (pred.length === 0 || actual.length === 0) return 0;
  const p = distribution(pred);
  const a = distribution(actual);
  const diff = p.reduce((s, v, i) => s + Math.abs(v - a[i]), 0); // 0..200
  return clamp(100 - diff / 2, 0, 100);
}

export function scoreShotMap(pred: ShotMapPayload, actual: ShotMapPayload): number {
  const sides = [
    sideShotSimilarity(pred.home, actual.home),
    sideShotSimilarity(pred.away, actual.away),
  ].filter((v): v is number => v !== null);
  if (sides.length === 0) return 0;
  return sides.reduce((s, v) => s + v, 0) / sides.length;
}

/** Formation — exact shape = 100, same defensive line = 50, else 0; averaged. */
function formationOne(p: string, a: string): number {
  if (!p || !a) return 0;
  if (p === a) return 100;
  return p.split("-")[0] === a.split("-")[0] ? 50 : 0;
}

export function scoreFormation(
  pred: FormationPayload,
  actual: FormationPayload,
): number {
  return (formationOne(pred.home, actual.home) + formationOne(pred.away, actual.away)) / 2;
}

/** Pass links — fraction of predicted pairs that appear in the actual top pairs. */
function pairKey(p: [string, string]): string {
  return [p[0], p[1]].map((s) => s.trim().toLowerCase()).sort().join("|");
}

function passLinksOne(
  pred: [string, string][],
  actual: [string, string][],
): number | null {
  if (pred.length === 0) return null; // not predicted for this team
  const actualSet = new Set(actual.map(pairKey));
  const matched = pred.filter((p) => actualSet.has(pairKey(p))).length;
  return (matched / pred.length) * 100;
}

export function scorePassLinks(
  pred: PassLinksPayload,
  actual: PassLinksPayload,
): number {
  const sides = [
    passLinksOne(pred.home, actual.home),
    passLinksOne(pred.away, actual.away),
  ].filter((v): v is number => v !== null);
  if (sides.length === 0) return 0;
  return sides.reduce((s, v) => s + v, 0) / sides.length;
}

/* ── Entry-level scoring ── */

export interface ScoredItem {
  dimension: PredictionDimension;
  score: number; // raw 0..100
  maxScore: number; // 100, or 200 if banker
}

export interface EntryScore {
  items: ScoredItem[];
  total: number; // banker-weighted sum
}

type ActualsByDimension = Partial<Record<PredictionDimension, unknown>>;

function scoreOne(
  dimension: PredictionDimension,
  payload: unknown,
  actual: unknown,
): number | null {
  switch (dimension) {
    case "possession":
      return scorePossession(payload as PossessionPayload, actual as PossessionPayload);
    case "shots_on_target":
      return scoreShotsOnTarget(
        payload as ShotsOnTargetPayload,
        actual as ShotsOnTargetPayload,
      );
    case "flanks":
      return scoreFlanks(payload as FlanksPayload, actual as FlanksPayload);
    case "shot_map":
      return scoreShotMap(payload as ShotMapPayload, actual as ShotMapPayload);
    case "formation":
      return scoreFormation(payload as FormationPayload, actual as FormationPayload);
    case "pass_links":
      return scorePassLinks(payload as PassLinksPayload, actual as PassLinksPayload);
    default:
      return null;
  }
}

/**
 * Score a full entry. Items without a matching actual are skipped (e.g. a
 * dimension not yet released). Banker doubles its item's contribution to the
 * total only; the per-item raw score is preserved for accuracy stats.
 */
export function scoreEntry(
  items: { dimension: PredictionDimension; payload: unknown }[],
  actuals: ActualsByDimension,
  banker: PredictionDimension | null,
): EntryScore {
  const scored: ScoredItem[] = [];
  for (const it of items) {
    const actual = actuals[it.dimension];
    if (actual == null) continue;
    const raw = scoreOne(it.dimension, it.payload, actual);
    if (raw == null) continue;
    const isBanker = banker === it.dimension;
    scored.push({
      dimension: it.dimension,
      score: Math.round(raw * 10) / 10,
      maxScore: isBanker ? 200 : 100,
    });
  }
  const total = scored.reduce((s, i) => s + i.score * (i.maxScore / 100), 0);
  return { items: scored, total: Math.round(total * 10) / 10 };
}
