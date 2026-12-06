/**
 * MATCH PENDING — where a kicked-off match stands while its data is missing.
 *
 * We do not track club matches live. The score and every event arrive in one
 * scrape after the final whistle, so between kickoff and that scrape the page
 * has nothing to show. This works out the honest thing to say in the gap:
 *
 *   - no score yet  → the stage is estimated from the CLOCK ALONE (minutes
 *     since kickoff), and every label that uses it says "by the clock". It
 *     cannot know about a delayed kickoff or ten minutes of stoppage time.
 *   - score in, no events → the result has been recorded but the event-level
 *     scrape behind the shot map, xG and pass networks has not landed.
 */

export type PendingStage =
  | "first-half"
  | "half-time"
  | "second-half"
  | "full-time"
  | "processing";

export interface PendingState {
  stage: PendingStage;
  /** Whole minutes since kickoff, or null when the kickoff time is unknown. */
  minute: number | null;
  /** 0..1 along the KO → HT → FT → Stats rail. */
  progress: number;
}

/* Generous on purpose: a half is 45 plus stoppage, the break is 15. Erring
   long means "second half" rather than a premature "full time". */
const HT_START = 47;
const SECOND_HALF_START = 63;
const FT_AT = 113;

/** Rail stops, as fractions of its length. */
export const RAIL = { ko: 0, ht: 1 / 3, ft: 2 / 3, stats: 1 } as const;

export function pendingState(
  kickoffMs: number,
  nowMs: number,
  opts: { hasScore: boolean; kickoffKnown: boolean },
): PendingState {
  const minute = opts.kickoffKnown
    ? Math.max(0, Math.floor((nowMs - kickoffMs) / 60_000))
    : null;

  // The score landing is a fact, not an estimate: it outranks the clock.
  if (opts.hasScore) {
    return { stage: "processing", minute, progress: RAIL.ft + (RAIL.stats - RAIL.ft) * 0.55 };
  }

  // Without a kickoff time there is no clock to read. The gate only shows
  // this card once the match day is over (22:00 UTC, see kickoffOf in the
  // match page), so "full time" is the one stage that is certainly true.
  if (minute === null) {
    return { stage: "full-time", minute: null, progress: RAIL.ft };
  }

  if (minute < HT_START) {
    return { stage: "first-half", minute, progress: RAIL.ht * (minute / HT_START) };
  }
  if (minute < SECOND_HALF_START) {
    return { stage: "half-time", minute, progress: RAIL.ht };
  }
  if (minute < FT_AT) {
    const t = (minute - SECOND_HALF_START) / (FT_AT - SECOND_HALF_START);
    return { stage: "second-half", minute, progress: RAIL.ht + (RAIL.ft - RAIL.ht) * t };
  }
  // Past full time: creep toward "Stats" without ever reaching it, so the
  // rail still reads as waiting rather than done.
  const since = minute - FT_AT;
  const creep = 1 - Math.exp(-since / 90);
  return { stage: "full-time", minute, progress: RAIL.ft + (RAIL.stats - RAIL.ft) * 0.5 * creep };
}

/** The match minute as a fan would say it, capped at the end of each half. */
export function clockMinute(minute: number): string {
  if (minute < HT_START) return `${Math.min(minute, 45)}'`;
  if (minute < SECOND_HALF_START) return "HT";
  return `${Math.min(45 + (minute - SECOND_HALF_START), 90)}'`;
}
