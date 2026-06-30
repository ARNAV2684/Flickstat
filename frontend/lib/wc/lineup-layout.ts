/**
 * World Cup 2026 — shared lineup placement.
 * ------------------------------------------
 * BSD only gives a COARSE line per player (G/D/M/F) — no LB/CB/RB slot and no
 * grid coordinates. So we place by the FORMATION shape: split the outfield
 * (in `lineup_index` order, as `get_wc_predict_lineup` returns it) into lines of
 * the formation's sizes, GK behind. This makes the pitch match the real
 * formation (4-2-3-1 → 4,2,3,1) instead of collapsing every midfielder onto one
 * flat row — which is what made players look out of position. Within a line the
 * order is the provider's `lineup_index` (the only intra-line signal BSD gives;
 * exact left↔right can't be derived from coarse data).
 *
 * Pure + framework-free so the predict pitch and the pre-match display share one
 * placement and stay visually identical.
 */

/** "4-2-3-1" → [4,2,3,1]; null if not a usable outfield formation. */
export function parseFormation(formation: string | null | undefined): number[] | null {
  if (!formation) return null;
  const parts = formation.split(/[^0-9]+/).filter(Boolean).map(Number);
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n) || n < 1)) return null;
  return parts;
}

/**
 * Group an XI into pitch lines, back (GK) → front: `[[GK], [def…], …, [fwd…]]`.
 * `players` must be in `lineup_index` order. Uses the formation when it accounts
 * for all 10 outfielders; otherwise falls back to coarse D → M → F bands.
 */
export function lineupLines<T extends { pos?: string | null }>(
  players: T[],
  formation?: string | null,
): T[][] {
  if (players.length === 0) return [];
  const isGk = (p: T) => (p.pos ?? "").toUpperCase().startsWith("G");
  const gkIdx = players.findIndex(isGk);
  const gk = gkIdx >= 0 ? players[gkIdx] : players[0];
  const outfield = players.filter((p) => p !== gk);

  const sizes = parseFormation(formation);
  if (sizes && sizes.reduce((a, b) => a + b, 0) === outfield.length) {
    const lines: T[][] = [[gk]];
    let i = 0;
    for (const s of sizes) {
      lines.push(outfield.slice(i, i + s));
      i += s;
    }
    return lines;
  }

  // Fallback (no usable formation): coarse bands D → M → F, GK behind.
  const bandOf = (p: T) => {
    const c = (p.pos ?? "M").toUpperCase();
    return c.startsWith("D") ? 0 : c.startsWith("F") ? 2 : 1;
  };
  const bands: T[][] = [[], [], []];
  for (const p of outfield) bands[bandOf(p)].push(p);
  return [[gk], ...bands.filter((b) => b.length > 0)];
}

export interface Placed<T> {
  player: T;
  /** 0 = left, 1 = right. */
  x: number;
  /** 0 = GK end (own goal), 1 = attacking end. */
  y: number;
}

/** Flatten an XI to normalised pitch positions (x,y in 0..1). */
export function placeLineup<T extends { pos?: string | null }>(
  players: T[],
  formation?: string | null,
): Placed<T>[] {
  const lines = lineupLines(players, formation);
  const n = lines.length;
  const out: Placed<T>[] = [];
  lines.forEach((row, li) => {
    const y = n <= 1 ? 0 : li / (n - 1);
    row.forEach((player, i) => {
      // BSD lists each line in the reverse of screen left→right (its lineup_index
      // runs the opposite way), which mirrored every XI — a left winger showed on
      // the right. Flip the within-line axis so left-sided players sit on the left.
      out.push({ player, x: 1 - (i + 0.5) / row.length, y });
    });
  });
  return out;
}
