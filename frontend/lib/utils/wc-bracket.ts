import type { WcBracketNode } from "@/types/wc";

/**
 * Bracket tree ordering.
 *
 * Knockout match_no is NOT bracket order (R16 match 89 is fed by R32 74 & 77,
 * not 73 & 74). The true tree is encoded in the slot labels: a parent's
 * home/away labels say "Winner Match N", naming its two children top→bottom.
 * Walking that from the Final gives each round's correct top-to-bottom order
 * so the connected tree's lines flow without crossing.
 */

/** "Winner Match 74" / "Loser Match 101" -> 74 / 101; group labels -> null. */
export function parseMatchRef(label: string | null): number | null {
  if (!label) return null;
  const m = label.match(/Match\s+(\d+)/i);
  return m ? Number(m[1]) : null;
}

export interface BracketRound {
  stage: string;
  matches: WcBracketNode[];
}

export interface BracketLayout {
  /** Left-to-right: Round of 32 → … → Final. Each round top-to-bottom ordered. */
  rounds: BracketRound[];
  /** The third-place play-off (its own section, not part of the tree). */
  thirdPlace: WcBracketNode | null;
}

export function buildBracketLayout(nodes: WcBracketNode[]): BracketLayout {
  const byNo = new Map(nodes.map((n) => [n.match_no, n]));
  const final = nodes.find((n) => n.stage === "Final") ?? null;
  const thirdPlace = nodes.find((n) => n.stage === "Third place") ?? null;
  if (!final) return { rounds: [], thirdPlace };

  // DFS from the Final, home-subtree before away-subtree, recording each node
  // at its depth. Pre-order within a depth = correct top-to-bottom order.
  const byDepth = new Map<number, WcBracketNode[]>();
  const visited = new Set<number>();
  const dfs = (no: number, depth: number) => {
    const node = byNo.get(no);
    if (!node || visited.has(no)) return;
    visited.add(no);
    const arr = byDepth.get(depth) ?? [];
    arr.push(node);
    byDepth.set(depth, arr);
    const h = parseMatchRef(node.home_slot_label);
    const a = parseMatchRef(node.away_slot_label);
    if (h) dfs(h, depth + 1);
    if (a) dfs(a, depth + 1);
  };
  dfs(final.match_no, 0);

  const maxDepth = Math.max(...byDepth.keys());
  const rounds: BracketRound[] = [];
  for (let d = maxDepth; d >= 0; d--) {
    const matches = byDepth.get(d);
    if (matches && matches.length) {
      rounds.push({ stage: matches[0].stage, matches });
    }
  }
  return { rounds, thirdPlace };
}

export interface TwoSidedBracket {
  /** Feeder rounds for the left half, outer→inner: [R32, R16, QF, SF]. */
  left: BracketRound[];
  /** Feeder rounds for the right half, same outer→inner order (rendered mirrored). */
  right: BracketRound[];
  final: WcBracketNode | null;
  thirdPlace: WcBracketNode | null;
}

/**
 * Split the bracket into the two halves that meet at the Final. The DFS in
 * buildBracketLayout visits SF-101's whole subtree before SF-102's, so the
 * FIRST half of every round's ordered array is the left side and the SECOND
 * half is the right — each already top-to-bottom ordered.
 */
export function buildTwoSidedBracket(nodes: WcBracketNode[]): TwoSidedBracket {
  const { rounds, thirdPlace } = buildBracketLayout(nodes);
  const final = rounds.find((r) => r.stage === "Final")?.matches[0] ?? null;
  const feeders = rounds.filter((r) => r.stage !== "Final");

  const left: BracketRound[] = [];
  const right: BracketRound[] = [];
  for (const r of feeders) {
    const mid = Math.ceil(r.matches.length / 2);
    left.push({ stage: r.stage, matches: r.matches.slice(0, mid) });
    right.push({ stage: r.stage, matches: r.matches.slice(mid) });
  }
  return { left, right, final, thirdPlace };
}
