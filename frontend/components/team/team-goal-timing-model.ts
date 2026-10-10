import type { TimelineGoal } from "@/types/team";

/**
 * GOAL TIMING — derived data.
 *
 * Same split as the other team cards: the arithmetic lives here, away from
 * the markup, because it is the part most likely to be wrong.
 */

export const BAND_LABELS = [
  "0-15",
  "15-30",
  "30-45",
  "45-60",
  "60-75",
  "75-90",
  "90+",
] as const;

export const BAND_COUNT = BAND_LABELS.length;

export type GoalView = "both" | "for" | "against";

/**
 * Which fifteen-minute window a goal belongs to.
 *
 * MINUTE ALONE IS NOT ENOUGH, and this is the whole reason the RPC returns
 * the period. Five goals this season are first-half stoppage time carrying
 * minutes 46 to 48, and three second-half goals carry minute 45. Banding on
 * the number would put a 45+3 goal in the "45-60" window, which is the half
 * it did not happen in, and send a second-half opener backwards into "30-45".
 *
 * So the half decides first and the minute only places it inside that half.
 * The boundaries match the ones get_team_analytics has always used: a goal on
 * minute 15 is in "0-15", not "15-30".
 */
export function bandOf(goal: TimelineGoal): number {
  const first = goal.period === "FirstHalf";

  if (first) {
    if (goal.minute <= 15) return 0;
    if (goal.minute <= 30) return 1;
    return 2; // includes first-half stoppage time
  }

  if (goal.minute <= 60) return 3; // includes a second-half goal on minute 45
  if (goal.minute <= 75) return 4;
  if (goal.minute <= 90) return 5;
  return 6;
}

export interface Band {
  index: number;
  label: string;
  scored: number;
  conceded: number;
}

export function bands(goals: TimelineGoal[], view: GoalView = "both"): Band[] {
  const out: Band[] = BAND_LABELS.map((label, index) => ({
    index,
    label,
    scored: 0,
    conceded: 0,
  }));

  for (const g of goals) {
    if (view === "for" && !g.is_for) continue;
    if (view === "against" && g.is_for) continue;
    const b = out[bandOf(g)];
    if (g.is_for) b.scored++;
    else b.conceded++;
  }

  return out;
}

export function totals(goals: TimelineGoal[]): { scored: number; conceded: number } {
  let scored = 0;
  let conceded = 0;
  for (const g of goals) {
    if (g.is_for) scored++;
    else conceded++;
  }
  return { scored, conceded };
}

/**
 * Share of this club's goals scored after half time.
 *
 * Decided on the HALF, not on the minute, for the reason in bandOf: a 45+2
 * goal is a first-half goal however it is numbered.
 */
export function secondHalfShare(goals: TimelineGoal[]): number | null {
  const mine = goals.filter((g) => g.is_for);
  if (mine.length === 0) return null;
  const second = mine.filter((g) => g.period !== "FirstHalf").length;
  return second / mine.length;
}

/** The timeline runs 0 to 96, which leaves room for stoppage time. */
const AXIS_END = 96;

/**
 * Where a goal sits along the timeline, as a percentage.
 *
 * First-half stoppage is pinned just short of the half-time line and second
 * half goals never fall behind it, so a 45+3 goal cannot appear to the right
 * of a 46th-minute one.
 */
export function timelinePercent(goal: TimelineGoal): number {
  const first = goal.period === "FirstHalf";
  const minute = first
    ? Math.min(goal.minute, 45)
    : Math.max(goal.minute, 45);
  return (Math.min(minute, AXIS_END) / AXIS_END) * 100;
}

export const HALF_TIME_PERCENT = (45 / AXIS_END) * 100;

/** Start and width of a band as percentages of the timeline. */
export function bandExtent(index: number): { left: number; width: number } {
  const lo = index * 15;
  const hi = index === BAND_COUNT - 1 ? AXIS_END : lo + 15;
  return {
    left: (lo / AXIS_END) * 100,
    width: ((hi - lo) / AXIS_END) * 100,
  };
}

/** "67'" or "90+4'", which is how the minute is written on screen. */
export function minuteLabel(goal: TimelineGoal): string {
  if (goal.period === "FirstHalf" && goal.minute > 45) {
    return `45+${goal.minute - 45}'`;
  }
  if (goal.minute > 90) return `90+${goal.minute - 90}'`;
  return `${goal.minute}'`;
}

export function goalsInBand(
  goals: TimelineGoal[],
  band: number,
  view: GoalView,
): TimelineGoal[] {
  return goals
    .filter((g) => bandOf(g) === band)
    .filter((g) => (view === "for" ? g.is_for : view === "against" ? !g.is_for : true))
    .sort(
      (a, b) =>
        a.match_date.localeCompare(b.match_date) || a.minute - b.minute,
    );
}

/**
 * The line beside a band's heading.
 *
 * Only arithmetic. The design's version called the busiest window "Barça's
 * most productive", which is fine, but it also has to say something sensible
 * when the band is the one the club keeps conceding in.
 */
export function bandNote(all: Band[], index: number): string | null {
  const band = all[index];
  const played = all.reduce((n, b) => n + b.scored, 0);
  if (played === 0) return null;

  const best = all.reduce((m, b) => Math.max(m, b.scored), 0);
  const worst = all.reduce((m, b) => Math.max(m, b.conceded), 0);

  if (band.scored === best && best > 0 && all.filter((b) => b.scored === best).length === 1) {
    return "Most productive window";
  }
  if (band.conceded === worst && worst > 1 && all.filter((b) => b.conceded === worst).length === 1) {
    return "Most goals conceded";
  }

  const net = band.scored - band.conceded;
  if (net > 0) return `Net +${net} here`;
  if (net < 0) return `Net ${net} here`;
  return band.scored === 0 ? "Nothing in this window" : "Level in this window";
}
