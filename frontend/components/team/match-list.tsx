"use client";
import { useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import type { MatchWithTeams } from "@/types/team";
import { displayTeamName } from "@/lib/utils/team-name";
import { KickoffStamp } from "@/components/ui/local-time";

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
  timelineLabel?: string;
}

/* "23 Mar" formatting now lives in <KickoffStamp variant="short">, which
   derives the date and the kickoff from the same instant. A separate UTC date
   helper alongside a localised time is exactly what let the two disagree. */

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

export function MatchList({ matches, teamName, teamMatchNames, timelineLabel }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Sort ALL matches chronologically
  const allMatches = [...matches].sort(
    (a, b) => new Date(a.match_date).getTime() - new Date(b.match_date).getTime()
  );

  // Identify the focus index: the last played match (home_score !== null)
  const lastPlayedIndex = [...allMatches].reverse().findIndex(m => m.home_score !== null);
  const focusIndex = lastPlayedIndex !== -1 ? allMatches.length - 1 - lastPlayedIndex : 0;

  // Use IntersectionObserver to scroll when the component becomes visible
  // This handles the case where the "Fixtures" tab is not active on initial mount
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && scrollRef.current) {
        scrollRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
        // We only want to scroll once when it first becomes visible
        observer.disconnect();
      }
    }, { threshold: 0.1 });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, [focusIndex]);

  return (
    <div ref={containerRef} className="space-y-1">
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[2px] text-text-primary/45 mb-4">
        {timelineLabel ?? "Premier League · 2025/26 Timeline"}
      </p>

      <div className="flex flex-col relative">
        {allMatches.map((m, idx) => {
          const isFocus = idx === focusIndex;
          const isUpcoming = m.home_score === null;

          return (
            <div key={m.lens_match_id}>
              {/* If this is the focus match (last played), we add the ref here */}
              <div ref={isFocus ? scrollRef : null} className="relative">
                <MatchRow 
                  match={m} 
                  teamMatchNames={teamMatchNames} 
                />
                
                {/* Visual indicator for the "current" point in the season */}
                {isFocus && (
                  <div className="absolute -left-3 top-[10%] bottom-[10%] w-[3px] bg-orange-300 dark:bg-orange-500/80 rounded-full shadow-[0_0_12px_rgba(var(--accent-rgb),0.5)] transition-all z-10" />
                )}
              </div>
              
              {/* Label if this is the transition to upcoming */}
              {isFocus && !isUpcoming && idx < allMatches.length - 1 && (
                <div className="py-4 flex items-center gap-4 opacity-50">
                  <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-text-primary/5 to-transparent" />
                  <span className="font-mono text-[9px] font-black text-text-primary/20 tracking-[4px] uppercase">
                    Upcoming Fixtures
                  </span>
                  <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-text-primary/5 to-transparent" />
                </div>
              )}
            </div>
          );
        })}
      </div>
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
    <div className={`flex items-center gap-2 py-[10px] border-b border-text-primary/[0.03] relative ${href ? "hover:bg-text-primary/[0.02] transition-colors -mx-2 px-2 rounded-lg" : ""}`}>
      {/* Date, with the kickoff beneath it.

          Stacked rather than inline because the cell is a fixed 60px and
          "29 Aug 20:00" does not fit. Row height is set by the 20px badges,
          not this cell, so a row that gains a second line does not stand out
          from the 2025/26 rows that have no kickoff recorded. */}
      <span className="font-mono text-[9px] text-text-primary/20 w-[60px] shrink-0 flex flex-col leading-[1.15]">
        <KickoffStamp
          matchDate={match.match_date}
          kickoffUtc={match.kickoff_utc}
          variant="short"
          timeClassName="block text-text-primary/35"
        />
      </span>

      {/* Home side — name outward, crest inward against the score.
          The crest used to lead, so its position moved with the length of
          the name beside it: "Wolverhampton Wanderers" pushed it far from
          the score, "Leeds" left it stranded near the middle, and the
          column of crests down a fixture list never lined up. Mirroring the
          two sides around the score — the layout /matches already uses —
          pins both crests to a fixed distance from the centre and lets the
          names grow outward instead. */}
      <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end">
        <span className="text-[10px] leading-[1.15] text-text-primary/50 max-w-[110px] text-right line-clamp-2">
          {homeName}
        </span>
        {match.home_badge && (
          <Image
            src={match.home_badge}
            alt={homeName}
            width={20}
            height={20}
            className="w-[20px] h-[20px] shrink-0 object-contain"
          />
        )}
      </div>

      {/* Score */}
      <div className="w-[52px] text-center shrink-0">
        {played ? (
          <span className="font-mono font-bold text-[11px] text-text-primary/70 whitespace-nowrap">
            {match.home_score} - {match.away_score}
          </span>
        ) : (
          <span className="font-mono text-[10px] text-text-primary/20">vs</span>
        )}
      </div>

      {/* Away side — mirrored: crest inward, name outward. */}
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        {match.away_badge && (
          <Image
            src={match.away_badge}
            alt={awayName}
            width={20}
            height={20}
            className="w-[20px] h-[20px] shrink-0 object-contain"
          />
        )}
        <span className="text-[10px] leading-[1.15] text-text-primary/50 max-w-[110px] line-clamp-2">
          {awayName}
        </span>
      </div>

      {/* Result indicator */}
      <div
        className="w-[6px] h-[6px] rounded-full shrink-0"
        style={{
          backgroundColor: result ? resultColour[result] : "rgba(var(--fs-ink-rgb),0.1)",
        }}
      />
    </div>
  );

  if (href) {
    return <Link href={href} className="block">{inner}</Link>;
  }
  return inner;
}
