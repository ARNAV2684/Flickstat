import Link from "next/link";
import type { MatchWithTeams } from "@/types/team";

/**
 * This Month tile — summary of the current month's action.
 * Shows match count, biggest win, highest-scoring game,
 * and a compact results list.
 */

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

interface Props {
  matches: MatchWithTeams[];
  year: number;
  month: number; // 1-based
}

function getMargin(m: MatchWithTeams): number {
  return Math.abs((m.home_score ?? 0) - (m.away_score ?? 0));
}

function getTotalGoals(m: MatchWithTeams): number {
  return (m.home_score ?? 0) + (m.away_score ?? 0);
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function ThisMonth({ matches, year, month }: Props) {
  // Only played matches
  const played = matches.filter((m) => m.home_score !== null);
  const upcoming = matches.filter((m) => m.home_score === null);

  if (played.length === 0 && upcoming.length === 0) return null;

  // Highlights
  const biggestWin = played.length > 0
    ? [...played].sort((a, b) => getMargin(b) - getMargin(a))[0]
    : null;
  const highestScoring = played.length > 0
    ? [...played].sort((a, b) => getTotalGoals(b) - getTotalGoals(a))[0]
    : null;
  // Avoid showing same match twice
  const highlight2 =
    highestScoring && biggestWin && highestScoring.lens_match_id === biggestWin.lens_match_id
      ? null
      : highestScoring;

  const monthName = MONTH_NAMES[(month - 1) % 12];

  return (
    <div>
      <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-white/[0.13] mb-3">
        {monthName} {year}
      </p>

      <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden">
        {/* Summary strip */}
        <div className="flex items-center gap-4 px-3 py-3 border-b border-white/[0.04]">
          <div>
            <p className="font-mono text-[22px] font-black text-white/80 leading-none">{played.length}</p>
            <p className="font-mono text-[7px] uppercase tracking-[0.8px] text-white/25 mt-1">Played</p>
          </div>
          <div>
            <p className="font-mono text-[22px] font-black text-white/80 leading-none">{upcoming.length}</p>
            <p className="font-mono text-[7px] uppercase tracking-[0.8px] text-white/25 mt-1">Remaining</p>
          </div>
          <div>
            <p className="font-mono text-[22px] font-black text-white/80 leading-none">
              {played.reduce((sum, m) => sum + getTotalGoals(m), 0)}
            </p>
            <p className="font-mono text-[7px] uppercase tracking-[0.8px] text-white/25 mt-1">Goals</p>
          </div>
        </div>

        {/* Highlight cards */}
        {biggestWin && (
          <HighlightRow
            label="Biggest Win"
            match={biggestWin}
          />
        )}
        {highlight2 && (
          <HighlightRow
            label="Highest Scoring"
            match={highlight2}
          />
        )}

        {/* Recent results (last 4) */}
        {played.length > 0 && (
          <div className="border-t border-white/[0.04]">
            <p className="font-mono text-[7px] uppercase tracking-[1.5px] text-white/15 px-3 pt-2 pb-1">
              Recent Results
            </p>
            {played.slice(0, 4).map((m) => (
              <MatchRow key={m.lens_match_id} match={m} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function HighlightRow({ label, match }: { label: string; match: MatchWithTeams }) {
  return (
    <div className="px-3 py-2.5 border-b border-white/[0.03]">
      <p className="font-mono text-[7px] uppercase tracking-[1px] text-white/20 mb-1.5">{label}</p>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          {match.home_badge && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={match.home_badge} alt="" className="w-4 h-4 object-contain shrink-0" />
          )}
          <span className="text-[10px] text-white/50 truncate">{match.home_team}</span>
        </div>
        <span className="font-mono text-[14px] font-black text-white/80 px-1.5">
          {match.home_score} - {match.away_score}
        </span>
        <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
          <span className="text-[10px] text-white/50 truncate text-right">{match.away_team}</span>
          {match.away_badge && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={match.away_badge} alt="" className="w-4 h-4 object-contain shrink-0" />
          )}
        </div>
      </div>
    </div>
  );
}

function MatchRow({ match }: { match: MatchWithTeams }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5">
      <span className="text-[8px] text-white/20 w-10 shrink-0">{formatDate(match.match_date)}</span>
      <div className="flex items-center gap-1 flex-1 min-w-0">
        {match.home_badge && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={match.home_badge} alt="" className="w-3 h-3 object-contain shrink-0" />
        )}
        <span className="text-[9px] text-white/40 truncate">{match.home_team}</span>
      </div>
      <span className="font-mono text-[10px] font-bold text-white/60 px-1">
        {match.home_score}-{match.away_score}
      </span>
      <div className="flex items-center gap-1 flex-1 min-w-0 justify-end">
        <span className="text-[9px] text-white/40 truncate text-right">{match.away_team}</span>
        {match.away_badge && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={match.away_badge} alt="" className="w-3 h-3 object-contain shrink-0" />
        )}
      </div>
    </div>
  );
}
