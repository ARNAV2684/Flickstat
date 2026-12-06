import type { MatchWithTeams, StandingsRow, TeamProfile } from "@/types/team";

/**
 * TEAM HEADER — derived numbers.
 *
 * Everything the header shows that is not already a column on the standings
 * row. Kept out of the component so the maths can be read (and corrected)
 * without wading through markup, the same split the player cards use between
 * their geometry file and their card.
 */

/** "1st", "2nd", "3rd", "4th" … */
export function ordinal(n: number): string {
  const rem = n % 100;
  if (rem >= 11 && rem <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

/** Signed, so "+4" reads as a surplus and "-7" as a deficit. */
export function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

export interface Last5Match {
  lensMatchId: string;
  /**
   * The match page's address. `/match/[slug]` is keyed on
   * `home-vs-away-date`, NOT on lens_match_id — linking by id 404s.
   */
  slug: string;
  /** W / D / L from THIS club's point of view. */
  result: "W" | "D" | "L";
  /** Always "<us> - <them>", whichever side the club actually played on. */
  score: string;
  opponent: string;
  opponentBadge: string | null;
  /** Null when the fixture is at a neutral venue or the side is unknown. */
  venue: "home" | "away" | null;
  date: string;
}

/** Who the header is about: the club's id, and every name it plays under. */
export interface TeamIdentity {
  lensTeamId: string;
  /** `team.match_names` — the canonical name plus every provider spelling. */
  matchNames: string[];
}

/**
 * Which side of `m` the club played on, or null if it is not in the match.
 *
 * BY ID, NOT BY NAME. This used to compare home_team / away_team against
 * `team.name`, but the two come from different providers: matches are
 * WhoScored's "Brighton", "Hull", "Celta Vigo"; teams.name is Transfermarkt's
 * "Brighton & Hove Albion", "Hull City", "Celta de Vigo". Every match was
 * filtered out, so those clubs' headers showed no form strip and zero clean
 * sheets. get_team_matches returns each side's lens_team_id since 0171.
 *
 * The name fallback is only for rows without ids: a cached RPC result from
 * before 0171, until the pipeline next revalidates the "team" tag. It uses
 * the full match_names list, not team.name, so it cannot reintroduce the bug.
 */
function sideOf(m: MatchWithTeams, team: TeamIdentity): "home" | "away" | null {
  if (m.home_lens_team_id || m.away_lens_team_id) {
    if (m.home_lens_team_id === team.lensTeamId) return "home";
    if (m.away_lens_team_id === team.lensTeamId) return "away";
    return null;
  }
  const norm = (s: string) => s.trim().toLowerCase();
  const names = new Set(team.matchNames.map(norm));
  if (names.has(norm(m.home_team))) return "home";
  if (names.has(norm(m.away_team))) return "away";
  return null;
}

/** The club's last five completed matches, oldest first. */
export function lastFive(matches: MatchWithTeams[], team: TeamIdentity): Last5Match[] {
  return matches
    .filter((m) => m.home_score !== null && m.away_score !== null)
    .map((m) => ({ m, side: sideOf(m, team) }))
    .filter((x): x is { m: MatchWithTeams; side: "home" | "away" } => x.side !== null)
    .sort((a, b) => a.m.match_date.localeCompare(b.m.match_date))
    .slice(-5)
    .map(({ m, side }) => {
      const atHome = side === "home";
      const ours = (atHome ? m.home_score : m.away_score) ?? 0;
      const theirs = (atHome ? m.away_score : m.home_score) ?? 0;
      const part = (s: string) => s.toLowerCase().replace(/\s+/g, "-");
      return {
        lensMatchId: m.lens_match_id,
        slug: `${part(m.home_team)}-vs-${part(m.away_team)}-${m.match_date.slice(0, 10)}`,
        result: ours > theirs ? "W" : ours < theirs ? "L" : "D",
        score: `${ours}-${theirs}`,
        opponent: atHome ? m.away_team : m.home_team,
        opponentBadge: atHome ? m.away_badge : m.home_badge,
        venue: atHome ? "home" : "away",
        date: m.match_date,
      } satisfies Last5Match;
    });
}

/** Matches where the opposition failed to score. */
export function cleanSheets(matches: MatchWithTeams[], team: TeamIdentity): number {
  return matches.filter((m) => {
    if (m.home_score === null || m.away_score === null) return false;
    const side = sideOf(m, team);
    if (side === "home") return m.away_score === 0;
    if (side === "away") return m.home_score === 0;
    return false;
  }).length;
}

export interface PositionContext {
  position: number;
  /** Clubs in this competition, so "2nd" can be read as "2nd of 20". */
  fieldSize: number;
  /** Points behind the leader. 0 when this club IS the leader. */
  pointsOffTop: number;
  /** Points clear of the club immediately below. Null for the bottom club. */
  pointsClearOfNext: number | null;
}

/**
 * Where this club sits, and by how much.
 *
 * THE POINT OF THIS BLOCK. The old header printed "2nd POSITION" and stopped,
 * which is a rank with no scale: second of twenty in a tight title race and
 * second of twenty miles adrift read identically. The player header never
 * does this — every number there arrives with a peer group attached ("Top 1%
 * of 49 forwards"). This is the team equivalent.
 */
export function positionContext(
  standings: StandingsRow[],
  position: number,
): PositionContext | null {
  if (standings.length === 0) return null;

  const table = [...standings].sort((a, b) => a.position - b.position);
  const me = table.find((r) => r.position === position);
  if (!me) return null;

  const leader = table[0];
  const below = table.find((r) => r.position === position + 1);

  return {
    position,
    fieldSize: table.length,
    pointsOffTop: Math.max(0, leader.points - me.points),
    pointsClearOfNext: below ? me.points - below.points : null,
  };
}

export interface HeaderStat {
  value: string;
  label: string;
  /** Rendered in the club colour. Reserved for the one headline number. */
  accent?: boolean;
}

/**
 * The tile strip.
 *
 * ORDER IS FOOTBALL ORDER, not table order. Points first because that is what
 * a league season is scored in, then points per game so a club that has
 * played a game fewer can still be compared, then the goal columns.
 *
 * WINS / DRAWS / LOSSES USED TO BE THREE OF THE FIVE TILES and points were
 * not shown at all. The record is one fact, so it now sits on a single line
 * under the position block, and the space it was wasting pays for per-game
 * and clean-sheet numbers instead.
 */
export function headerStats(
  standing: StandingsRow | undefined,
  team: TeamProfile,
  cs: number | null,
): HeaderStat[] {
  const played = standing?.played ?? team.played;
  const points = standing?.points ?? team.points;
  const gf = standing?.gf ?? team.goals_for;
  const ga = standing?.ga ?? team.goals_against;
  const gd = standing ? standing.gd : gf - ga;

  const stats: HeaderStat[] = [
    { value: String(points), label: "Points", accent: true },
    { value: played > 0 ? (points / played).toFixed(2) : "0.00", label: "Per game" },
    { value: String(gf), label: "Scored" },
    { value: String(ga), label: "Conceded" },
    { value: signed(gd), label: "Goal diff" },
  ];

  // Only when we actually have the fixtures to count them from. A zero here
  // would read as "never kept one", which is a different claim.
  if (cs !== null) stats.push({ value: String(cs), label: "Clean sheets" });

  return stats;
}
