"use client";

import Image from "next/image";
import type { MatchShot, MatchKeyEvent, MatchMomentumEvent } from "@/types/match";
import { buildMomentumBuckets } from "@/lib/utils/momentum-buckets";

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
  const buckets = buildMomentumBuckets(shots, keyEvents, momentumEvents);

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
