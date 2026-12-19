import Image from "next/image";
import Link from "next/link";
import type { MatchResultCard } from "@/types/feed";

/** Build match page slug from match data */
function matchSlug(match: { home_team: string; away_team: string; match_date: string }): string {
  const home = match.home_team.toLowerCase().replace(/\s+/g, "-");
  const away = match.away_team.toLowerCase().replace(/\s+/g, "-");
  return `${home}-vs-${away}-${match.match_date}`;
}

export function MatchResult({ card }: { card: MatchResultCard }) {
  const { match, homeBadge, awayBadge, homeSlug, awaySlug } = card;
  const homeWin =
    match.home_score != null &&
    match.away_score != null &&
    match.home_score > match.away_score;
  const awayWin =
    match.home_score != null &&
    match.away_score != null &&
    match.away_score > match.home_score;
  const mSlug = matchSlug(match);

  return (
    <div className="bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] p-4 border border-text-primary/[0.06]">
      <p className="text-text-muted text-eyebrow mb-2">
        {new Date(match.match_date).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
        })}
      </p>
      <div className="flex items-center justify-between gap-3">
        {/* Home */}
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {homeSlug ? (
            <Link href={`/team/${homeSlug}`} className="flex items-center gap-2 min-w-0 group">
              {homeBadge && <Image src={homeBadge} alt="" width={24} height={24} className="shrink-0" />}
              <span
                className={`truncate group-hover:text-orange-500 transition-colors ${homeWin ? "text-label-medium text-text-primary" : "text-body-medium text-text-secondary"}`}
              >
                {match.home_team}
              </span>
            </Link>
          ) : (
            <>
              {homeBadge && <Image src={homeBadge} alt="" width={24} height={24} className="shrink-0" />}
              <span className={`truncate ${homeWin ? "text-label-medium text-text-primary" : "text-body-medium text-text-secondary"}`}>
                {match.home_team}
              </span>
            </>
          )}
        </div>

        {/* Score — links to match page */}
        <Link
          href={`/match/${mSlug}`}
          className="flex items-center gap-1 px-3 py-1 rounded-[var(--radius-badge)] bg-bg-elevated dark:bg-greys-700 hover:bg-text-primary/[0.06] dark:hover:bg-text-primary/[0.06] transition-colors"
        >
          <span className="text-stat-small text-text-primary">
            {match.home_score}
          </span>
          <span className="text-text-muted text-body-small">-</span>
          <span className="text-stat-small text-text-primary">
            {match.away_score}
          </span>
        </Link>

        {/* Away */}
        <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
          {awaySlug ? (
            <Link href={`/team/${awaySlug}`} className="flex items-center gap-2 min-w-0 justify-end group">
              <span
                className={`truncate group-hover:text-orange-500 transition-colors ${awayWin ? "text-label-medium text-text-primary" : "text-body-medium text-text-secondary"}`}
              >
                {match.away_team}
              </span>
              {awayBadge && <Image src={awayBadge} alt="" width={24} height={24} className="shrink-0" />}
            </Link>
          ) : (
            <>
              <span className={`truncate ${awayWin ? "text-label-medium text-text-primary" : "text-body-medium text-text-secondary"}`}>
                {match.away_team}
              </span>
              {awayBadge && <Image src={awayBadge} alt="" width={24} height={24} className="shrink-0" />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
