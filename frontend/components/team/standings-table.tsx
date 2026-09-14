import Link from "next/link";
import Image from "next/image";
import type { StandingsRow } from "@/types/team";
import { displayTeamName } from "@/lib/utils/team-name";

interface Props {
  standings: StandingsRow[];
  currentTeamId: string;
  /** Competition + season this table is showing, e.g. "La Liga · 2026/27". */
  scopeLabel?: string;
}

const columns = ["P", "W", "D", "L", "GF", "GA", "GD", "Pts"] as const;

function statValue(row: StandingsRow, col: (typeof columns)[number]): number {
  switch (col) {
    case "P":
      return row.played;
    case "W":
      return row.won;
    case "D":
      return row.drawn;
    case "L":
      return row.lost;
    case "GF":
      return row.gf;
    case "GA":
      return row.ga;
    case "GD":
      return row.gd;
    case "Pts":
      return row.points;
  }
}

export function StandingsTable({ standings, currentTeamId, scopeLabel }: Props) {
  const sorted = [...standings].sort((a, b) => a.position - b.position);

  return (
    <div>
      {/* Section label */}
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[2px] text-text-primary/45 mb-3">
        {scopeLabel ?? "Premier League · 2025/26"}
      </p>

      {/* Glass card */}
      <div className="bg-text-primary/[0.015] border border-text-primary/[0.04] rounded-xl overflow-hidden">
        {/* Header row */}
        <div className="flex items-center px-3 py-2 border-b border-text-primary/[0.04] sticky top-0 bg-black/40 backdrop-blur-sm z-10">
          <span className="font-mono text-[7px] uppercase text-text-primary/15 w-4 shrink-0">
            #
          </span>
          <span className="font-mono text-[7px] uppercase text-text-primary/15 flex-1 pl-7">
            Team
          </span>
          {columns.map((col) => (
            <span
              key={col}
              className="font-mono text-[7px] uppercase text-text-primary/15 w-6 text-center shrink-0"
            >
              {col}
            </span>
          ))}
        </div>

        {/* Body */}
        <div className="flex flex-col">
          {sorted.map((row) => {
            const isCurrent = row.lens_team_id === currentTeamId;
            const colour = row.colour_primary ?? "#888888";
            const href = `/team/${row.normalized_name.replace(/ /g, "-")}`;
            const teamName = displayTeamName(row.team_name);

            return (
              <div
                key={row.lens_team_id}
                className="flex items-center px-3 py-[6px]"
                style={{
                  backgroundColor: isCurrent ? `${colour}10` : undefined,
                  borderLeft: isCurrent
                    ? `2px solid ${colour}66`
                    : "2px solid transparent",
                }}
              >
                {/* Position */}
                <span
                  className={`font-mono text-[9px] font-bold w-4 shrink-0 ${
                    isCurrent ? "text-text-primary/30" : "text-text-primary/15"
                  }`}
                >
                  {row.position}
                </span>

                {/* Badge + Team name */}
                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                  {row.badge_url ? (
                    <Image
                      src={row.badge_url}
                      alt={teamName}
                      width={16}
                      height={16}
                      className="w-4 h-4 shrink-0 object-contain"
                    />
                  ) : (
                    <div className="w-4 h-4 shrink-0 rounded-full bg-text-primary/5" />
                  )}
                  <Link
                    href={href}
                    className={`text-[10px] font-medium truncate hover:brightness-125 transition-all ${
                      isCurrent ? "text-text-primary/70" : "text-text-primary/50"
                    }`}
                  >
                    {teamName}
                  </Link>
                </div>

                {/* Stat columns */}
                {columns.map((col) => (
                  <span
                    key={col}
                    className={`font-mono text-[9px] w-6 text-center shrink-0 ${
                      col === "Pts"
                        ? isCurrent
                          ? "font-bold text-text-primary/70"
                          : "font-bold text-text-primary/50"
                        : isCurrent
                        ? "text-text-primary/50"
                        : "text-text-primary/30"
                    }`}
                  >
                    {statValue(row, col)}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
