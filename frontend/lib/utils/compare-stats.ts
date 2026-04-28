import type {
  PlayerProfile,
  PlayerEventStats,
  PlayerLongBallStats,
  GoalkeeperMatchStats,
  PositionCategory,
} from "@/types/player";

/**
 * Compare-table content + computation.
 *
 * Defines the curated stat groups per position bucket (Forward,
 * Midfielder, Defender, Goalkeeper) and exposes `buildCompareTable`,
 * which takes two players' raw data and produces an ordered list of
 * categories, each with rows containing both players' formatted
 * values + the dominant side.
 *
 * Design rules:
 *
 *   - Each position bucket leads with its most relevant category
 *     (forwards lead with Attacking, midfielders with Distribution,
 *     defenders with Defending, goalkeepers with Shot-stopping).
 *     Cross-category stats (a forward's defensive output) still
 *     appear, just lower in the order.
 *
 *   - Each stat declares whether it has a meaningful per-90 form.
 *     Counting stats (Goals, Tackles) do; rates and totals (Pass %,
 *     Conversion Rate, Minutes, Yellow Cards) don't. The Overall /
 *     Per-90 view toggle on the page applies to per-90-eligible
 *     stats only — others render the same value in both modes.
 *
 *   - Discipline stats (Yellow / Red Cards, Fouls Committed) are
 *     marked `invertWinner: true` because lower is better. The
 *     dominant-value highlight respects this.
 *
 * Data availability notes:
 *
 *   - "Big Chances Created" — not in the dataset; covered by Key
 *     Passes + xA which capture the same intent.
 *   - "Long Ball Accuracy" — derivable from pass events but would
 *     require an extra query per player. Substituted with general
 *     Pass % for v1.
 *   - GK shots-against / Save % / clean sheets — not in our schema;
 *     GK comparison shows raw counter stats only.
 */

export type StatViewMode = "overall" | "per90";

export interface PlayerCompareInput {
  profile: PlayerProfile;
  events: PlayerEventStats | null;
  /** Long-ball aggregates for MID / DEF / GK rows. Null on RPC failure. */
  longBalls: PlayerLongBallStats | null;
  /**
   * Match-level GK aggregates. Only set when the player is a goalkeeper —
   * meaningless for outfielders, so the page should pass null for them
   * to keep the row data clean.
   */
  gkStats: GoalkeeperMatchStats | null;
}

export interface CompareStatRow {
  label: string;
  /** Raw computed value for player A (overall, not per-90). null if N/A. */
  aRaw: number | null;
  /** Raw computed value for player B (overall, not per-90). null if N/A. */
  bRaw: number | null;
  /** Display-formatted value for player A in the active mode. */
  aDisplay: string;
  /** Display-formatted value for player B in the active mode. */
  bDisplay: string;
  /**
   * Which player wins this row in the active mode, or null if both N/A.
   * "tie" when values are equal. Respects `invertWinner` on the
   * underlying stat definition (lower wins for cards / fouls).
   */
  winner: "A" | "B" | "tie" | null;
}

export interface CompareCategory {
  label: string;
  rows: CompareStatRow[];
}

/* ──────────────────────────────────────────────────────────────────
   Internal stat definitions
   ────────────────────────────────────────────────────────────────── */

type StatAccessor = (input: PlayerCompareInput) => number | null;

interface StatDefinition {
  label: string;
  /** Pull the OVERALL (not per-90) value from the player's data. */
  overall: StatAccessor;
  /** Format the overall value for display. */
  format: (v: number | null) => string;
  /**
   * Whether this stat has a meaningful per-90 form. Rates (Pass %,
   * Conversion Rate, Aerial Win %) and totals (Minutes, Yellow
   * Cards) don't — they keep their same value in per-90 mode.
   */
  per90: boolean;
  /**
   * Lower is better? (Yellow / Red Cards, Fouls Committed, Goals
   * Conceded.) The winner-resolver flips its comparison when set.
   */
  invertWinner?: boolean;
  /**
   * Stat is informational, not a measure of performance — neither
   * higher nor lower is "better" (e.g. Penalties Faced depends on
   * the team's defending, not the GK's quality). When true, the row
   * renders both values without any dominant-side highlight, and
   * doesn't contribute to the tally footer.
   */
  neutral?: boolean;
}

const fmtInt = (v: number | null): string =>
  v == null ? "—" : String(Math.round(v));
const fmtDecimal2 = (v: number | null): string =>
  v == null ? "—" : v.toFixed(2);
const fmtPercent1 = (v: number | null): string =>
  v == null ? "—" : `${v.toFixed(1)}%`;

/** Per-90 formatting always uses 2 decimals (Goals/90 = 0.78, Tackles/90 = 2.31). */
const fmtPer90 = (v: number | null): string =>
  v == null ? "—" : v.toFixed(2);

function per90Value(value: number | null, minutes: number | null): number | null {
  if (value == null || minutes == null || minutes <= 0) return null;
  return (value / minutes) * 90;
}

/** Safe percentage: numerator / denominator * 100, or null on bad input. */
function pct(
  numerator: number | null | undefined,
  denominator: number | null | undefined,
): number | null {
  if (numerator == null || denominator == null || denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

/**
 * Save % approximation. The strictest definition is saves divided by
 * shots-on-target-faced, but our schema doesn't carry shots-on-target
 * against the GK directly. As a close proxy we use:
 *
 *   savePct = saves / (saves + goals_conceded) * 100
 *
 * This treats every goal conceded as having been a shot-on-target the
 * GK couldn't save. The only category this misses is shots that hit the
 * woodwork (not saved, not goal) — those slightly understate the
 * denominator and inflate Save %. Real PL save percentages tend to land
 * 60–80%, and this approximation lands in the same band.
 */
function savePct(
  saves: number | null | undefined,
  goalsConceded: number | null | undefined,
): number | null {
  if (saves == null || goalsConceded == null) return null;
  const denom = saves + goalsConceded;
  if (denom <= 0) return null;
  return (saves / denom) * 100;
}

/** Long-ball completion %. */
function longBallPct(longBalls: PlayerLongBallStats | null | undefined): number | null {
  if (!longBalls) return null;
  return pct(longBalls.successful_long_balls, longBalls.total_long_balls);
}

/* ──────────────────────────────────────────────────────────────────
   Stat groups per position bucket
   Order matters. First category = most relevant for that position.
   ────────────────────────────────────────────────────────────────── */

interface StatGroupConfig {
  label: string;
  stats: StatDefinition[];
}

const FORWARD: StatGroupConfig[] = [
  {
    label: "Attacking",
    stats: [
      { label: "Goals", overall: (i) => i.profile.goals_us, format: fmtInt, per90: true },
      { label: "Non-Penalty Goals", overall: (i) => i.profile.npg_us, format: fmtInt, per90: true },
      { label: "Non-Penalty xG", overall: (i) => i.profile.npxg_us, format: fmtDecimal2, per90: true },
      { label: "Shots", overall: (i) => i.events?.total_shots_event ?? null, format: fmtInt, per90: true },
      { label: "Conversion Rate", overall: (i) => pct(i.profile.npg_us, i.events?.total_shots_event), format: fmtPercent1, per90: false },
    ],
  },
  {
    label: "Creation",
    stats: [
      { label: "Assists", overall: (i) => i.profile.assists_us, format: fmtInt, per90: true },
      { label: "Expected Assists", overall: (i) => i.profile.xa_us, format: fmtDecimal2, per90: true },
      { label: "Key Passes", overall: (i) => i.profile.key_passes_us, format: fmtInt, per90: true },
    ],
  },
  {
    label: "On-ball",
    stats: [
      { label: "Successful Take-ons", overall: (i) => i.events?.successful_take_ons ?? null, format: fmtInt, per90: true },
      { label: "Take-on Success", overall: (i) => pct(i.events?.successful_take_ons, i.events?.total_take_ons), format: fmtPercent1, per90: false },
      { label: "Progressive Passes", overall: (i) => i.events?.progressive_passes ?? null, format: fmtInt, per90: true },
    ],
  },
  {
    label: "Aerial",
    stats: [
      { label: "Aerial Duels Won", overall: (i) => i.events?.successful_aerials ?? null, format: fmtInt, per90: true },
      { label: "Aerial Win", overall: (i) => pct(i.events?.successful_aerials, i.events?.total_aerials), format: fmtPercent1, per90: false },
    ],
  },
  {
    label: "Defensive",
    stats: [
      { label: "Tackles", overall: (i) => i.events?.successful_tackles ?? null, format: fmtInt, per90: true },
      { label: "Interceptions", overall: (i) => i.events?.interceptions ?? null, format: fmtInt, per90: true },
      { label: "Recoveries", overall: (i) => i.events?.ball_recoveries ?? null, format: fmtInt, per90: true },
    ],
  },
  {
    label: "Volume / Discipline",
    stats: [
      { label: "Minutes", overall: (i) => i.profile.minutes_us, format: fmtInt, per90: false },
      { label: "Yellow Cards", overall: (i) => i.profile.yellow_cards_us, format: fmtInt, per90: false, invertWinner: true },
      { label: "Red Cards", overall: (i) => i.profile.red_cards_us, format: fmtInt, per90: false, invertWinner: true },
    ],
  },
];

const MIDFIELDER: StatGroupConfig[] = [
  {
    label: "Distribution",
    stats: [
      { label: "Passes", overall: (i) => i.events?.total_passes ?? null, format: fmtInt, per90: true },
      { label: "Pass Accuracy", overall: (i) => pct(i.events?.successful_passes, i.events?.total_passes), format: fmtPercent1, per90: false },
      { label: "Progressive Passes", overall: (i) => i.events?.progressive_passes ?? null, format: fmtInt, per90: true },
      { label: "Long Ball Accuracy", overall: (i) => longBallPct(i.longBalls), format: fmtPercent1, per90: false },
    ],
  },
  {
    label: "Creation",
    stats: [
      { label: "Key Passes", overall: (i) => i.profile.key_passes_us, format: fmtInt, per90: true },
      { label: "Expected Assists", overall: (i) => i.profile.xa_us, format: fmtDecimal2, per90: true },
      { label: "Assists", overall: (i) => i.profile.assists_us, format: fmtInt, per90: true },
    ],
  },
  {
    label: "Attacking",
    stats: [
      { label: "Goals", overall: (i) => i.profile.goals_us, format: fmtInt, per90: true },
      { label: "Non-Penalty xG", overall: (i) => i.profile.npxg_us, format: fmtDecimal2, per90: true },
      { label: "Shots", overall: (i) => i.events?.total_shots_event ?? null, format: fmtInt, per90: true },
    ],
  },
  {
    label: "On-ball",
    stats: [
      { label: "Successful Take-ons", overall: (i) => i.events?.successful_take_ons ?? null, format: fmtInt, per90: true },
      { label: "Take-on Success", overall: (i) => pct(i.events?.successful_take_ons, i.events?.total_take_ons), format: fmtPercent1, per90: false },
    ],
  },
  {
    label: "Defensive",
    stats: [
      { label: "Tackles", overall: (i) => i.events?.successful_tackles ?? null, format: fmtInt, per90: true },
      { label: "Interceptions", overall: (i) => i.events?.interceptions ?? null, format: fmtInt, per90: true },
      { label: "Recoveries", overall: (i) => i.events?.ball_recoveries ?? null, format: fmtInt, per90: true },
    ],
  },
  {
    label: "Aerial",
    stats: [
      { label: "Aerial Duels Won", overall: (i) => i.events?.successful_aerials ?? null, format: fmtInt, per90: true },
      { label: "Aerial Win", overall: (i) => pct(i.events?.successful_aerials, i.events?.total_aerials), format: fmtPercent1, per90: false },
    ],
  },
  {
    label: "Volume / Discipline",
    stats: [
      { label: "Minutes", overall: (i) => i.profile.minutes_us, format: fmtInt, per90: false },
      { label: "Yellow Cards", overall: (i) => i.profile.yellow_cards_us, format: fmtInt, per90: false, invertWinner: true },
      { label: "Red Cards", overall: (i) => i.profile.red_cards_us, format: fmtInt, per90: false, invertWinner: true },
    ],
  },
];

const DEFENDER: StatGroupConfig[] = [
  {
    label: "Defending",
    stats: [
      { label: "Tackles", overall: (i) => i.events?.successful_tackles ?? null, format: fmtInt, per90: true },
      { label: "Tackle Success", overall: (i) => pct(i.events?.successful_tackles, i.events?.total_tackles), format: fmtPercent1, per90: false },
      { label: "Interceptions", overall: (i) => i.events?.interceptions ?? null, format: fmtInt, per90: true },
      { label: "Clearances", overall: (i) => i.events?.clearances ?? null, format: fmtInt, per90: true },
      { label: "Recoveries", overall: (i) => i.events?.ball_recoveries ?? null, format: fmtInt, per90: true },
    ],
  },
  {
    label: "Aerial",
    stats: [
      { label: "Aerial Duels Won", overall: (i) => i.events?.successful_aerials ?? null, format: fmtInt, per90: true },
      { label: "Aerial Win", overall: (i) => pct(i.events?.successful_aerials, i.events?.total_aerials), format: fmtPercent1, per90: false },
    ],
  },
  {
    label: "Distribution",
    stats: [
      { label: "Passes", overall: (i) => i.events?.total_passes ?? null, format: fmtInt, per90: true },
      { label: "Pass Accuracy", overall: (i) => pct(i.events?.successful_passes, i.events?.total_passes), format: fmtPercent1, per90: false },
      { label: "Progressive Passes", overall: (i) => i.events?.progressive_passes ?? null, format: fmtInt, per90: true },
      { label: "Long Ball Accuracy", overall: (i) => longBallPct(i.longBalls), format: fmtPercent1, per90: false },
    ],
  },
  {
    label: "Attacking Contribution",
    stats: [
      { label: "Goals", overall: (i) => i.profile.goals_us, format: fmtInt, per90: true },
      { label: "Assists", overall: (i) => i.profile.assists_us, format: fmtInt, per90: true },
      { label: "Expected Assists", overall: (i) => i.profile.xa_us, format: fmtDecimal2, per90: true },
    ],
  },
  {
    label: "Volume / Discipline",
    stats: [
      { label: "Minutes", overall: (i) => i.profile.minutes_us, format: fmtInt, per90: false },
      { label: "Yellow Cards", overall: (i) => i.profile.yellow_cards_us, format: fmtInt, per90: false, invertWinner: true },
      { label: "Red Cards", overall: (i) => i.profile.red_cards_us, format: fmtInt, per90: false, invertWinner: true },
    ],
  },
];

const GOALKEEPER: StatGroupConfig[] = [
  {
    label: "Shot-stopping",
    stats: [
      { label: "Saves", overall: (i) => i.events?.saves ?? null, format: fmtInt, per90: true },
      { label: "Save %", overall: (i) => savePct(i.events?.saves, i.gkStats?.goals_conceded), format: fmtPercent1, per90: false },
      { label: "Goals Conceded", overall: (i) => i.gkStats?.goals_conceded ?? null, format: fmtInt, per90: true, invertWinner: true },
      { label: "Clean Sheets", overall: (i) => i.gkStats?.clean_sheets ?? null, format: fmtInt, per90: false },
    ],
  },
  {
    label: "Penalties",
    stats: [
      { label: "Penalties Faced", overall: (i) => i.gkStats?.penalties_faced ?? null, format: fmtInt, per90: false, neutral: true },
      { label: "Penalties Saved", overall: (i) => i.gkStats?.penalties_saved ?? null, format: fmtInt, per90: false },
    ],
  },
  {
    label: "Sweeping & Claims",
    stats: [
      { label: "Sweeper Actions", overall: (i) => i.events?.keeper_sweeper ?? null, format: fmtInt, per90: true },
      { label: "Claims", overall: (i) => i.events?.claims ?? null, format: fmtInt, per90: true },
      { label: "Punches", overall: (i) => i.events?.punches ?? null, format: fmtInt, per90: true },
      { label: "Pickups", overall: (i) => i.events?.keeper_pickups ?? null, format: fmtInt, per90: true },
      { label: "Smothers", overall: (i) => i.events?.smothers ?? null, format: fmtInt, per90: true },
    ],
  },
  {
    label: "Distribution",
    stats: [
      { label: "Passes", overall: (i) => i.events?.total_passes ?? null, format: fmtInt, per90: true },
      { label: "Pass Accuracy", overall: (i) => pct(i.events?.successful_passes, i.events?.total_passes), format: fmtPercent1, per90: false },
      { label: "Long Ball Accuracy", overall: (i) => longBallPct(i.longBalls), format: fmtPercent1, per90: false },
    ],
  },
  {
    label: "Volume",
    stats: [
      { label: "Matches Played", overall: (i) => i.gkStats?.matches_played ?? null, format: fmtInt, per90: false },
      { label: "Minutes", overall: (i) => i.profile.minutes_us, format: fmtInt, per90: false },
    ],
  },
];

const STAT_GROUPS: Record<PositionCategory, StatGroupConfig[]> = {
  Forward: FORWARD,
  Midfielder: MIDFIELDER,
  Defender: DEFENDER,
  Goalkeeper: GOALKEEPER,
};

/* ──────────────────────────────────────────────────────────────────
   Public API
   ────────────────────────────────────────────────────────────────── */

/**
 * Build the full ordered list of compare categories + rows for two
 * players, given their position bucket and the active view mode.
 *
 * The returned structure is purely presentational — every value is
 * pre-formatted for display, and the winner field tells the renderer
 * which side gets the dominant-value highlight.
 */
export function buildCompareTable(
  a: PlayerCompareInput,
  b: PlayerCompareInput,
  positionCat: PositionCategory,
  mode: StatViewMode,
): CompareCategory[] {
  return STAT_GROUPS[positionCat].map((group) => ({
    label: group.label,
    rows: group.stats.map((stat) => buildRow(stat, a, b, mode)),
  }));
}

function buildRow(
  def: StatDefinition,
  a: PlayerCompareInput,
  b: PlayerCompareInput,
  mode: StatViewMode,
): CompareStatRow {
  const aRaw = def.overall(a);
  const bRaw = def.overall(b);

  // Resolve display values + display formatter based on mode.
  let aShow: number | null;
  let bShow: number | null;
  let formatFn: (v: number | null) => string;

  if (mode === "per90" && def.per90) {
    aShow = per90Value(aRaw, a.profile.minutes_us);
    bShow = per90Value(bRaw, b.profile.minutes_us);
    formatFn = fmtPer90;
  } else {
    aShow = aRaw;
    bShow = bRaw;
    formatFn = def.format;
  }

  // Winner uses the active-mode values (per-90 if applicable) so the
  // dominant side is meaningful relative to what's actually on screen.
  // Neutral stats (e.g. Penalties Faced) skip winner resolution
  // entirely — neither side is "better" for these stats and the row
  // renders without a highlight.
  let winner: CompareStatRow["winner"];
  if (def.neutral) {
    winner = null;
  } else if (aShow == null && bShow == null) {
    winner = null;
  } else if (aShow == null) {
    winner = "B";
  } else if (bShow == null) {
    winner = "A";
  } else if (aShow === bShow) {
    winner = "tie";
  } else {
    const aBetter = def.invertWinner ? aShow < bShow : aShow > bShow;
    winner = aBetter ? "A" : "B";
  }

  return {
    label: def.label,
    aRaw,
    bRaw,
    aDisplay: formatFn(aShow),
    bDisplay: formatFn(bShow),
    winner,
  };
}

/**
 * Aggregate the dominant side across every row in a built table.
 * Used by the page footer to show a neutral "X leads in N of M
 * categories" summary — no overall verdict, just a count.
 */
export function tallyWinners(
  categories: CompareCategory[],
): { a: number; b: number; ties: number; total: number } {
  let a = 0;
  let b = 0;
  let ties = 0;
  let total = 0;
  for (const cat of categories) {
    for (const row of cat.rows) {
      if (row.winner === null) continue;
      total++;
      if (row.winner === "A") a++;
      else if (row.winner === "B") b++;
      else ties++;
    }
  }
  return { a, b, ties, total };
}
