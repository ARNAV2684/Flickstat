/**
 * "Suggested in" — which replacements the player rail puts forward.
 *
 * ONE NUMBER DECIDES IT. Four signals, each already a 0–1 percentile within
 * the WHOLE position (computed in SQL by `get_fpl_replacement_candidates`,
 * migration 0154), are weighted into a composite. A candidate is suggested
 * only if that composite clears `SUGGEST_THRESHOLD`.
 *
 *   net transfers this GW   what the crowd is doing right now
 *   form                    FPL's own recent-points average
 *   points, last 3 GWs      what he actually returned lately
 *   next 3 GWs' fixtures    how kind the immediate run is
 *
 * THE NUMBER IS NEVER SHOWN. FANTASY_UI_UX.md §10 rules out scores and
 * verdict badges; the rail shows each pick's strongest input as a plain fact
 * instead (`reason`). The weights and the threshold live here, not in SQL, so
 * tuning them is a one-line change with no migration.
 *
 * PURE, AND STRUCTURALLY TYPED, like `fpl-stats.ts`: imported by client
 * components, so it must never pull `lib/queries/*` into a bundle.
 */

import { meanDifficulty } from "./fpl-stats";

/** Must sum to 1. First guesses — tune against a live gameweek. */
export const SUGGEST_WEIGHTS = {
  netTransfers: 0.3,
  form: 0.25,
  pointsLast3: 0.25,
  fixturesNext3: 0.2,
} as const;

/** Composite cut-off, 0–1. At 0.65 a pick is broadly top-third on balance. */
export const SUGGEST_THRESHOLD = 0.65;

/** How many the rail shows at most. */
export const SUGGEST_MAX = 5;

/** How many "closest options" to show when nobody clears the bar. */
export const SUGGEST_FALLBACK = 3;

type Pct = number | string | null | undefined;

/** The fields this module reads. Structural on purpose — see the header. */
export interface SuggestRow {
  fpl_element_id: number;
  web_name: string;
  form: number | string | null;
  transfers_in_event: number | null;
  transfers_out_event: number | null;
  status: string;
  chance_next: number | null;
  news: string | null;
  isClubBlocked: boolean;
  fixtures: readonly { eventId: number; difficulty: number | null }[];
  points_last3?: number | null;
  pct_net_transfers?: Pct;
  pct_form?: Pct;
  pct_points_last3?: Pct;
  pct_fixtures_next3?: Pct;
  price: number;
}

type SignalKey = keyof typeof SUGGEST_WEIGHTS;

/** PostgREST hands `numeric` over as a string often enough to guard here. */
function pct(value: Pct): number | null {
  if (value == null) return null;
  const n = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null;
}

function signals(row: SuggestRow): Record<SignalKey, number | null> {
  return {
    netTransfers: pct(row.pct_net_transfers),
    form: pct(row.pct_form),
    pointsLast3: pct(row.pct_points_last3),
    fixturesNext3: pct(row.pct_fixtures_next3),
  };
}

/**
 * The composite, 0–1, or null when he cannot be scored.
 *
 * Null when any of the three PLAYER signals is missing — that means under 90
 * minutes this season (unranked by design) or the migration is not applied.
 * The FIXTURE signal alone may be missing (no gameweeks left this season);
 * then its weight is shared out over the other three rather than the whole
 * position silently scoring lower in May.
 */
export function suggestScore(row: SuggestRow): number | null {
  const s = signals(row);
  if (s.netTransfers == null || s.form == null || s.pointsLast3 == null) {
    return null;
  }
  let total = 0;
  let weight = 0;
  for (const key of Object.keys(SUGGEST_WEIGHTS) as SignalKey[]) {
    const value = s[key];
    if (value == null) continue;
    total += value * SUGGEST_WEIGHTS[key];
    weight += SUGGEST_WEIGHTS[key];
  }
  return weight > 0 ? total / weight : null;
}

/** Out of the next round — the same rule as `fplFlag`'s "out". */
export function isRuledOut(
  row: Pick<SuggestRow, "status" | "chance_next">,
): boolean {
  const { status, chance_next: chance } = row;
  if (chance === 0) return true;
  return chance === null && status !== "a" && status !== "d";
}

/** "+142k", "−8k", "+940". Signed with a real minus, like the rest of FPL UI. */
export function formatNetTransfers(net: number): string {
  const sign = net > 0 ? "+" : net < 0 ? "−" : "";
  const abs = Math.abs(net);
  const body =
    abs >= 1_000_000
      ? `${(abs / 1_000_000).toFixed(1)}m`
      : abs >= 1_000
        ? `${Math.round(abs / 1_000)}k`
        : String(abs);
  return `${sign}${body}`;
}

export function netTransfers(
  row: Pick<SuggestRow, "transfers_in_event" | "transfers_out_event">,
): number {
  return (row.transfers_in_event ?? 0) - (row.transfers_out_event ?? 0);
}

/**
 * His strongest input, phrased as a fact — the line under his avatar.
 *
 * The fixture reason averages the first three GAMEWEEKS of his run (a double
 * contributes both fixtures), which is the window the percentile ranked.
 */
export function suggestReason(row: SuggestRow): string {
  const s = signals(row);
  // Strongest first, skipping any whose fact would not read as a reason —
  // "+0 in this GW" or "0 pts last 3" can top a percentile in a quiet week.
  const usable = (key: SignalKey): boolean => {
    if (s[key] == null) return false;
    if (key === "netTransfers") return netTransfers(row) > 0;
    if (key === "pointsLast3") return (row.points_last3 ?? 0) > 0;
    return true;
  };
  const best =
    (Object.keys(SUGGEST_WEIGHTS) as SignalKey[])
      .filter(usable)
      .sort((a, b) => (s[b] ?? 0) - (s[a] ?? 0))[0] ?? null;
  switch (best) {
    case "netTransfers":
      return `${formatNetTransfers(netTransfers(row))} in this GW`;
    case "form":
      return `Form ${Number(row.form ?? 0).toFixed(1)}`;
    case "pointsLast3":
      return `${row.points_last3 ?? 0} pts last 3`;
    case "fixturesNext3": {
      const events = [...new Set(row.fixtures.map((f) => f.eventId))].slice(0, 3);
      const avg = meanDifficulty(
        row.fixtures.filter((f) => events.includes(f.eventId)),
      );
      return avg == null ? "Kind next 3" : `Kind next 3 (avg ${avg.toFixed(1)})`;
    }
    default:
      return "";
  }
}

export interface SuggestPick<R extends SuggestRow> {
  row: R;
  score: number;
  reason: string;
}

export interface SuggestResult<R extends SuggestRow> {
  /** Cleared the bar, best first, at most `SUGGEST_MAX`. */
  picks: SuggestPick<R>[];
  /**
   * True when nobody cleared the bar and `picks` holds the closest
   * `SUGGEST_FALLBACK` instead — the rail must say so rather than present
   * them as suggestions.
   */
  belowBar: boolean;
  /**
   * Ruled-out players who WOULD have made the list on score. Named, not
   * hidden, so a manager wondering where the obvious pick went is told.
   */
  leftOut: R[];
}

/**
 * Pick the "Suggested in" list from one band (normally the affordable band).
 *
 * Eligible: not the outgoing player, not club-blocked, not ruled out, and
 * scorable. Doubtful players stay eligible — their flag is shown beside them.
 */
export function pickSuggestedIn<R extends SuggestRow>(
  rows: readonly R[],
  outgoingElementId: number,
): SuggestResult<R> {
  const scored = rows
    .filter((r) => r.fpl_element_id !== outgoingElementId && !r.isClubBlocked)
    .map((row) => ({ row, score: suggestScore(row) }))
    .filter((x): x is { row: R; score: number } => x.score != null)
    .sort((a, b) => b.score - a.score);

  const available = scored.filter((x) => !isRuledOut(x.row));
  const clearing = available.filter((x) => x.score >= SUGGEST_THRESHOLD);
  const belowBar = clearing.length === 0;
  const chosen = (belowBar ? available.slice(0, SUGGEST_FALLBACK) : clearing)
    .slice(0, SUGGEST_MAX)
    .map((x) => ({ ...x, reason: suggestReason(x.row) }));

  // Left out: ruled-out players scoring at least as well as the last pick
  // shown (or clearing the bar, when the list is full of above-bar picks).
  const floor = chosen.length
    ? chosen[chosen.length - 1].score
    : SUGGEST_THRESHOLD;
  const leftOut = scored
    .filter((x) => isRuledOut(x.row) && x.score >= floor)
    .map((x) => x.row);

  return { picks: chosen, belowBar, leftOut };
}

/**
 * Which block of the full replacement list a candidate belongs in, under the
 * default "Suggested" order:
 *
 *   0  suggested in — clears the bar, buyable, not ruled out
 *   1  everyone else who can be bought (doubtful players included)
 *   2  ruled out, or over the three-per-club limit — shown, never hidden
 *
 * The list shows EVERY player in the position; this only decides the order
 * and where the dividers go.
 */
export type SuggestGroup = 0 | 1 | 2;

/**
 * `budget`, when given, also sends anyone priced above it to group 2 — the
 * workspace lists the stretch band in the same table as the affordable one,
 * and a player you cannot afford is not "one who can be bought". Without it
 * (the rail, the drawer's per-band tables) price plays no part.
 */
export function suggestGroup(row: SuggestRow, budget?: number): SuggestGroup {
  if (whyNotBuyable(row, budget) !== null) return 2;
  const score = suggestScore(row);
  return score != null && score >= SUGGEST_THRESHOLD ? 0 : 1;
}

/**
 * Why he cannot be bought as things stand, or null if he can. Also the order
 * WITHIN group 2: out first (the most likely to be someone the reader came
 * looking for), then over budget, then over the club limit.
 */
export function whyNotBuyable(
  row: SuggestRow,
  budget?: number,
): "out" | "over_budget" | "club_limit" | null {
  if (isRuledOut(row)) return "out";
  if (budget !== undefined && overBudgetBy(row, budget) > 0) return "over_budget";
  if (row.isClubBlocked) return "club_limit";
  return null;
}

const NOT_BUYABLE_RANK = { out: 0, over_budget: 1, club_limit: 2 } as const;

/** £m above `budget`, in tenths so 5.6 + 0.3 is 5.9. Zero or negative = fits. */
export function overBudgetBy(row: { price: number }, budget: number): number {
  return (Math.round(row.price * 10) - Math.round(budget * 10)) / 10;
}

/**
 * The full "Suggested" order: by group, then (in group 2) by why, then by
 * score (unscorable last). Ties fall through to the caller's own tie-break.
 */
export function compareSuggestedOrder(
  a: SuggestRow,
  b: SuggestRow,
  budget?: number,
): number {
  const byGroup = suggestGroup(a, budget) - suggestGroup(b, budget);
  if (byGroup !== 0) return byGroup;
  const wa = whyNotBuyable(a, budget);
  const wb = whyNotBuyable(b, budget);
  if (wa !== null && wb !== null && wa !== wb) {
    return NOT_BUYABLE_RANK[wa] - NOT_BUYABLE_RANK[wb];
  }
  return compareBySuggest(a, b);
}

/**
 * The candidates "Next candidate" walks: everyone in the band who can be
 * bought, in the default "Suggested" order. The rail and the workspace share
 * it, so the two never disagree about who comes next.
 */
export function buyableInSuggestedOrder<R extends SuggestRow>(
  rows: readonly R[],
  outgoingElementId: number,
  budget?: number,
): R[] {
  return rows
    .filter(
      (r) =>
        r.fpl_element_id !== outgoingElementId && suggestGroup(r, budget) !== 2,
    )
    .sort((a, b) => compareSuggestedOrder(a, b, budget));
}

/** For the workspace's "Suggested" sort: higher first, unscorable last. */
export function compareBySuggest(a: SuggestRow, b: SuggestRow): number {
  const sa = suggestScore(a);
  const sb = suggestScore(b);
  if (sa == null && sb == null) return 0;
  if (sa == null) return 1;
  if (sb == null) return -1;
  return sb - sa;
}
