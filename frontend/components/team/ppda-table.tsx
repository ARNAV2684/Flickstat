interface PpdaRow {
  team_name: string;
  ppda: number;
  badge_url: string | null;
}

interface HighlightTeam {
  name: string;
  colour: string;
}

interface Props {
  rows: PpdaRow[];
  currentTeamName: string;
  teamColour: string | null;
  /** See PressHeightTable — same multi-team highlight convention. */
  highlightTeams?: HighlightTeam[];
  competitionLabel?: string;
}

/**
 * League-wide PPDA (Passes Per Defensive Action) comparison — the pressing-
 * intensity counterpart to PressHeightTable (which shows WHERE a team wins
 * the ball back, not how aggressively). Rows arrive pre-sorted ascending
 * from get_wc_team_analytics (lowest PPDA = most aggressive press = rank 1).
 */
export function PpdaTable({ rows, currentTeamName, teamColour, highlightTeams, competitionLabel = "World Cup 2026" }: Props) {
  const colour = teamColour ?? "#DA291C";

  if (!rows || rows.length === 0) return null;

  const highlightColour = new Map<string, string>(
    highlightTeams && highlightTeams.length > 0
      ? highlightTeams.map((h) => [h.name, h.colour])
      : [[currentTeamName, colour]],
  );

  const values = rows.map((r) => r.ppda);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);

  return (
    <div className="bg-[#0a0a0f] rounded-2xl border border-white/[0.04] overflow-hidden relative">
      <div
        className="absolute -top-[50px] -right-[30px] w-[180px] h-[180px] rounded-full pointer-events-none"
        style={{ background: `radial-gradient(circle, ${colour}0A 0%, transparent 70%)` }}
      />
      <div
        className="absolute bottom-0 left-0 right-0 h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${colour}33, transparent)` }}
      />

      <div className="relative z-[1] px-5 pt-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35 mb-1.5">
          League Pressing Table · {competitionLabel}
        </p>
        <div className="mb-3.5">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-extrabold tracking-tight leading-tight">Pressing Intensity</h3>
            <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-white/30 border border-white/10 rounded px-1.5 py-0.5">
              PPDA
            </span>
          </div>
          <p className="text-[10px] text-white/[0.45] font-medium mt-1 leading-relaxed">
            How many passes the opponent completes, on average, before this team wins the ball back.
            Fewer passes allowed = a more aggressive, higher-intensity press. All {rows.length} teams.
          </p>
        </div>
      </div>

      <div className="w-[45px] h-px ml-5 mb-3" style={{ background: `linear-gradient(90deg, ${colour}25, transparent)` }} />

      <div className="relative z-[1] pb-12">
        {rows.map((row, i) => {
          const rowColour = highlightColour.get(row.team_name);
          const isCurrent = rowColour != null;
          const pct = maxV === minV ? 50 : ((row.ppda - minV) / (maxV - minV)) * 100;
          return (
            <div key={row.team_name} className="flex items-center gap-2 px-5 mb-1.5">
              <span className="font-mono font-bold text-[10px] text-white/30 w-4 text-right shrink-0">
                {i + 1}
              </span>
              <span
                className={`font-semibold text-[11px] w-[100px] truncate shrink-0 ${
                  isCurrent ? "" : "text-white/[0.7]"
                }`}
                style={isCurrent ? { color: rowColour } : undefined}
              >
                {row.team_name}
              </span>
              <div className="flex-1 h-2 bg-white/[0.02] rounded overflow-hidden relative">
                <div
                  className="h-full rounded transition-all duration-500"
                  style={{
                    width: `${pct}%`,
                    background: isCurrent ? rowColour : "rgba(255,255,255,0.12)",
                    opacity: isCurrent ? 0.7 : 1,
                  }}
                />
              </div>
              <span
                className={`font-mono font-bold text-[10.5px] w-8 text-right shrink-0 ${
                  isCurrent ? "opacity-90" : "text-white/[0.55]"
                }`}
                style={isCurrent ? { color: rowColour } : undefined}
              >
                {row.ppda}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
