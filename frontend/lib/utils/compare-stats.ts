import type {
  PlayerProfile,
  PlayerEventStats,
  PlayerLongBallStats,
  GoalkeeperMatchStats,
  PlayerAppearanceStats,
  DerivedPlayerStats,
  PositionCategory,
} from "@/types/player";

/**
 * Compare-table content + computation.
 *
 * Themed structure (May 2026): stats are grouped by playstyle theme
 * rather than position-specific buckets, so the layout stays consistent
 * regardless of who you're comparing. Outfield positions render five
 * sections in a fixed order (Attacking → Playmaking → Defensive →
 * Physical → Discipline). Goalkeepers render Goalkeeping → Playmaking
 * → Discipline. Sections that don't apply to a position are omitted
 * entirely so the page never wastes vertical space on irrelevant rows.
 *
 * Within a section, rows that don't apply to a position render "—" on
 * both sides (e.g. Goals Conceded / Clean Sheets for a forward) — kept
 * for layout consistency, never silently dropped.
 *
 * Design rules:
 *
 *   - Each stat declares whether it has a meaningful per-90 form.
 *     Counting stats (Goals, Tackles) do; rates and totals (Pass %,
 *     Conversion Rate, Minutes, Yellow Cards) don't. The Overall /
 *     Per-90 view toggle on the page applies to per-90-eligible
 *     stats only — others render the same value in both modes.
 *
 *   - Discipline stats (Yellow / Red Cards, Fouls Committed, Goals
 *     Conceded, Dispossessions) carry `invertWinner: true` because
 *     lower is better. Winner resolution flips accordingly.
 *
 *   - Goals Conceded / Clean Sheets in the Defensive section gate on
 *     position === Defender. For F/M players the accessor returns
 *     null so the row renders "—" without claiming team-defensive
 *     output as personal performance.
 *
 *   - GK clean-sheet data still uses `gkStats` (the existing
 *     get_goalkeeper_match_stats RPC). Outfield defenders use the
 *     newer `appearanceStats` which uses on-pitch minute thresholds.
 *     Two functions, intentionally not consolidated — see PR #38.
 *
 * Data availability notes:
 *
 *   - "Big Chances Created" — not in the dataset; covered by Key
 *     Passes + xA which capture the same intent.
 *   - "Through balls" / "Pressures" — no qualifier flag in our scrape.
 *   - Cross detection is geometric (origin in wide channel, destination
 *     in box) — no qualifier-flagged crosses in the events table.
 */

export type StatViewMode = "overall" | "per90";

export interface PlayerCompareInput {
  profile: PlayerProfile;
  events: PlayerEventStats | null;
  /** Long-ball aggregates for distribution rows. Null on RPC failure. */
  longBalls: PlayerLongBallStats | null;
  /**
   * Match-level GK aggregates. Only set when the player is a goalkeeper —
   * the existing get_goalkeeper_match_stats function powers the GK
   * Goalkeeping section's Save %, GA, CS, penalty rows. Pass null for
   * outfielders.
   */
  gkStats: GoalkeeperMatchStats | null;
  /**
   * Outfield appearance + clean-sheet aggregates. Used by the Defensive
   * section's Goals Conceded / Clean Sheets rows for defenders, and by
   * Discipline's Matches Played for outfield players.
   */
  appearanceStats: PlayerAppearanceStats | null;
  /**
   * Pre-computed derived stats from calculateDerivedStats(). Source of
   * Headed Shots count, Penalties Scored/Taken, Free-Kick Goals, xG per
   * Shot, Conversion Rate — all of which need the shots array to compute.
   */
  derived: DerivedPlayerStats;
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

type StatAccessor = (
  input: PlayerCompareInput,
  positionCat: PositionCategory,
) => number | null;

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
   * Conceded, Dispossessions.) The winner-resolver flips its
   * comparison when set.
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
   Themed section definitions
   ────────────────────────────────────────────────────────────────── */

interface StatGroupConfig {
  label: string;
  stats: StatDefinition[];
}

const ATTACKING: StatGroupConfig = {
  label: "Attacking",
  stats: [
    { label: "Goals", overall: (i) => i.profile.goals_us, format: fmtInt, per90: true },
    { label: "Non-Penalty Goals", overall: (i) => i.profile.npg_us, format: fmtInt, per90: true },
    { label: "Non-Penalty xG", overall: (i) => i.profile.npxg_us, format: fmtDecimal2, per90: true },
    { label: "Shots", overall: (i) => i.events?.total_shots_event ?? null, format: fmtInt, per90: true },
    // Headed shots is a season count from the Understat shots breakdown.
    { label: "Headed Shots", overall: (i) => i.derived.headedShots, format: fmtInt, per90: true },
    { label: "Conversion Rate", overall: (i) => pct(i.profile.npg_us, i.events?.total_shots_event), format: fmtPercent1, per90: false },
    { label: "xG per Shot", overall: (i) => i.derived.xgPerShot, format: fmtDecimal2, per90: false },
    // Take-ons moved here from a former On-ball bucket (Azeem 2026-05-04).
    { label: "Successful Take-ons", overall: (i) => i.events?.successful_take_ons ?? null, format: fmtInt, per90: true },
    { label: "Take-on Success", overall: (i) => pct(i.events?.successful_take_ons, i.events?.total_take_ons), format: fmtPercent1, per90: false },
    { label: "Touches in Opp. Box", overall: (i) => i.events?.poss_in_pen_area ?? null, format: fmtInt, per90: true },
    // Set-piece counts. Season totals — per-90 isn't meaningful for these
    // because the volume is too small to normalise.
    { label: "Penalties Scored", overall: (i) => i.derived.penaltiesScored, format: fmtInt, per90: false },
    { label: "Penalties Taken", overall: (i) => i.derived.penaltiesTaken, format: fmtInt, per90: false },
    { label: "Free-Kick Goals", overall: (i) => i.derived.freeKickGoals, format: fmtInt, per90: false },
  ],
};

const PLAYMAKING: StatGroupConfig = {
  label: "Playmaking",
  stats: [
    { label: "Assists", overall: (i) => i.profile.assists_us, format: fmtInt, per90: true },
    { label: "Expected Assists", overall: (i) => i.profile.xa_us, format: fmtDecimal2, per90: true },
    { label: "Key Passes", overall: (i) => i.profile.key_passes_us, format: fmtInt, per90: true },
    { label: "Crosses", overall: (i) => i.events?.crosses_attempted ?? null, format: fmtInt, per90: true },
    { label: "Cross Completion", overall: (i) => pct(i.events?.crosses_completed, i.events?.crosses_attempted), format: fmtPercent1, per90: false },
    { label: "Passes", overall: (i) => i.events?.total_passes ?? null, format: fmtInt, per90: true },
    { label: "Pass Accuracy", overall: (i) => pct(i.events?.successful_passes, i.events?.total_passes), format: fmtPercent1, per90: false },
    { label: "Passes into Box", overall: (i) => i.events?.passes_into_box ?? null, format: fmtInt, per90: true },
    { label: "Passes into Final 1/3", overall: (i) => i.events?.passes_into_final_third ?? null, format: fmtInt, per90: true },
    { label: "Progressive Passes", overall: (i) => i.events?.progressive_passes ?? null, format: fmtInt, per90: true },
    { label: "Long Ball Accuracy", overall: (i) => longBallPct(i.longBalls), format: fmtPercent1, per90: false },
  ],
};

const DEFENSIVE: StatGroupConfig = {
  label: "Defensive",
  stats: [
    { label: "Tackles", overall: (i) => i.events?.successful_tackles ?? null, format: fmtInt, per90: true },
    { label: "Tackle Success", overall: (i) => pct(i.events?.successful_tackles, i.events?.total_tackles), format: fmtPercent1, per90: false },
    { label: "Interceptions", overall: (i) => i.events?.interceptions ?? null, format: fmtInt, per90: true },
    { label: "Clearances", overall: (i) => i.events?.clearances ?? null, format: fmtInt, per90: true },
    { label: "Recoveries", overall: (i) => i.events?.ball_recoveries ?? null, format: fmtInt, per90: true },
    { label: "Blocks", overall: (i) => i.events?.blocked_passes ?? null, format: fmtInt, per90: true },
    // Defender-only context. For non-defenders the accessor returns null
    // so the row renders "—" without misrepresenting team-defensive output
    // as personal performance.
    {
      label: "Goals Conceded",
      overall: (i, pos) => (pos === "Defender" ? (i.appearanceStats?.goals_conceded ?? null) : null),
      format: fmtInt,
      per90: true,
      invertWinner: true,
    },
    {
      label: "Clean Sheets",
      overall: (i, pos) => (pos === "Defender" ? (i.appearanceStats?.clean_sheets ?? null) : null),
      format: fmtInt,
      per90: false,
    },
  ],
};

const PHYSICAL: StatGroupConfig = {
  label: "Physical",
  stats: [
    { label: "Aerial Duels Won", overall: (i) => i.events?.successful_aerials ?? null, format: fmtInt, per90: true },
    { label: "Aerial Win", overall: (i) => pct(i.events?.successful_aerials, i.events?.total_aerials), format: fmtPercent1, per90: false },
    // Tackles Faced Won % = Tackle Successful / (Tackle Successful + Challenge).
    // Challenge events are failed-tackle-from-defender's-perspective rows that
    // pair with successful TakeOns from the attacker's side.
    {
      label: "Tackles Faced Won",
      overall: (i) => {
        const ev = i.events;
        if (!ev) return null;
        return pct(ev.successful_tackles, ev.total_tackles + ev.challenges_lost);
      },
      format: fmtPercent1,
      per90: false,
    },
  ],
};

const DISCIPLINE: StatGroupConfig = {
  label: "Discipline",
  stats: [
    {
      label: "Matches Played",
      overall: (i, pos) =>
        pos === "Goalkeeper"
          ? (i.gkStats?.matches_played ?? null)
          : (i.appearanceStats?.matches_played ?? null),
      format: fmtInt,
      per90: false,
    },
    { label: "Minutes", overall: (i) => i.profile.minutes_us, format: fmtInt, per90: false },
    { label: "Fouls Committed", overall: (i) => i.events?.fouls_committed ?? null, format: fmtInt, per90: true, invertWinner: true },
    { label: "Fouls Won", overall: (i) => i.events?.fouls_won ?? null, format: fmtInt, per90: true },
    { label: "Yellow Cards", overall: (i) => i.profile.yellow_cards_us, format: fmtInt, per90: false, invertWinner: true },
    { label: "Red Cards", overall: (i) => i.profile.red_cards_us, format: fmtInt, per90: false, invertWinner: true },
    { label: "Dispossessions", overall: (i) => i.events?.dispossessions ?? null, format: fmtInt, per90: true, invertWinner: true },
  ],
};

// Goalkeeping section uses the existing gkStats (get_goalkeeper_match_stats)
// for clean sheets / GA / penalty rows — same source the GK-only compare
// flow used pre-rewrite. Not migrated to appearanceStats: the existing
// function works and is exercised by the compare page already.
const GOALKEEPING: StatGroupConfig = {
  label: "Goalkeeping",
  stats: [
    { label: "Saves", overall: (i) => i.events?.saves ?? null, format: fmtInt, per90: true },
    { label: "Save %", overall: (i) => savePct(i.events?.saves, i.gkStats?.goals_conceded), format: fmtPercent1, per90: false },
    { label: "Goals Conceded", overall: (i) => i.gkStats?.goals_conceded ?? null, format: fmtInt, per90: true, invertWinner: true },
    { label: "Clean Sheets", overall: (i) => i.gkStats?.clean_sheets ?? null, format: fmtInt, per90: false },
    { label: "Penalties Faced", overall: (i) => i.gkStats?.penalties_faced ?? null, format: fmtInt, per90: false, neutral: true },
    { label: "Penalties Saved", overall: (i) => i.gkStats?.penalties_saved ?? null, format: fmtInt, per90: false },
    { label: "Sweeper Actions", overall: (i) => i.events?.keeper_sweeper ?? null, format: fmtInt, per90: true },
    { label: "Claims", overall: (i) => i.events?.claims ?? null, format: fmtInt, per90: true },
    { label: "Punches", overall: (i) => i.events?.punches ?? null, format: fmtInt, per90: true },
    { label: "Pickups", overall: (i) => i.events?.keeper_pickups ?? null, format: fmtInt, per90: true },
    { label: "Smothers", overall: (i) => i.events?.smothers ?? null, format: fmtInt, per90: true },
  ],
};

// Outfield = consistent five-section layout regardless of forward / mid / def.
const OUTFIELD_SECTIONS: StatGroupConfig[] = [
  ATTACKING,
  PLAYMAKING,
  DEFENSIVE,
  PHYSICAL,
  DISCIPLINE,
];

// GK = Goalkeeping → Playmaking (distribution) → Discipline. Per Azeem's
// 2026-05-04 spec: GKs skip Attacking / Defensive / Physical sections,
// since their meaningful rows there are zero or near-zero.
const GOALKEEPER_SECTIONS: StatGroupConfig[] = [
  GOALKEEPING,
  // Reuse Playmaking but trim to the rows that make sense for a GK
  // (passing volume + accuracy + long-ball accuracy). Wrap in a fresh
  // group so the OUTFIELD Playmaking definition stays unchanged.
  {
    label: "Playmaking",
    stats: [
      { label: "Passes", overall: (i) => i.events?.total_passes ?? null, format: fmtInt, per90: true },
      { label: "Pass Accuracy", overall: (i) => pct(i.events?.successful_passes, i.events?.total_passes), format: fmtPercent1, per90: false },
      { label: "Progressive Passes", overall: (i) => i.events?.progressive_passes ?? null, format: fmtInt, per90: true },
      { label: "Long Ball Accuracy", overall: (i) => longBallPct(i.longBalls), format: fmtPercent1, per90: false },
    ],
  },
  DISCIPLINE,
];

const STAT_GROUPS: Record<PositionCategory, StatGroupConfig[]> = {
  Forward: OUTFIELD_SECTIONS,
  Midfielder: OUTFIELD_SECTIONS,
  Defender: OUTFIELD_SECTIONS,
  Goalkeeper: GOALKEEPER_SECTIONS,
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
  /**
   * Optional set of stat labels to omit entirely (not render as "—"). Used by
   * the WC flow to drop rows it has no data source for (e.g. Long Ball Accuracy),
   * so a missing metric doesn't read as the player being bad at it. EPL passes
   * nothing → full table unchanged.
   */
  hide?: ReadonlySet<string>,
): CompareCategory[] {
  return STAT_GROUPS[positionCat]
    .map((group) => ({
      label: group.label,
      rows: group.stats
        .filter((stat) => !hide?.has(stat.label))
        .map((stat) => buildRow(stat, a, b, positionCat, mode)),
    }))
    .filter((cat) => cat.rows.length > 0);
}

function buildRow(
  def: StatDefinition,
  a: PlayerCompareInput,
  b: PlayerCompareInput,
  positionCat: PositionCategory,
  mode: StatViewMode,
): CompareStatRow {
  const aRaw = def.overall(a, positionCat);
  const bRaw = def.overall(b, positionCat);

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

interface TallyCount {
  a: number;
  b: number;
  ties: number;
  total: number;
}

export interface CompareTally extends TallyCount {
  bySection: Array<{ label: string } & TallyCount>;
}

/**
 * Aggregate the dominant side across every row in a built table.
 * Returns the overall count plus a per-section breakdown so the page
 * footer can show which themed section each player led in.
 */
export function tallyWinners(categories: CompareCategory[]): CompareTally {
  let a = 0;
  let b = 0;
  let ties = 0;
  let total = 0;
  const bySection: CompareTally["bySection"] = [];

  for (const cat of categories) {
    let sa = 0;
    let sb = 0;
    let st = 0;
    let stotal = 0;
    for (const row of cat.rows) {
      if (row.winner === null) continue;
      stotal++;
      if (row.winner === "A") sa++;
      else if (row.winner === "B") sb++;
      else st++;
    }
    bySection.push({ label: cat.label, a: sa, b: sb, ties: st, total: stotal });
    a += sa;
    b += sb;
    ties += st;
    total += stotal;
  }

  return { a, b, ties, total, bySection };
}
