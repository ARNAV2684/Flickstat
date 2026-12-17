import type { SeasonStatWs } from "@/types/player";

export function SeasonStatsTable({ stats }: { stats: SeasonStatWs[] | null }) {
  if (!stats || stats.length === 0) return null;

  return (
    <div>
      <h2 className="text-eyebrow text-text-muted mb-3">
        Season Stats
      </h2>
      <div className="bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] border border-text-primary/[0.06] overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-text-primary/[0.06] text-text-muted">
              <th className="text-left py-2.5 px-3 text-label-small">Competition</th>
              <th className="text-center py-2.5 px-2 text-label-small">Apps</th>
              <th className="text-center py-2.5 px-2 text-label-small">G</th>
              <th className="text-center py-2.5 px-2 text-label-small">A</th>
              <th className="text-center py-2.5 px-2 text-label-small">Rating</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((s, i) => (
              <tr
                key={`${s.tournament}-${s.season_id}`}
                className={i < stats.length - 1 ? "border-b border-text-primary/[0.04]" : ""}
              >
                <td className="py-2.5 px-3 text-text-primary text-label-small truncate max-w-[140px]">
                  {s.tournament}
                </td>
                <td className="text-center py-2.5 px-2 text-text-secondary text-stat-xs">
                  {s.apps}
                </td>
                <td className="text-center py-2.5 px-2 text-text-primary text-stat-xs">
                  {s.goals ?? "—"}
                </td>
                <td className="text-center py-2.5 px-2 text-text-secondary text-stat-xs">
                  {s.assists ?? "—"}
                </td>
                <td className="text-center py-2.5 px-2 text-stat-xs">
                  <span
                    className={
                      s.rating && s.rating >= 7.5
                        ? "text-orange-500"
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
