import type { PlayerEventStats } from "@/types/player";

/* ─── Bar colours (muted premium palette) ─── */
const BARS = [
  { key: "saves", label: "Saves", colour: "#5CA897" },
  { key: "claims", label: "Claims", colour: "#7A8ABF" },
  { key: "sweeper", label: "Sweeper", colour: "#5CA897" },
  { key: "pickups", label: "Pickups", colour: "#B89E5C" },
  { key: "punches", label: "Punches", colour: "#9B7EB0" },
  { key: "smothers", label: "Smothers", colour: "#6A9EAF" },
  { key: "recoveries", label: "Recoveries", colour: "#6A9EAF" },
  { key: "clearances", label: "Clearances", colour: "#B89E5C" },
] as const;

function getValue(key: string, stats: PlayerEventStats): number {
  switch (key) {
    case "saves": return stats.saves;
    case "claims": return stats.claims;
    case "sweeper": return stats.keeper_sweeper;
    case "pickups": return stats.keeper_pickups;
    case "punches": return stats.punches;
    case "smothers": return stats.smothers;
    case "recoveries": return stats.ball_recoveries;
    case "clearances": return stats.clearances;
    default: return 0;
  }
}

interface GkActionBreakdownProps {
  eventStats: PlayerEventStats;
  /** Season and competition the numbers cover, e.g. "2026/27 · Premier League". */
  competitionLabel?: string;
}

export function GkActionBreakdown({ eventStats, competitionLabel }: GkActionBreakdownProps) {
  const data = BARS.map((b) => ({
    ...b,
    value: getValue(b.key, eventStats),
  })).filter((d) => d.value > 0);

  const maxVal = Math.max(...data.map((d) => d.value), 1);

  return (
    <div>
      <h2 className="text-eyebrow text-text-muted mb-3">
        Action Breakdown
      </h2>
      <div
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4"
        style={{ background: "#0a0a0a" }}
      >
        <p className="text-white/20 text-body-small mb-4">Season Total{competitionLabel ? ` · ${competitionLabel}` : ""}</p>

        <div className="space-y-2.5">
          {data.map((d) => {
            const pct = (d.value / maxVal) * 100;
            return (
              <div key={d.key} className="flex items-center gap-2.5">
                <span className="text-white/30 text-eyebrow w-[72px] text-right shrink-0">
                  {d.label}
                </span>
                <div className="flex-1 h-[6px] bg-white/[0.03] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${pct}%`,
                      background: d.colour,
                      opacity: 0.7,
                    }}
                  />
                </div>
                <span className="text-white/45 text-stat-xs w-7 text-right shrink-0">
                  {d.value}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
