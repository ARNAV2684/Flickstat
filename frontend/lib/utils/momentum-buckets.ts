import type { MatchShot, MatchKeyEvent, MatchMomentumEvent } from "@/types/match";

/* ── Weights ── */
const W_GOAL = 5;
const W_SHOT_ON_TARGET = 3;
const W_SHOT_OTHER = 1.5;
const W_KEY_PASS = 2;
const W_TAKE_ON = 1;
const W_RED_CARD = 3;
const W_YELLOW_CARD = 1;
const W_SUB = 0.5;

/** Bucket size in minutes */
export const BUCKET = 5;

export interface MomentumBucket {
  label: string;
  home: number;
  away: number;
}

/**
 * Weighted attacking pressure per 5-minute bucket, for both teams.
 *
 * Shared by the bar chart (World Cup) and the territory tide (club matches)
 * so the two never drift apart.
 */
export function buildMomentumBuckets(
  shots: MatchShot[],
  keyEvents: MatchKeyEvent[],
  momentumEvents: MatchMomentumEvent[]
): MomentumBucket[] {
  // Determine max minute (handle stoppage time)
  const allMinutes = [
    ...shots.map((s) => s.minute),
    ...keyEvents.map((e) => e.minute),
    ...momentumEvents.map((e) => e.minute),
  ];
  const maxMin = Math.max(90, ...allMinutes);
  const numBuckets = Math.ceil(maxMin / BUCKET);

  // Initialise buckets
  const buckets: MomentumBucket[] = Array.from({ length: numBuckets }, (_, i) => {
    const start = i * BUCKET;
    const label = start >= 90 ? `90+` : `${start}'`;
    return { label, home: 0, away: 0 };
  });

  const addWeight = (minute: number, side: "home" | "away", weight: number) => {
    const idx = Math.min(Math.floor(minute / BUCKET), numBuckets - 1);
    if (side === "home") buckets[idx].home += weight;
    else buckets[idx].away += weight;
  };

  // Shots (from Understat)
  for (const s of shots) {
    const side = s.side === "h" ? "home" : ("away" as const);
    if (s.result === "Goal") {
      addWeight(s.minute, side, W_GOAL);
    } else if (s.result === "SavedShot") {
      addWeight(s.minute, side, W_SHOT_ON_TARGET);
    } else {
      addWeight(s.minute, side, W_SHOT_OTHER);
    }
  }

  // Key events (goals already counted via shots, so only cards + subs)
  for (const e of keyEvents) {
    if (e.event_type === "Card") {
      const w = e.card_type === "Red" ? W_RED_CARD : W_YELLOW_CARD;
      addWeight(e.minute, e.side, w);
    } else if (e.event_type === "Substitution") {
      addWeight(e.minute, e.side, W_SUB);
    }
    // Goals skipped — already weighted from US shots
  }

  // Momentum events (key passes + take-ons)
  for (const e of momentumEvents) {
    const w = e.event_type === "KeyPass" ? W_KEY_PASS : W_TAKE_ON;
    addWeight(e.minute, e.side, w);
  }

  return buckets;
}
