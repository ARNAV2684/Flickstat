import type { ReactNode } from "react";
import Link from "next/link";
import type { MatchWithTeams } from "@/types/team";
import { displayTeamName } from "@/lib/utils/team-name";

/** Build match page slug from match data */
function matchSlug(m: { home_team: string; away_team: string; match_date: string }): string {
  const home = m.home_team.toLowerCase().replace(/\s+/g, "-");
  const away = m.away_team.toLowerCase().replace(/\s+/g, "-");
  return `${home}-vs-${away}-${m.match_date}`;
}

interface Props {
  matches: MatchWithTeams[];
  teamName: string;
  teamMatchNames: string[]; // all names this team appears as in matches
  standingsSlot?: ReactNode;
}

/** Format ISO date string to "23 Mar" style */
function shortDate(iso: string): string {
  const d = new Date(iso);
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

type Result = "W" | "D" | "L" | null;

function getResult(
  match: MatchWithTeams,
  teamMatchNames: string[]
): Result {
  if (match.home_score === null || match.away_score === null) return null;

  const isHome = teamMatchNames.some((n) => n === match.home_team);
  const teamGoals = isHome ? match.home_score : match.away_score;
  const oppGoals = isHome ? match.away_score : match.home_score;

  if (teamGoals > oppGoals) return "W";
  if (teamGoals === oppGoals) return "D";
  return "L";
}

const resultColour: Record<string, string> = {
  W: "#4ADE80",
  D: "#FBBF24",
  L: "#F87171",
};

export function MatchList({ matches, teamName, teamMatchNames, standingsSlot }: Props) {
  // Split into played and upcoming
  const played = matches
    .filter((m) => m.home_score !== null && m.away_score !== null)
    .sort((a, b) => new Date(b.match_date).getTime() - new Date(a.match_date).getTime())
    .slice(0, 20);

  const upcoming = matches
    .filter((m) => m.home_score === null || m.away_score === null)
    .sort((a, b) => new Date(a.match_date).getTime() - new Date(b.match_date).getTime());

  return (
    <div>
      {/* Upcoming section */}
      {upcoming.length > 0 && (
        <div className="mb-6">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[2px] text-white/45 mb-[14px]">
            Upcoming
          </p>
          <div className="flex flex-col">
            {upcoming.map((m) => (
              <MatchRow key={m.lens_match_id} match={m} teamMatchNames={teamMatchNames} />
            ))}
          </div>
        </div>
      )}

      {/* Standings table */}
      {standingsSlot && <div className="mb-6">{standingsSlot}</div>}

      {/* Results section */}
      {played.length > 0 && (
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[2px] text-white/45 mb-[14px]">
            Results &middot; 2025/26
          </p>
          <div className="flex flex-col">
            {played.map((m) => (
              <MatchRow key={m.lens_match_id} match={m} teamMatchNames={teamMatchNames} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MatchRow({
  match,
  teamMatchNames,
}: {
  match: MatchWithTeams;
  teamMatchNames: string[];
}) {
  const result = getResult(match, teamMatchNames);
  const played = match.home_score !== null && match.away_score !== null;
  const href = played ? `/match/${matchSlug(match)}` : undefined;
  const homeName = displayTeamName(match.home_team);
  const awayName = displayTeamName(match.away_team);

  const inner = (
    <div className={`flex items-center gap-2 py-[8px] border-b border-white/[0.03] ${href ? "hover:bg-white/[0.02] transition-colors -mx-2 px-2 rounded-lg" : ""}`}>
      {/* Date */}
      <span className="font-mono text-[9px] text-white/20 w-[60px] shrink-0">
        {shortDate(match.match_date)}
      </span>

      {/* Home side */}
      <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end">
        {match.home_badge && (
          <img
            src={match.home_badge}
            alt={homeName}
            className="w-[20px] h-[20px] shrink-0 object-contain"
          />
        )}
        <span className="text-[10px] leading-[1.15] text-white/50 max-w-[110px] text-right line-clamp-2">
          {homeName}
        </span>
      </div>

      {/* Score */}
      <div className="w-[52px] text-center shrink-0">
        {played ? (
          <span className="font-mono font-bold text-[11px] text-white/70 whitespace-nowrap">
            {match.home_score} - {match.away_score}
          </span>
        ) : (
          <span className="font-mono text-[10px] text-white/20">vs</span>
        )}
      </div>

      {/* Away side */}
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        <span className="text-[10px] leading-[1.15] text-white/50 max-w-[110px] line-clamp-2">
          {awayName}
        </span>
        {match.away_badge && (
          <img
            src={match.away_badge}
            alt={awayName}
            className="w-[20px] h-[20px] shrink-0 object-contain"
          />
        )}
      </div>

      {/* Result indicator */}
      <div
        className="w-[6px] h-[6px] rounded-full shrink-0"
        style={{
          backgroundColor: result ? resultColour[result] : "rgba(255,255,255,0.1)",
        }}
      />
    </div>
  );

  if (href) {
    return <Link href={href} className="block">{inner}</Link>;
  }
  return inner;
}
