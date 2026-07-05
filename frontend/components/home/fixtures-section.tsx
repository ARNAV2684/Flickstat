import Image from "next/image";
import Link from "next/link";
import type { MatchWithTeams } from "@/types/team";

function formatDate(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

function matchSlug(m: MatchWithTeams): string {
  const home = m.home_team.toLowerCase().replace(/\s+/g, "-");
  const away = m.away_team.toLowerCase().replace(/\s+/g, "-");
  return `${home}-vs-${away}-${m.match_date}`;
}

/* ── Short display names ──
 * Long team names ("Manchester City", "Nottingham Forest") truncate on
 * narrow mobile rows, especially for the home column (squeezed between
 * the date and the score/vs column). Full names stay in the URL slug —
 * these are only for display in the row. */
const SHORT_NAMES: Record<string, string> = {
  "Manchester United": "Man Utd",
  "Manchester City": "Man City",
  "Wolverhampton Wanderers": "Wolves",
  "Tottenham Hotspur": "Spurs",
  "Newcastle United": "Newcastle",
  "Nottingham Forest": "Nott'm Forest",
  "Brighton and Hove Albion": "Brighton",
  "Brighton & Hove Albion": "Brighton",
  "West Ham United": "West Ham",
  "Leicester City": "Leicester",
  "Ipswich Town": "Ipswich",
  "Crystal Palace": "C. Palace",
  "AFC Bournemouth": "Bournemouth",
  "Aston Villa": "A. Villa",
  "Liverpool FC": "Liverpool",
  "Chelsea FC": "Chelsea",
  "Brentford FC": "Brentford",
  "Everton FC": "Everton",
  "Fulham FC": "Fulham",
  "Sunderland AFC": "Sunderland",
  "Burnley FC": "Burnley",
  "Leeds United": "Leeds",
};

function shortName(name: string): string {
  return SHORT_NAMES[name] ?? name;
}

/* ── Upcoming fixture row ── */
function UpcomingRow({ match }: { match: MatchWithTeams }) {
  return (
    <Link href={`/match/${matchSlug(match)}`} className="block">
      <div className="flex items-center gap-3 py-2.5 px-3 rounded-xl hover:bg-text-primary/[0.02] transition-colors">
        {/* Date */}
        <span className="font-mono text-[10px] text-text-primary/20 w-[56px] shrink-0 whitespace-nowrap">{formatDate(match.match_date)}</span>

        {/* Home */}
        <div className="flex-1 flex items-center justify-end gap-1.5 min-w-0">
          <span className="text-[11px] font-semibold text-text-primary/70 truncate">{shortName(match.home_team)}</span>
          {match.home_badge ? (
            <Image src={match.home_badge} alt="" width={20} height={20} className="object-contain shrink-0" />
          ) : (
            <div className="w-5 h-5 rounded-full shrink-0" style={{ background: match.home_colour ?? "#333" }} />
          )}
        </div>

        {/* VS — same width as the score cell in ResultRow so Upcoming and
            Recent Results share a vertical axis down the middle column */}
        <div className="font-mono text-[13px] font-black text-text-primary/30 w-[52px] text-center shrink-0 tracking-wider uppercase whitespace-nowrap">
          vs
        </div>

        {/* Away */}
        <div className="flex-1 flex items-center gap-1.5 min-w-0">
          {match.away_badge ? (
            <Image src={match.away_badge} alt="" width={20} height={20} className="object-contain shrink-0" />
          ) : (
            <div className="w-5 h-5 rounded-full shrink-0" style={{ background: match.away_colour ?? "#333" }} />
          )}
          <span className="text-[11px] font-semibold text-text-primary/70 truncate">{shortName(match.away_team)}</span>
        </div>
      </div>
    </Link>
  );
}

/* ── Result row ── */
function ResultRow({ match }: { match: MatchWithTeams }) {
  const homeWin = (match.home_score ?? 0) > (match.away_score ?? 0);
  const awayWin = (match.away_score ?? 0) > (match.home_score ?? 0);

  return (
    <Link href={`/match/${matchSlug(match)}`} className="block">
      <div className="flex items-center gap-3 py-2.5 px-3 rounded-xl hover:bg-text-primary/[0.02] transition-colors">
        {/* Date */}
        <span className="font-mono text-[10px] text-text-primary/20 w-[56px] shrink-0 whitespace-nowrap">{formatDate(match.match_date)}</span>

        {/* Home */}
        <div className="flex-1 flex items-center justify-end gap-1.5 min-w-0">
          <span className={`text-[11px] font-semibold truncate ${homeWin ? "text-text-primary/70" : "text-text-primary/35"}`}>
            {shortName(match.home_team)}
          </span>
          {match.home_badge ? (
            <Image src={match.home_badge} alt="" width={20} height={20} className="object-contain shrink-0" />
          ) : (
            <div className="w-5 h-5 rounded-full shrink-0" style={{ background: match.home_colour ?? "#333" }} />
          )}
        </div>

        {/* Score */}
        <div className="font-mono text-[13px] font-black text-text-primary/60 w-[52px] text-center shrink-0 tracking-wider whitespace-nowrap">
          {match.home_score} - {match.away_score}
        </div>

        {/* Away */}
        <div className="flex-1 flex items-center gap-1.5 min-w-0">
          {match.away_badge ? (
            <Image src={match.away_badge} alt="" width={20} height={20} className="object-contain shrink-0" />
          ) : (
            <div className="w-5 h-5 rounded-full shrink-0" style={{ background: match.away_colour ?? "#333" }} />
          )}
          <span className={`text-[11px] font-semibold truncate ${awayWin ? "text-text-primary/70" : "text-text-primary/35"}`}>
            {shortName(match.away_team)}
          </span>
        </div>
      </div>
    </Link>
  );
}

/* ── Section wrapper ── */
interface Props {
  upcoming: MatchWithTeams[];
  results: MatchWithTeams[];
}

export function FixturesSection({ upcoming, results }: Props) {
  return (
    <div className="space-y-5">
      {/* Upcoming */}
      {upcoming.length > 0 && (
        <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative">
          <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />
          <div className="px-4 pt-4 pb-1 relative">
            <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25 mb-0.5">Upcoming Fixtures</p>
          </div>
          <div className="px-1 pb-2 relative">
            {upcoming.map((m, i) => (
              <UpcomingRow key={i} match={m} />
            ))}
          </div>
          <div className="h-[1px] bg-gradient-to-r from-transparent via-text-primary/[0.04] to-transparent" />
        </div>
      )}

      {/* Recent Results */}
      {results.length > 0 && (
        <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative">
          <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />
          <div className="px-4 pt-4 pb-1 relative">
            <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25 mb-0.5">Recent Results</p>
          </div>
          <div className="px-1 pb-2 relative">
            {results.map((m, i) => (
              <ResultRow key={i} match={m} />
            ))}
          </div>
          <div className="h-[1px] bg-gradient-to-r from-transparent via-text-primary/[0.04] to-transparent" />
        </div>
      )}
    </div>
  );
}
