"use client";

import Image from "next/image";
import type { MatchShot, MatchKeyEvent, MatchMomentumEvent } from "@/types/match";

interface Props {
  shots: MatchShot[];
  keyEvents: MatchKeyEvent[];
  momentumEvents: MatchMomentumEvent[];
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
}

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
const BUCKET = 5;

interface Bucket {
  label: string;
  home: number;
  away: number;
}

function buildBuckets(
  shots: MatchShot[],
  keyEvents: MatchKeyEvent[],
  momentumEvents: MatchMomentumEvent[]
): Bucket[] {
  // Determine max minute (handle stoppage time)
  const allMinutes = [
    ...shots.map((s) => s.minute),
    ...keyEvents.map((e) => e.minute),
    ...momentumEvents.map((e) => e.minute),
  ];
  const maxMin = Math.max(90, ...allMinutes);
  const numBuckets = Math.ceil(maxMin / BUCKET);

  // Initialise buckets
  const buckets: Bucket[] = Array.from({ length: numBuckets }, (_, i) => {
    const start = i * BUCKET;
    const end = Math.min(start + BUCKET, maxMin);
    const label =
      start >= 90 ? `90+` : `${start}'`;
    return { label, home: 0, away: 0 };
  });

  const addWeight = (minute: number, side: "home" | "away", weight: number) => {
    const idx = Math.min(Math.floor(minute / BUCKET), numBuckets - 1);
    if (side === "home") buckets[idx].home += weight;
    else buckets[idx].away += weight;
  };

  // Shots (from Understat)
  for (const s of shots) {
    const side = s.side === "h" ? "home" : "away" as const;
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

export function MatchMomentum({
  shots,
  keyEvents,
  momentumEvents,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
}: Props) {
  const buckets = buildBuckets(shots, keyEvents, momentumEvents);

  // Find max value for scaling
  const maxVal = Math.max(1, ...buckets.map((b) => Math.max(b.home, b.away)));

  return (
    // pb-12 reserves a 48px strip at the bottom for the Shareable share
    // button (right) and capture-only watermark (left).
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-4 pb-12 relative overflow-hidden">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35 mb-3 relative">
        Match Momentum
      </p>

      {/* Team badges */}
      <div className="flex items-center justify-between mb-2">
        {homeBadge ? (
          <Image src={homeBadge} alt={homeTeam} width={20} height={20} className="object-contain" unoptimized crossOrigin="anonymous" />
        ) : (
          <span className="text-[10px] font-semibold" style={{ color: `${homeColour}DD` }}>
            {homeTeam}
          </span>
        )}
        {awayBadge ? (
          <Image src={awayBadge} alt={awayTeam} width={20} height={20} className="object-contain" unoptimized crossOrigin="anonymous" />
        ) : (
          <span className="text-[10px] font-semibold" style={{ color: `${awayColour}DD` }}>
            {awayTeam}
          </span>
        )}
      </div>

      {/* Bars */}
      <div className="flex flex-col gap-[3px]">
        {buckets.map((bucket, i) => {
          const homePct = (bucket.home / maxVal) * 100;
          const awayPct = (bucket.away / maxVal) * 100;

          return (
            <div key={i} className="flex items-center gap-0 h-[18px]">
              {/* Home bar (grows right-to-left) */}
              <div className="flex-1 flex justify-end">
                <div
                  className="h-[14px] rounded-l-sm transition-all duration-300"
                  style={{
                    width: `${homePct}%`,
                    background: `${homeColour}88`,
                    minWidth: bucket.home > 0 ? "2px" : "0px",
                  }}
                />
              </div>

              {/* Center minute label */}
              <div className="w-[34px] shrink-0 text-center">
                <span className="font-mono text-[8.5px] font-semibold text-text-primary/45">
                  {bucket.label}
                </span>
              </div>

              {/* Away bar (grows left-to-right) */}
              <div className="flex-1 flex justify-start">
                <div
                  className="h-[14px] rounded-r-sm transition-all duration-300"
                  style={{
                    width: `${awayPct}%`,
                    background: `${awayColour}88`,
                    minWidth: bucket.away > 0 ? "2px" : "0px",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

    </div>
  );
}
