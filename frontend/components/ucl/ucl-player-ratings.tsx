import Link from "next/link";
import type { UclPlayerStat, UclTeam } from "@/types/ucl";

/** Per-team player ratings table — sorted by rating desc. Compact
 *  rows with goals/assists/shots/passes/key passes/tackles. */

interface Props {
  playerStats: UclPlayerStat[];
  homeTeam: UclTeam;
  awayTeam: UclTeam;
}

const COLS = [
  { key: "rating",          label: "Rating", format: (n: number | null) => (n != null ? n.toFixed(1) : "–") },
  { key: "minutes_played",  label: "Min" },
  { key: "goals",           label: "G" },
  { key: "goal_assist",     label: "A" },
  { key: "total_shots",     label: "Sh" },
  { key: "key_pass",        label: "KP" },
  { key: "accurate_pass",   label: "Pass" },
  { key: "total_tackle",    label: "Tck" },
] as const;

function fmt(v: unknown, key: string): string {
  if (v == null) return "–";
  if (key === "rating" && typeof v === "number") return v.toFixed(1);
  return String(v);
}

function TeamTable({ team, stats }: { team: UclTeam; stats: UclPlayerStat[] }) {
  // Played minutes first (rating sort within), then unused.
  const played = stats.filter((p) => (p.minutes_played ?? 0) > 0);
  const unused = stats.filter((p) => (p.minutes_played ?? 0) === 0);
  const sorted = [
    ...played.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)),
    ...unused,
  ];
  if (sorted.length === 0) return null;

  return (
    <div className="rounded-xl bg-text-primary/[0.04] backdrop-blur-md ring-1 ring-text-primary/10 overflow-hidden">
      <div className="flex items-center justify-between border-b border-text-primary/10 px-4 py-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-text-primary/60">
          {team.short_name ?? team.name} — ratings
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-[0.15em] text-text-primary/40">
              <th className="px-3 py-2 text-left">Player</th>
              {COLS.map((c) => <th key={c.key} className="px-2 py-2 text-right tabular-nums">{c.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-text-primary/5">
            {sorted.map((p) => (
              <tr key={p.bsd_player_stat_id} className={(p.minutes_played ?? 0) === 0 ? "text-text-primary/35" : "text-text-primary/85"}>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 text-right font-mono text-[10px] tabular-nums text-text-primary/35">{p.jersey_number ?? ""}</span>
                    {p.lens_player_id ? (
                      <Link href={`/player/${p.lens_player_id}`} className="truncate text-text-primary hover:underline">{p.name}</Link>
                    ) : (
                      <span className="truncate text-text-primary/90">{p.name}</span>
                    )}
                  </div>
                </td>
                {COLS.map((c) => (
                  <td key={c.key} className="px-2 py-2 text-right font-mono tabular-nums">
                    {c.key === "rating" && p.rating != null ? (
                      <span className="rounded bg-emerald-500/90 px-1.5 py-0.5 text-black">{p.rating.toFixed(1)}</span>
                    ) : (
                      fmt((p as unknown as Record<string, unknown>)[c.key], c.key)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function UclPlayerRatings({ playerStats, homeTeam, awayTeam }: Props) {
  const home = playerStats.filter((p) => p.bsd_team_id === homeTeam.bsd_team_id);
  const away = playerStats.filter((p) => p.bsd_team_id === awayTeam.bsd_team_id);
  if (home.length === 0 && away.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {home.length > 0 && <TeamTable team={homeTeam} stats={home} />}
      {away.length > 0 && <TeamTable team={awayTeam} stats={away} />}
    </div>
  );
}
