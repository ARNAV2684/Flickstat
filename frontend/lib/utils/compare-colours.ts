/**
 * Pick visually distinct colours for the two-player compare flow.
 *
 * Player A always uses their team's primary — the compare page is
 * anchored on Player A (the search modal originates from their page).
 * Player B uses their primary IF it's visually distinct enough from
 * A's; otherwise it falls back to their secondary, then to a neutral
 * amber accent.
 *
 * Colour distance is plain Euclidean in RGB space — not perceptually
 * uniform like CIELAB, but good enough to catch the most common
 * collisions: two reds (Man Utd × Forest, Liverpool × Arsenal),
 * two blues (Man City × Chelsea × Spurs second kit), or whatever
 * else the dataset throws at us. The threshold (80) was picked so
 * that "Liverpool red" vs "Forest red" trips it but "Liverpool red"
 * vs "Tottenham navy" doesn't.
 */

const CLASH_THRESHOLD = 80;
const NEUTRAL_FALLBACK = "#f5b945"; // amber — distinct against most team palettes
const PLAYER_A_FALLBACK = "#5cd0e8"; // cyan — only used when Player A has no primary at all

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) {
    // Expand short form (e.g. "#abc" -> "#aabbcc")
    h = h.split("").map((c) => c + c).join("");
  }
  const n = parseInt(h, 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function distance(a: string, b: string): number {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return Number.POSITIVE_INFINITY;
  const dr = ra[0] - rb[0];
  const dg = ra[1] - rb[1];
  const db = ra[2] - rb[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function clashes(a: string, b: string): boolean {
  return distance(a, b) < CLASH_THRESHOLD;
}

export interface ResolvedCompareColours {
  /** Player A's display colour. */
  cA: string;
  /** Player B's display colour — primary, secondary, or neutral fallback. */
  cB: string;
  /**
   * Whether B's primary clashed and we had to fall back. Useful if
   * we ever want to surface a tooltip explaining why B isn't in
   * their team kit colour.
   */
  bFellBack: boolean;
}

export function resolveCompareColours(
  primaryA: string | null,
  primaryB: string | null,
  secondaryB: string | null,
): ResolvedCompareColours {
  const cA = primaryA || PLAYER_A_FALLBACK;
  const candidatePrimary = primaryB || "";

  // 1. Primary B if distinct from A.
  if (candidatePrimary && !clashes(cA, candidatePrimary)) {
    return { cA, cB: candidatePrimary, bFellBack: false };
  }

  // 2. Secondary B if distinct from A.
  if (secondaryB && !clashes(cA, secondaryB)) {
    return { cA, cB: secondaryB, bFellBack: true };
  }

  // 3. Neutral amber.
  return { cA, cB: NEUTRAL_FALLBACK, bFellBack: true };
}
