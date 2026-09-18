import type { PassEvent, DefensiveAction, GoalkeeperEvent, TouchEvent } from "@/types/player";
import type { Shot } from "@/types/feed";
import { findTeam, isSameTeam, type TeamBadge } from "@/lib/utils/team-badge";

/**
 * Per-match series for the Key Numbers "Last 5" sparkline.
 *
 * Everything here is derived from event arrays the player page already
 * fetches — there is no per-match stat table. That has one important
 * consequence: an event array only contains matches in which the player
 * produced that event, so a match with zero clearances is ABSENT from the
 * clearances array rather than present as a 0. We therefore build the
 * appearance list once (the union of every array) and count each stat
 * against it, so a genuine zero renders as a zero instead of vanishing.
 */

/** Minimum appearances before a Last-5 sparkline is meaningful. */
export const LAST_N = 5;

export interface MatchRef {
  key: string;
  date: string;
  /** Opponent short code for the sparkline axis, e.g. "CHE". */
  code: string;
  /** Opponent badge, when the club resolves. */
  badgeUrl: string | null;
  opponent: string;
  isHome: boolean;
}

export interface MatchSeries {
  /**
   * One value per entry in `matches`. `null` means undefined rather than
   * zero — a match with no passes attempted has no pass accuracy, and
   * plotting it as 0% would invent a catastrophic match that never happened.
   * Counts never use null: zero tackles really is zero.
   */
  values: (number | null)[];
  /** Rates are 0..100 percentages; counts have a natural zero baseline. */
  isRate: boolean;
}

export interface PlayerMatchSeries {
  /** The player's appearances, oldest → newest. */
  matches: MatchRef[];
  series: Record<string, MatchSeries>;
}

/** Event arrays the player page already has in hand. */
export interface MatchEventSources {
  shots?: Shot[];
  passes?: PassEvent[];
  defensiveActions?: DefensiveAction[];
  gkEvents?: GoalkeeperEvent[];
  touchEvents?: TouchEvent[];
}

/* ═══════════════════════════════════════════════════════════
   OPPONENT CODES
   ═══════════════════════════════════════════════════════════ */

/**
 * Three-letter codes for the axis under the sparkline. Only the PL is mapped
 * by hand; the other four leagues fall back to a derived code, which is why
 * `deriveCode` skips club-name noise words rather than blindly taking the
 * first three letters ("FC Barcelona" → BAR, not FCB).
 */
const TEAM_CODES: Record<string, string> = {
  arsenal: "ARS",
  astonvilla: "AVL",
  bournemouth: "BOU",
  brentford: "BRE",
  brightonandhovealbion: "BHA",
  brighton: "BHA",
  burnley: "BUR",
  chelsea: "CHE",
  crystalpalace: "CRY",
  everton: "EVE",
  fulham: "FUL",
  ipswichtown: "IPS",
  leedsunited: "LEE",
  leicestercity: "LEI",
  liverpool: "LIV",
  manchestercity: "MCI",
  manchesterunited: "MUN",
  newcastleunited: "NEW",
  nottinghamforest: "NFO",
  sunderland: "SUN",
  tottenhamhotspur: "TOT",
  westhamunited: "WHU",
  wolverhamptonwanderers: "WOL",
};

/** Club-name noise that carries no identifying information. */
const NOISE = new Set(["fc", "afc", "cf", "sc", "ac", "as", "ss", "rc", "cd", "ud", "sv", "vfl", "vfb", "tsg", "fsv", "the"]);

function normalizeTeam(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function deriveCode(name: string): string {
  const tokens = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0 && !NOISE.has(t));

  const base = tokens[0] ?? normalizeTeam(name);
  return base.slice(0, 3).toUpperCase();
}

function opponentCode(name: string): string {
  return TEAM_CODES[normalizeTeam(name)] ?? deriveCode(name);
}

/* ═══════════════════════════════════════════════════════════
   MATCH KEYING
   ═══════════════════════════════════════════════════════════ */

interface MatchStamp {
  home_team?: string | null;
  away_team?: string | null;
  match_date?: string | null;
}

function matchKey(e: MatchStamp): string | null {
  if (!e.match_date || !e.home_team || !e.away_team) return null;
  return `${e.match_date}|${e.home_team}|${e.away_team}`;
}

/* ═══════════════════════════════════════════════════════════
   BUILDER
   ═══════════════════════════════════════════════════════════ */

/**
 * Count `events` per match into a series aligned with `matches`. Matches with
 * no matching event get 0 — see the note at the top of this file.
 */
function countBy<T extends MatchStamp>(
  events: T[] | undefined,
  matches: MatchRef[],
  predicate: (e: T) => boolean,
): number[] {
  const index = new Map(matches.map((m, i) => [m.key, i]));
  const out = new Array<number>(matches.length).fill(0);

  for (const e of events ?? []) {
    if (!predicate(e)) continue;
    const key = matchKey(e);
    if (key == null) continue;
    const i = index.get(key);
    if (i != null) out[i] += 1;
  }
  return out;
}

/** Same as countBy but sums a numeric field (npxG). */
function sumBy<T extends MatchStamp>(
  events: T[] | undefined,
  matches: MatchRef[],
  predicate: (e: T) => boolean,
  value: (e: T) => number,
): number[] {
  const index = new Map(matches.map((m, i) => [m.key, i]));
  const out = new Array<number>(matches.length).fill(0);

  for (const e of events ?? []) {
    if (!predicate(e)) continue;
    const key = matchKey(e);
    if (key == null) continue;
    const i = index.get(key);
    if (i != null) out[i] += value(e);
  }
  return out;
}

/**
 * Build every per-match series we can derive, plus the appearance list the
 * ≥5-match gate is measured against.
 */
export function buildPlayerMatchSeries(
  sources: MatchEventSources,
  teamName: string | null,
  teams: TeamBadge[] = [],
): PlayerMatchSeries {
  // Appearance list = union of every event array. Touch events alone would
  // usually do it (everyone who plays touches the ball), but the union keeps
  // this correct if any single feed is sparse for a given player.
  const stamps: MatchStamp[] = [
    ...(sources.touchEvents ?? []),
    ...(sources.passes ?? []),
    ...(sources.defensiveActions ?? []),
    ...(sources.gkEvents ?? []),
    ...(sources.shots ?? []),
  ];

  const seen = new Map<string, MatchRef>();
  for (const s of stamps) {
    const key = matchKey(s);
    if (key == null || seen.has(key)) continue;
    // Not an exact string compare: the player's club is the Transfermarkt
    // name ("FC Barcelona") and events carry WhoScored's ("Barcelona"), so it
    // called every match an away game and listed Barcelona as Raphinha's
    // opponent. isSameTeam resolves both through the club's provider aliases.
    const isHome = isSameTeam(s.home_team, teamName, teams);
    const opponent = isHome ? s.away_team! : s.home_team!;
    seen.set(key, {
      key,
      date: s.match_date!,
      code: opponentCode(opponent),
      badgeUrl: findTeam(opponent, teams)?.badge_url ?? null,
      opponent,
      isHome,
    });
  }

  // Oldest → newest, so the sparkline reads left-to-right in time.
  const matches = [...seen.values()].sort((a, b) => a.date.localeCompare(b.date));

  const { shots, passes, defensiveActions, gkEvents, touchEvents } = sources;

  const count = (key: string, values: number[]): [string, MatchSeries] => [key, { values, isRate: false }];

  const defensive = (type: string) =>
    countBy(defensiveActions, matches, (e) => e.event_type === type);
  const keeper = (type: string) => countBy(gkEvents, matches, (e) => e.event_type === type);

  // Pass accuracy is the one rate here — successful over attempted, per match.
  // No attempts means the rate is undefined, not 0%.
  const passesTotal = countBy(passes, matches, () => true);
  const passesOk = countBy(passes, matches, (e) => e.outcome === "Successful");
  const passAcc: (number | null)[] = passesTotal.map((total, i) =>
    total === 0 ? null : (passesOk[i] / total) * 100,
  );

  const series: Record<string, MatchSeries> = Object.fromEntries([
    // Own goals are never counted as the player's goals — same rule the shot
    // map follows.
    count("goals", countBy(shots, matches, (s) => s.result === "Goal" && !s.is_own_goal)),
    // npxG excludes penalties, matching the npxg_us column the tile shows.
    // Own goals are excluded too — they aren't the player's own chances.
    count("npxg", sumBy(shots, matches, (s) => s.situation !== "Penalty" && !s.is_own_goal, (s) => s.xg)),
    count("key_passes", countBy(passes, matches, (e) => e.is_key_pass)),
    count("prog_passes", countBy(passes, matches, (e) => e.is_progressive)),
    count("tackles", defensive("Tackle")),
    count("interceptions", defensive("Interception")),
    count("recoveries", defensive("BallRecovery")),
    count("aerials", defensive("Aerial")),
    count("clearances", defensive("Clearance")),
    // Attempted take-ons — the basis the take_ons percentile is built on.
    count("take_ons", countBy(touchEvents, matches, (e) => e.event_type === "TakeOn")),
    count("saves", keeper("Save")),
    count("claims", keeper("Claim")),
    count("sweeper", keeper("KeeperSweeper")),
    count("punches", keeper("Punch")),
    count("pickups", keeper("KeeperPickup")),
    count("smothers", keeper("Smother")),
    ["pass_acc", { values: passAcc, isRate: true }] as [string, MatchSeries],
  ]);

  return { matches, series };
}

export interface LastFive {
  values: number[];
  codes: string[];
  /** Opponent badge per point, aligned with `codes`; null falls back to the code. */
  badges: (string | null)[];
  opponents: string[];
  isRate: boolean;
}

/**
 * The last five matches of one series, or null when the player hasn't played
 * five yet — the gate that keeps a two-match "trend" off the page.
 */
export function lastFive(
  built: PlayerMatchSeries | null,
  key: string | undefined,
): LastFive | null {
  if (!built || !key) return null;
  if (built.matches.length < LAST_N) return null;

  const series = built.series[key];
  if (!series) return null;

  const window = series.values.slice(-LAST_N);
  // An undefined point (see MatchSeries.values) would have to be either
  // faked or drawn as a gap. Dropping the sparkline is the honest option.
  if (window.some((v) => v == null)) return null;

  return {
    values: window as number[],
    codes: built.matches.slice(-LAST_N).map((m) => m.code),
    badges: built.matches.slice(-LAST_N).map((m) => m.badgeUrl),
    opponents: built.matches.slice(-LAST_N).map((m) => m.opponent),
    isRate: series.isRate,
  };
}
