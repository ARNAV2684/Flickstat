import type {
  LeagueRace,
  RaceTeam,
  StandingsRow,
  TeamTrajectoryPoint,
} from "@/types/team";
import { nextMatchNote } from "./team-fixtures-model";
import type { FixtureRow } from "./team-fixtures-model";

/**
 * SEASON TRAJECTORY — derived data.
 *
 * Same split as the fixtures and standings tabs: the arithmetic lives here,
 * away from the markup, because it is the part most likely to be wrong.
 *
 * GAME NUMBER, NEVER GAMEWEEK. Everything below counts this club's own
 * matches in date order. After a postponement that is not the competition
 * matchday, so the card says "after 7 games" and never "GW7". The positions
 * themselves are computed on the real date in SQL, so they stay correct
 * either way; it is only a matchday LABEL that would be a lie.
 */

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

export const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/* ── The card strip ───────────────────────────────────────────────────── */

export interface PlayedCard {
  kind: "played";
  key: string;
  gameNo: number;
  date: Date;
  opponent: string;
  opponentBadge: string | null;
  isHome: boolean;
  score: string;
  result: "W" | "D" | "L";
  position: number;
  /** Position movement against the previous game. Null for the first. */
  moved: "up" | "down" | "level" | null;
  href: string;
}

export interface UpcomingCard {
  kind: "upcoming";
  key: string;
  gameNo: number;
  date: Date;
  opponent: string;
  opponentBadge: string | null;
  isHome: boolean;
  kickoff: string | null;
  href: string;
}

export type Card = PlayedCard | UpcomingCard;

/**
 * Played games, then the next few fixtures.
 *
 * The design wrote a sentence under each card ("Ground out at El Sadar").
 * There is no such column in our data and no way to derive one, so the cards
 * carry facts only: the score, the opponent, where it was played, and the
 * position it left the club in.
 */
export function buildCards(
  points: TeamTrajectoryPoint[],
  upcoming: FixtureRow[],
  slugOf: (row: FixtureRow) => string,
): Card[] {
  const played: Card[] = points.map((p, i) => {
    const prev = i > 0 ? points[i - 1].position : null;
    return {
      kind: "played",
      key: p.lens_match_id,
      gameNo: p.gameweek,
      date: new Date(`${p.match_date}T12:00:00`),
      opponent: p.opponent,
      opponentBadge: p.opponent_badge,
      isHome: p.is_home,
      score: `${p.goals_for}-${p.goals_against}`,
      result: p.result,
      position: p.position,
      moved:
        prev === null
          ? null
          : p.position < prev
            ? "up"
            : p.position > prev
              ? "down"
              : "level",
      href: `/match/${p.match_slug}`,
    } satisfies PlayedCard;
  });

  const nextGame = points.length;
  const ahead: Card[] = upcoming.map((row, i) => ({
    kind: "upcoming",
    key: row.lensMatchId,
    gameNo: nextGame + i + 1,
    date: row.date,
    opponent: row.isHome ? row.awayTeam : row.homeTeam,
    opponentBadge: row.isHome ? row.awayBadge : row.homeBadge,
    isHome: row.isHome,
    kickoff: row.kickoff,
    href: `/match/${slugOf(row)}`,
  }));

  return [...played, ...ahead];
}

/* ── The sentence ─────────────────────────────────────────────────────── */

/**
 * The line above the chart, or nothing.
 *
 * ONLY WHAT THE TABLE PROVES. The design's example read "Top since Gameweek
 * 2, still unbeaten", which is editorial in tone but happens to be two facts.
 * Both halves here are counted off the trajectory, and when neither clears
 * its bar the sentence is simply absent. A missing line is better than a
 * confident wrong one, and better than a bland one.
 */
export function headline(points: TeamTrajectoryPoint[]): string | null {
  if (points.length < 3) return null;

  const parts: string[] = [];
  const last = points[points.length - 1];

  // How long the club has held its current position.
  let since = last.gameweek;
  for (let i = points.length - 2; i >= 0; i--) {
    if (points[i].position !== last.position) break;
    since = points[i].gameweek;
  }
  if (since < last.gameweek) {
    parts.push(
      last.position === 1
        ? `Top since game ${since}`
        : `${ordinal(last.position)} since game ${since}`,
    );
  }

  // The run it is on. One clause only, strongest first.
  let unbeaten = 0;
  let wins = 0;
  let losses = 0;
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i].result === "L") break;
    unbeaten++;
  }
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i].result !== "W") break;
    wins++;
  }
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i].result !== "L") break;
    losses++;
  }

  if (unbeaten === points.length) parts.push("unbeaten all season");
  else if (wins >= 3) parts.push(`${wins} straight wins`);
  else if (unbeaten >= 4) parts.push(`${unbeaten} games unbeaten`);
  else if (losses >= 3) parts.push(`${losses} straight defeats`);

  if (parts.length === 0) return null;

  const sentence = parts.join(", ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/* ── Header numbers and chips ─────────────────────────────────────────── */

/**
 * Matches in a season, from the size of the table.
 *
 * Twenty clubs play each other twice: 38. Derived rather than hardcoded,
 * because the same component has to serve whatever division it is handed,
 * and null when there is no table to derive it from.
 */
export function seasonLength(standings: StandingsRow[]): number | null {
  if (standings.length < 2) return null;
  return (standings.length - 1) * 2;
}

/**
 * Where the current rate finishes.
 *
 * The design damped this by 0.9, which is an invented number dressed up as a
 * forecast. This is the arithmetic and nothing else, which is why the card
 * labels it "at this rate" rather than calling it a projection.
 */
export function atThisRate(
  points: TeamTrajectoryPoint[],
  total: number | null,
): number | null {
  if (!total || points.length === 0) return null;
  const last = points[points.length - 1];
  if (last.gameweek === 0) return null;
  return Math.round((last.points / last.gameweek) * total);
}

export function chips(
  points: TeamTrajectoryPoint[],
  standings: StandingsRow[],
  teamMatchNames: string[],
  nextOpponent: string | null,
): string[] {
  if (points.length === 0) return [];
  const last = points[points.length - 1];

  const out = [
    `${last.won}W ${last.drawn}D ${last.lost}L`,
    `${last.points} of ${last.gameweek * 3} points`,
    `${signed(last.gd)} goal difference`,
  ];

  const note = nextOpponent
    ? nextMatchNote(standings, teamMatchNames, nextOpponent)
    : null;
  if (note) out.push(note);

  return out;
}

/* ── Chart series ─────────────────────────────────────────────────────── */

export interface Series {
  id: string;
  name: string;
  badge: string | null;
  colour: string | null;
  isFocus: boolean;
  /** [gameNo, value] pairs. */
  points: [number, number][];
  /** The value at the club's last game, for the end label. */
  last: number;
}

export type ChartView = "race" | "pace";

/** Position lines (race) or cumulative points lines (pace), one per club. */
export function series(race: LeagueRace, view: ChartView): Series[] {
  return race.teams
    .filter((t) => t.series && t.series.length > 0)
    .map((t: RaceTeam) => {
      const pts: [number, number][] = t.series.map((p) => [
        p.game_no,
        view === "race" ? p.position : p.points,
      ]);
      return {
        id: t.lens_team_id,
        name: t.name,
        badge: t.badge_url,
        colour: t.colour_primary,
        isFocus: t.is_focus,
        points: pts,
        last: pts[pts.length - 1][1],
      } satisfies Series;
    });
}

/** The widest position any drawn club has occupied, floored at 6 rows. */
export function positionExtent(all: Series[]): number {
  const max = all.reduce(
    (m, s) => Math.max(m, ...s.points.map(([, v]) => v)),
    1,
  );
  return Math.max(6, max);
}

/**
 * Points axis top, rounded up to the next ten.
 *
 * Tens rather than twenties: in September a leader on 21 points was rounding
 * up to 40 and every club sat in the bottom half of an otherwise empty chart.
 */
export function pointsExtent(all: Series[], projected: number | null): number {
  const max = all.reduce(
    (m, s) => Math.max(m, ...s.points.map(([, v]) => v)),
    0,
  );
  return Math.max(10, Math.ceil(Math.max(max, projected ?? 0) / 10) * 10);
}
