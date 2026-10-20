import type { SeasonStatWs } from "@/types/player";

export function SeasonStatsTable({ stats }: { stats: SeasonStatWs[] | null }) {
  if (!stats || stats.length === 0) return null;

  return (
    <div>
      <h2 className="text-text-muted text-[12px] uppercase tracking-widest font-semibold mb-3">
        Season Stats
      </h2>
      <div className="bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] border border-text-primary/[0.06] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-text-primary/[0.06] text-text-muted text-xs">
              <th className="text-left py-2.5 px-3 font-medium">Competition</th>
              <th className="text-center py-2.5 px-2 font-medium">Apps</th>
              <th className="text-center py-2.5 px-2 font-medium">G</th>
              <th className="text-center py-2.5 px-2 font-medium">A</th>
              <th className="text-center py-2.5 px-2 font-medium">Rating</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((s, i) => (
              <tr
                key={`${s.tournament}-${s.season_id}`}
                className={i < stats.length - 1 ? "border-b border-text-primary/[0.04]" : ""}
              >
                <td className="py-2.5 px-3 text-text-primary text-xs truncate max-w-[140px]">
                  {s.tournament}
                </td>
                <td className="text-center py-2.5 px-2 text-text-secondary tabular-nums">
                  {s.apps}
                </td>
                <td className="text-center py-2.5 px-2 text-text-primary tabular-nums font-medium">
                  {s.goals ?? "—"}
                </td>
                <td className="text-center py-2.5 px-2 text-text-secondary tabular-nums">
                  {s.assists ?? "—"}
                </td>
                <td className="text-center py-2.5 px-2 tabular-nums">
                  <span
                    className={
                      s.rating && s.rating >= 7.5
                        ? "text-orange-500 font-medium"
                        : s.rating && s.rating >= 7.0
                          ? "text-text-primary"
                          : "text-text-muted"
                    }
                  >
                    {s.rating?.toFixed(2) ?? "—"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
