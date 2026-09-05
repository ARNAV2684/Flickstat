"use client";

import type { PlayerProfile } from "@/types/player";
import { formatMarketValue } from "@/lib/utils/stats";
import { displayAge, displayHeight } from "@/lib/utils/player-bio";

interface Props {
  playerA: PlayerProfile;
  playerB: PlayerProfile;
}

/**
 * High-level metadata comparison for the compare page.
 * Compares non-performance metrics like Age, Height, Market Value, etc.
 */
export function CompareGeneral({ playerA, playerB }: Props) {
  const ratingA = playerA.overall_rating_ws ?? 0;
  const ratingB = playerB.overall_rating_ws ?? 0;

  const rows = [
    {
      // WhoScored first, canonical second. Reading age_ws alone blanked age
      // and height for four entire squads whose profile scrape failed, while
      // the dates of birth sat in our own players table untouched.
      label: "Age",
      valA: displayAge(playerA)?.toString() ?? "—",
      valB: displayAge(playerB)?.toString() ?? "—",
    },
    {
      label: "Height",
      valA: displayHeight(playerA) ?? "—",
      valB: displayHeight(playerB) ?? "—",
    },
    {
      label: "Market Value",
      valA: formatMarketValue(playerA.market_value_tm),
      valB: formatMarketValue(playerB.market_value_tm),
    },
    {
      label: "Country",
      valA: playerA.nationality?.split(/[\n,/]/)[0].trim() ?? "—",
      valB: playerB.nationality?.split(/[\n,/]/)[0].trim() ?? "—",
    },
    {
      label: "Team",
      valA: playerA.team_name ?? "—",
      valB: playerB.team_name ?? "—",
    },
    {
      label: "Season Rating",
      valA: ratingA > 0 ? ratingA.toFixed(2) : "—",
      valB: ratingB > 0 ? ratingB.toFixed(2) : "—",
    },
  ];

  const getRatingColor = (rating: number) => {
    if (rating >= 7) return "text-emerald-400";
    if (rating >= 6) return "text-amber-400";
    if (rating > 0) return "text-rose-400";
    return "text-text-primary/80";
  };

  return (
    <div className="space-y-3">
      <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold">
        General Information
      </h2>
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] overflow-hidden">
        {rows.map((row, i) => {
          const isRating = row.label === "Season Rating";
          const ratingA = isRating ? playerA.overall_rating_ws ?? 0 : 0;
          const ratingB = isRating ? playerB.overall_rating_ws ?? 0 : 0;

          return (
            <div
              key={row.label}
              className={`px-3 sm:px-4 py-3 grid grid-cols-[1fr_110px_1fr] sm:grid-cols-[1fr_150px_1fr] items-center gap-1 sm:gap-2 ${
                i > 0 ? "border-t border-text-primary/[0.04]" : ""
              }`}
            >
              <div
                className={`text-left sm:text-center text-[13px] font-bold tabular-nums leading-tight ${
                  isRating ? getRatingColor(ratingA) : "text-text-primary/80"
                }`}
              >
                {row.valA}
              </div>
              <div className="text-[9px] font-mono uppercase tracking-widest text-text-primary/35 text-center leading-tight">
                {row.label}
              </div>
              <div
                className={`text-right sm:text-center text-[13px] font-bold tabular-nums leading-tight ${
                  isRating ? getRatingColor(ratingB) : "text-text-primary/80"
                }`}
              >
                {row.valB}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

