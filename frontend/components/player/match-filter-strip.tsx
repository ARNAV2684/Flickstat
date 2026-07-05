"use client";

/* ─── Types ─── */
export interface MatchOption {
  /** Unique key: "home_team|away_team|match_date" */
  key: string;
  homeTeam: string;
  awayTeam: string;
  matchDate: string;
  opponent: string;
  opponentShort: string;
  venue: "H" | "A";
  dateLabel: string;
  badgeUrl: string | null;
}

/** "all" or a match key */
export type MatchSelection = "all" | string;

/* ─── Short name mapping for common long team names ─── */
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

/* ─── Nickname → canonical name mapping for badge matching ─── */
const TEAM_ALIASES: Record<string, string> = {
  "Wolves": "Wolverhampton Wanderers",
  "Spurs": "Tottenham Hotspur",
  "Brighton": "Brighton & Hove Albion",
  "Bournemouth": "AFC Bournemouth",
  "Newcastle": "Newcastle United",
  "West Ham": "West Ham United",
  "Nottingham Forest": "Nottingham Forest",
  "Leicester": "Leicester City",
  "Ipswich": "Ipswich Town",
  "Leeds": "Leeds United",
  "Sunderland": "Sunderland AFC",
  "Burnley": "Burnley FC",
  "Liverpool": "Liverpool FC",
  "Chelsea": "Chelsea FC",
  "Brentford": "Brentford FC",
  "Everton": "Everton FC",
  "Fulham": "Fulham FC",
};

function getShortName(name: string): string {
  return SHORT_NAMES[name] ?? name;
}

/* ─── Helpers ─── */

/** Minimal team info for badge matching */
export interface TeamBadge {
  name: string;
  normalized_name: string;
  badge_url: string | null;
}

/** Build a sorted list of unique matches from event data that has home_team / away_team / match_date */
export function extractMatches<
  T extends { home_team: string; away_team: string; match_date: string },
>(events: T[], playerTeamName: string | null, teams: TeamBadge[]): MatchOption[] {
  const seen = new Set<string>();
  const matches: MatchOption[] = [];

  for (const e of events) {
    const key = `${e.home_team}|${e.away_team}|${e.match_date}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const isHome = playerTeamName
      ? e.home_team === playerTeamName ||
        e.home_team.includes(playerTeamName) ||
        playerTeamName.includes(e.home_team)
      : true;

    const opponent = isHome ? e.away_team : e.home_team;
    const venue: "H" | "A" = isHome ? "H" : "A";

    const d = new Date(e.match_date + "T00:00:00");
    const day = d.getDate();
    const month = d.toLocaleString("en-GB", { month: "short" });
    const dateLabel = `${day} ${month}`;

    // Find badge for the opponent (try direct match, then alias, then fuzzy)
    const alias = TEAM_ALIASES[opponent];
    const team = teams.find(
      (t) =>
        t.name === opponent ||
        (alias && t.name === alias) ||
        t.normalized_name === opponent.toLowerCase().replace(/\s+/g, "-") ||
        t.name.includes(opponent) ||
        opponent.includes(t.name),
    );

    matches.push({
      key,
      homeTeam: e.home_team,
      awayTeam: e.away_team,
      matchDate: e.match_date,
      opponent,
      opponentShort: getShortName(opponent),
      venue,
      dateLabel,
      badgeUrl: team?.badge_url ?? null,
    });
  }

  // Sort by date (most recent first)
  matches.sort(
    (a, b) => new Date(b.matchDate).getTime() - new Date(a.matchDate).getTime(),
  );

  return matches;
}

/** Filter events by the selected match */
export function filterByMatch<
  T extends { home_team: string; away_team: string; match_date: string },
>(events: T[], selection: MatchSelection): T[] {
  if (selection === "all") return events;
  return events.filter(
    (e) => `${e.home_team}|${e.away_team}|${e.match_date}` === selection,
  );
}

/* ─── Component ─── */
interface MatchFilterStripProps {
  matches: MatchOption[];
  selected: MatchSelection;
  onChange: (next: MatchSelection) => void;
  /** WC fixtures are neutral single-legs — hide the (H)/(A) venue tag. */
  neutralVenue?: boolean;
}

export function MatchFilterStrip({
  matches,
  selected,
  onChange,
  neutralVenue = false,
}: MatchFilterStripProps) {
  if (matches.length <= 1) return null;

  return (
    <div className="mt-3">
      <p className="text-text-primary/20 text-[9px] uppercase tracking-wider mb-1.5 px-0.5">
        Tap to view a single match
      </p>
      <div className="flex gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
        {/* ALL pill */}
        <button
          onClick={() => onChange("all")}
          className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-semibold border transition-all ${
            selected === "all"
              ? "bg-text-primary/[0.07] border-text-primary/[0.14] text-text-primary/65"
              : "bg-transparent border-text-primary/[0.06] text-text-primary/25 hover:text-text-primary/40"
          }`}
        >
          All matches
        </button>

        {/* Per-match pills */}
        {matches.map((m) => {
          const isActive = selected === m.key;
          return (
            <button
              key={m.key}
              onClick={() => onChange(isActive ? "all" : m.key)}
              className={`shrink-0 inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full text-[10px] font-semibold border transition-all ${
                isActive
                  ? "bg-text-primary/[0.07] border-text-primary/[0.14] text-text-primary/65"
                  : "bg-transparent border-text-primary/[0.06] text-text-primary/25 hover:text-text-primary/40"
              }`}
            >
              {/* Team badge */}
              {m.badgeUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={m.badgeUrl}
                  alt={m.opponent}
                  width={18}
                  height={18}
                  // crossOrigin so html-to-image can serialize the
                  // match-filter badges into the shared PNG. Supabase
                  // Storage URL sends CORS; without this attribute the
                  // canvas becomes tainted and badges vanish from the
                  // export for player shot map / pass map / defensive.
                  crossOrigin="anonymous"
                  className="object-contain shrink-0"
                />
              ) : (
                <span className="w-[18px] h-[18px] rounded-full bg-text-primary/10 flex items-center justify-center text-[8px] text-text-primary/40 shrink-0">
                  {m.opponent.charAt(0)}
                </span>
              )}
              {/* Opponent short name + date */}
              <span className="flex flex-col items-start leading-tight">
                <span className="whitespace-nowrap">
                  {m.opponentShort}
                  {!neutralVenue && (
                    <span className="text-text-primary/20 font-normal ml-1">({m.venue})</span>
                  )}
                </span>
                <span className="text-[7px] text-text-primary/15 font-normal">{m.dateLabel}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
