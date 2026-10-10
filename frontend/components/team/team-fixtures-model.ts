import type {
  MatchWithTeams,
  StandingsRow,
  TeamFixtureDetail,
} from "@/types/team";

/**
 * FIXTURES — derived data.
 *
 * Kept out of the card for the same reason the player visuals keep their
 * geometry separate: the maths should be readable without wading through
 * markup, and it is the part most likely to be wrong.
 */

export type VenueFilter = "all" | "home" | "away";
export type ViewFilter = "all" | "results" | "upcoming";

export interface FixtureRow {
  lensMatchId: string;
  date: Date;
  /** Already resolved to this club's point of view. */
  isHome: boolean;
  played: boolean;
  competition: string | null;
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string | null;
  awayColour: string | null;
  homeScore: number | null;
  awayScore: number | null;
  /** W / D / L from this club's point of view. Null when unplayed. */
  result: "W" | "D" | "L" | null;
  /** Local kickoff time for an unplayed fixture, e.g. "21:00". */
  kickoff: string | null;
  detail: TeamFixtureDetail | null;
}

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Club-type words, which the providers disagree about.
 *
 * The fixture list calls them "Getafe" and "Athletic Bilbao"; the standings
 * RPC calls the same clubs "Getafe CF" and "Athletic Bilbao". Comparing the
 * raw strings therefore misses, which is how the next-match line silently
 * disappeared for half the fixtures. Stripping these and then allowing a
 * prefix match closes it.
 */
/* Word boundaries are load-bearing: without them "ac" eats the middle of
   Racing and "de" the middle of Santander. */
const CLUB_WORDS = /\b(fc|afc|cf|cd|sd|ud|ca|ac|rcd|rc|club|de|balompie|balompié)\b/g;

const bare = (s: string) =>
  norm(s).replace(CLUB_WORDS, " ").replace(/\s+/g, " ").trim();

/**
 * The standings row for a club named by a provider string.
 *
 * Exact first, then the stripped forms, then a prefix either way with at
 * least four characters to match on, which is long enough that no two clubs
 * in a division collide but short enough to join "Getafe" to "Getafe CF".
 * Returns undefined rather than guessing when nothing is close.
 */
export function findStanding(
  standings: StandingsRow[],
  name: string,
): StandingsRow | undefined {
  const exact = standings.find((r) => norm(r.team_name) === norm(name));
  if (exact) return exact;

  const want = bare(name);
  if (want.length < 3) return undefined;

  const stripped = standings.find((r) => bare(r.team_name) === want);
  if (stripped) return stripped;

  return standings.find((r) => {
    const have = bare(r.team_name);
    const shorter = have.length < want.length ? have : want;
    if (shorter.length < 4) return false;
    return have.startsWith(want) || want.startsWith(have);
  });
}

/**
 * Shape the raw fixtures into rows, oldest first.
 *
 * SIDE IS DECIDED BY NAME because MatchWithTeams carries team names, not ids.
 * `teamMatchNames` is every name this club appears under across providers,
 * which the page already computes for the old list; matching on the canonical
 * name alone misses clubs whose provider name differs.
 */
export function buildRows(
  matches: MatchWithTeams[],
  teamMatchNames: string[],
  details: TeamFixtureDetail[],
): FixtureRow[] {
  const mine = new Set(teamMatchNames.map(norm));
  const byMatch = new Map(details.map((d) => [d.lens_match_id, d]));

  return matches
    .filter((m) => mine.has(norm(m.home_team)) || mine.has(norm(m.away_team)))
    .map((m) => {
      const isHome = mine.has(norm(m.home_team));
      const played = m.home_score !== null && m.away_score !== null;
      const ours = (isHome ? m.home_score : m.away_score) ?? 0;
      const theirs = (isHome ? m.away_score : m.home_score) ?? 0;

      return {
        lensMatchId: m.lens_match_id,
        date: new Date(`${m.match_date}T12:00:00`),
        isHome,
        played,
        competition: m.competition,
        homeTeam: m.home_team,
        awayTeam: m.away_team,
        homeBadge: m.home_badge,
        awayBadge: m.away_badge,
        homeColour: m.home_colour,
        awayColour: m.away_colour,
        homeScore: m.home_score,
        awayScore: m.away_score,
        result: played ? (ours > theirs ? "W" : ours < theirs ? "L" : "D") : null,
        kickoff: played ? null : kickoffLabel(m.kickoff_utc),
        detail: byMatch.get(m.lens_match_id) ?? null,
      } satisfies FixtureRow;
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

/**
 * Kickoff as a local HH:MM, or null.
 *
 * Null rather than a guess when the column is empty: the 2025/26
 * back-catalogue predates `kickoff_utc`, and inventing "15:00" for those would
 * be inventing a fact. The row shows the date alone in that case.
 */
function kickoffLabel(kickoffUtc: string | null): string | null {
  if (!kickoffUtc) return null;
  const d = new Date(kickoffUtc);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function applyFilters(
  rows: FixtureRow[],
  venue: VenueFilter,
  view: ViewFilter,
): FixtureRow[] {
  return rows.filter((r) => {
    if (venue === "home" && !r.isHome) return false;
    if (venue === "away" && r.isHome) return false;
    if (view === "results" && !r.played) return false;
    if (view === "upcoming" && r.played) return false;
    return true;
  });
}

export interface MonthGroup {
  key: string;
  label: string;
  /** "3W of 4", or empty when the month has no played matches yet. */
  record: string;
  rows: FixtureRow[];
}

/** Group into months, each labelled with how the month actually went. */
export function groupByMonth(rows: FixtureRow[]): MonthGroup[] {
  const out: MonthGroup[] = [];

  for (const row of rows) {
    const key = `${row.date.getFullYear()}-${row.date.getMonth()}`;
    let group = out.find((g) => g.key === key);
    if (!group) {
      group = {
        key,
        label: row.date.toLocaleDateString("en-GB", { month: "long" }),
        record: "",
        rows: [],
      };
      out.push(group);
    }
    group.rows.push(row);
  }

  for (const g of out) {
    const played = g.rows.filter((r) => r.played);
    const wins = played.filter((r) => r.result === "W").length;
    g.record = played.length ? `${wins}W of ${played.length}` : "";
  }

  return out;
}

export interface HeaderStats {
  wins: number;
  draws: number;
  losses: number;
  scored: number;
  conceded: number;
}

export function headerStats(rows: FixtureRow[]): HeaderStats {
  const played = rows.filter((r) => r.played);
  const w = played.filter((r) => r.result === "W").length;
  const d = played.filter((r) => r.result === "D").length;
  const l = played.filter((r) => r.result === "L").length;

  let scored = 0;
  let conceded = 0;
  for (const r of played) {
    scored += (r.isHome ? r.homeScore : r.awayScore) ?? 0;
    conceded += (r.isHome ? r.awayScore : r.homeScore) ?? 0;
  }

  return { wins: w, draws: d, losses: l, scored, conceded };
}

function ordinal(n: number): string {
  const rem = n % 100;
  if (rem >= 11 && rem <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

/**
 * The line under the next fixture.
 *
 * ONLY ARITHMETIC THE TABLE CAN PROVE. The design's example was editorial
 * ("El Clásico · level on 19 points at the top"), and writing that
 * automatically would mean inventing colour. This states positions and the
 * points gap, nothing else, and returns null the moment it cannot: a cup
 * opponent, a club missing from the scoped table, or a table we do not have.
 * A missing line is better than a confident wrong one.
 */
export function nextMatchNote(
  standings: StandingsRow[],
  myTeamNames: string[],
  opponentName: string,
): string | null {
  if (standings.length === 0) return null;

  const me =
    standings.find((r) => myTeamNames.some((n) => norm(n) === norm(r.team_name))) ??
    myTeamNames.reduce<StandingsRow | undefined>(
      (found, n) => found ?? findStanding(standings, n),
      undefined,
    );
  const them = findStanding(standings, opponentName);
  if (!me || !them) return null;

  const places = `${ordinal(me.position)} v ${ordinal(them.position)}`;
  const gap = Math.abs(me.points - them.points);

  if (me.points === them.points) return `${places} · level on ${me.points} points`;
  const direction = me.points > them.points ? "ahead" : "behind";
  return `${places} · ${gap} ${gap === 1 ? "point" : "points"} ${direction}`;
}

/** Two-letter fallback when a club has no crest on file. */
export function initials(name: string): string {
  const cleaned = name.replace(/^(FC|AFC|CF|RCD|UD|CA|AC)\s+/i, "").trim();
  return cleaned.slice(0, 2).toUpperCase();
}

/**
 * The match page's address.
 *
 * `/match/[slug]` is keyed on `home-vs-away-date`, NOT on lens_match_id. The
 * same construction as the old fixtures list used; linking by id 404s.
 */
export function matchSlug(row: {
  homeTeam: string;
  awayTeam: string;
  date: Date;
}): string {
  const part = (s: string) => s.toLowerCase().replace(/\s+/g, "-");
  const iso = row.date.toISOString().slice(0, 10);
  return `${part(row.homeTeam)}-vs-${part(row.awayTeam)}-${iso}`;
}
