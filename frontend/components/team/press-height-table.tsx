interface PressRow {
  team_name: string;
  avg_x: number;
  badge_url: string | null;
}

interface HighlightTeam {
  name: string;
  colour: string;
}

interface Props {
  rows: PressRow[];
  currentTeamName: string;
  teamColour: string | null;
  /**
   * Optional: highlight MULTIPLE teams, each in its own colour (e.g. both sides
   * of a fixture on the pre-match page). When provided and non-empty this takes
   * precedence over the single `currentTeamName` highlight; otherwise the
   * component falls back to highlighting just `currentTeamName` (EPL/team-page
   * behaviour, unchanged).
   */
  highlightTeams?: HighlightTeam[];
  /** Competition label in the eyebrow, e.g. "2025/26" or "World Cup 2026". */
  competitionLabel?: string;
}

export function PressHeightTable({
  rows,
  currentTeamName,
  teamColour,
  highlightTeams,
  competitionLabel = "2025/26",
}: Props) {
  const colour = teamColour ?? "#DA291C";

  if (!rows || rows.length === 0) return null;

  // team_name → highlight colour. Multi-team fixture highlight wins; else the
  // single current team (its own row colour is `colour`).
  const highlightColour = new Map<string, string>(
    highlightTeams && highlightTeams.length > 0
      ? highlightTeams.map((h) => [h.name, h.colour])
      : [[currentTeamName, colour]],
  );

  const values = rows.map((r) => r.avg_x);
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
          <h3 className="text-lg font-extrabold tracking-tight leading-tight">Press Height</h3>
          <p className="text-[10px] text-white/[0.45] font-medium mt-0.5">
            Avg x of successful defensive actions · All {rows.length} teams
          </p>
        </div>
      </div>

      <div className="w-[45px] h-px ml-5 mb-3" style={{ background: `linear-gradient(90deg, ${colour}25, transparent)` }} />

      {/* Rows wrapper ── pb-12 reserves a 48px strip below the last team
          row for the Shareable share button (right) and watermark (left). */}
      <div className="relative z-[1] pb-12">
        {rows.map((row, i) => {
          const rowColour = highlightColour.get(row.team_name);
          const isCurrent = rowColour != null;
          const pct = maxV === minV ? 50 : ((row.avg_x - minV) / (maxV - minV)) * 100;
          return (
            <div
              key={row.team_name}
              className="flex items-center gap-2 px-5 mb-1.5"
            >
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
                {row.avg_x}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
