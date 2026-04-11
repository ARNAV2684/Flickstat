/**
 * Weekly rotation for the landing-page stat cards.
 *
 * Why this exists:
 *   Every Monday the scraper lands new data, but we don't want to show the
 *   exact same five players forever. Each variant keeps a pool of its top
 *   qualifying candidates, and the ISO week number + a per-variant offset
 *   deterministically picks one of them. Over a pool_size weeks every player
 *   in every pool gets rotated onto the card.
 *
 * How to tune:
 *   - Bump `DEFAULT_POOL_SIZE` if you want more variety (shows deeper
 *     candidates on average).
 *   - Change `VARIANT_OFFSET` to stagger which cards flip on which weeks.
 *     With the current values, cards rotate on different weeks rather than
 *     all flipping at once.
 *   - Pass `weekSeed` explicitly from a `searchParams` debug query to
 *     preview future rotations without waiting.
 */

export type CardVariantKey =
  | "golden-boot"
  | "creative-king"
  | "dribble-king"
  | "most-complete"
  | "defensive-workhorse";

/** Staggered offsets — each variant cycles on a different weekly phase. */
const VARIANT_OFFSET: Record<CardVariantKey, number> = {
  "golden-boot":         0,
  "creative-king":       1,
  "dribble-king":        2,
  "most-complete":       3,
  "defensive-workhorse": 4,
};

/** Default pool depth — pull from top N candidates for rotation. */
export const DEFAULT_POOL_SIZE = 3;

/** ISO-8601 week number (1-53) for a given date. */
export function getISOWeek(date: Date = new Date()): number {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  // Thursday in current week determines the ISO year
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

export interface SelectOptions {
  /** Override the week number (useful for debugging or SSR snapshots). */
  weekSeed?: number;
  /** Override how many top candidates participate in rotation. */
  poolSize?: number;
  /** Players already used by an earlier card in this render — avoids dupes. */
  exclude?: Set<string>;
}

/**
 * Pick a candidate for a variant using the current ISO week.
 *
 * - `pool` must be ordered best → worst.
 * - If `exclude` contains a candidate's lens_player_id, that candidate is
 *   skipped (used to prevent the same player appearing on two cards).
 * - Falls back to the pool's top unused player if rotation lands on an
 *   already-used one.
 */
export function selectForWeek<
  T extends { lens_player_id: string },
>(
  variant: CardVariantKey,
  pool: T[],
  options: SelectOptions = {},
): T | null {
  const poolSize = Math.min(pool.length, options.poolSize ?? DEFAULT_POOL_SIZE);
  if (poolSize === 0) return null;

  const candidates = pool.slice(0, poolSize);
  const week = options.weekSeed ?? getISOWeek();
  const startIdx = (week + VARIANT_OFFSET[variant]) % poolSize;

  // Try rotation slot first, then walk forward through the pool until we find
  // someone not already claimed by another card.
  for (let i = 0; i < poolSize; i++) {
    const candidate = candidates[(startIdx + i) % poolSize];
    if (!options.exclude || !options.exclude.has(candidate.lens_player_id)) {
      return candidate;
    }
  }

  // If every candidate in the pool is already used, walk the tail of the
  // full list looking for any unused player.
  for (let i = poolSize; i < pool.length; i++) {
    const candidate = pool[i];
    if (!options.exclude || !options.exclude.has(candidate.lens_player_id)) {
      return candidate;
    }
  }

  return candidates[startIdx] ?? null;
}
