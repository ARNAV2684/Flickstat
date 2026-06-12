import type { WcSeasonTotals } from "@/types/wc";

/**
 * Season totals — the player's club season aggregated across all competitions
 * (from the WhoScored profile). A responsive tile grid so the page is data-rich
 * pre-kickoff (no per-90: there's no minutes field, so these are totals). The
 * per-competition breakdown lives in the expandable form table below.
 */

function Tile({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-white/[0.05] bg-white/[0.02] px-3 py-2.5">
      <div className="font-mono text-[18px] font-black text-white leading-none tabular-nums">
        {value}
      </div>
      <div className="font-mono text-[11px] uppercase tracking-wide text-white/35 mt-1.5">
        {label}
      </div>
    </div>
  );
}

export function WcSeasonTotals({ totals }: { totals: WcSeasonTotals }) {
  const ratio = (acc: number, total: number) => `${acc}/${total}`;

  const tiles: { label: string; value: string | number }[] = [
    { label: "Matches", value: totals.apps },
    { label: "Goals", value: totals.goals },
    { label: "Assists", value: totals.assists },
    ...(totals.rating != null
      ? [{ label: "Avg rating", value: totals.rating.toFixed(2) }]
      : []),
    { label: "Man of the match", value: totals.manOfTheMatch },
    { label: "Shots", value: totals.shots },
    { label: "Shots on target", value: totals.shotsOnTarget },
    { label: "Key passes", value: totals.keyPasses },
    ...(totals.passAccuracyPct != null
      ? [{ label: "Pass accuracy", value: `${totals.passAccuracyPct}%` }]
      : []),
    { label: "Long balls", value: ratio(totals.accurateLongBalls, totals.totalLongBalls) },
    { label: "Crosses", value: ratio(totals.accurateCrosses, totals.totalCrosses) },
    { label: "Through balls", value: totals.throughBalls },
    { label: "Tackles", value: totals.totalTackles },
    { label: "Interceptions", value: totals.interceptions },
    { label: "Clearances", value: totals.clearances },
    { label: "Aerials won", value: totals.aerialWon },
    { label: "Aerials lost", value: totals.aerialLost },
    { label: "Dribbles", value: totals.dribbles },
    { label: "Dispossessed", value: totals.dispossessed },
    { label: "Fouls", value: totals.fouls },
    { label: "Fouls won", value: totals.wasFouled },
    { label: "Offsides", value: totals.offsides },
    { label: "Yellow cards", value: totals.yellow },
    { label: "Red cards", value: totals.red },
  ];

  return (
    <section>
      <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-white/25 mb-3">
        Season totals
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
        {tiles.map((t) => (
          <Tile key={t.label} label={t.label} value={t.value} />
        ))}
      </div>
      <p className="mt-2 font-mono text-[11px] text-white/25">
        Long balls &amp; crosses read accurate / attempted
      </p>
    </section>
  );
}
