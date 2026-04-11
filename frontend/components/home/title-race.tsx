import Link from "next/link";
import type { StandingsRow } from "@/types/team";

/**
 * Title Race — compact top-6 mini-table showing the teams
 * competing for the league title. Focused on the key numbers:
 * Played, Won, GD, Points. Team colour accent + leader glow.
 */

const TOP_N = 6;

interface Props {
  standings: StandingsRow[];
}

export function TitleRace({ standings }: Props) {
  const top = standings.slice(0, TOP_N);
  if (top.length === 0) return null;

  return (
    <div>
      <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-white/[0.13] mb-3">
        Title Race
      </p>

      <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden">
        {/* Header */}
        <div className="flex items-center px-4 py-2.5 border-b border-white/[0.05]">
          <span className="w-6 font-mono text-[8px] uppercase tracking-[1px] text-white/20 text-center">#</span>
          <span className="flex-1 font-mono text-[8px] uppercase tracking-[1px] text-white/20 pl-2">Team</span>
          <span className="w-8 font-mono text-[8px] uppercase tracking-[1px] text-white/20 text-center">P</span>
          <span className="w-8 font-mono text-[8px] uppercase tracking-[1px] text-white/20 text-center">W</span>
          <span className="w-10 font-mono text-[8px] uppercase tracking-[1px] text-white/20 text-center">GD</span>
          <span className="w-12 font-mono text-[8px] uppercase tracking-[1px] text-white/20 text-right">Pts</span>
        </div>

        {top.map((row, i) => {
          const colour = row.colour_primary ?? "#555";
          const isLeader = i === 0;
          const slug = row.normalized_name.replace(/ /g, "-");

          return (
            <Link key={row.lens_team_id} href={`/team/${slug}`} className="block">
              <div
                className="flex items-center px-4 py-3 transition-colors hover:bg-white/[0.02]"
                style={{
                  borderLeft: `3px solid ${colour}`,
                  ...(isLeader
                    ? { background: `linear-gradient(90deg, ${colour}0c, transparent 50%)` }
                    : {}),
                }}
              >
                {/* Position */}
                <span className="w-6 font-mono text-[12px] font-black text-white/35 text-center">
                  {row.position}
                </span>

                {/* Badge + Name */}
                <div className="flex-1 flex items-center gap-2.5 pl-2 min-w-0">
                  {row.badge_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={row.badge_url} alt="" className="w-5 h-5 object-contain shrink-0" />
                  )}
                  <span className="text-[13px] font-bold text-white/80 truncate">
                    {row.team_name}
                  </span>
                </div>

                {/* P */}
                <span className="w-8 font-mono text-[12px] font-semibold text-white/40 text-center">
                  {row.played}
                </span>

                {/* W */}
                <span className="w-8 font-mono text-[12px] font-bold text-white/55 text-center">
                  {row.won}
                </span>

                {/* GD */}
                <span className="w-10 font-mono text-[12px] font-bold text-white/45 text-center">
                  {row.gd > 0 ? `+${row.gd}` : row.gd}
                </span>

                {/* Pts */}
                <span className="w-12 font-mono text-[16px] font-black text-white/90 text-right">
                  {row.points}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
