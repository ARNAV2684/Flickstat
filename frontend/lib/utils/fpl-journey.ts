import type { FplEntry, FplEntryHistory, FplLeague } from "@/lib/fpl/types";

/**
 * The account page's FPL journey: everything between FPL's payload and pixels.
 *
 * Pure and dependency-free (the import above is type-only), because the chart
 * is a client component and must not pull the server-only FPL layer with it.
 */

/** One season on the graph. */
export interface JourneySeason {
  /** "2024/25". */
  label: string;
  /** 2024 for "2024/25". */
  startYear: number;
  points: number;
  /** Null when FPL has no rank for it. */
  rank: number | null;
  /** The gameweek reached, for the unfinished season. Null for a final one. */
  gameweek: number | null;
}

export interface RankMovement {
  direction: "up" | "down" | "same";
  places: number;
}

export interface JourneyLeague {
  /** Classic and head-to-head ids are separate series, so this holds both. */
  key: string;
  name: string;
  headToHead: boolean;
  rank: number | null;
  /** Teams in the league. FPL leaves it out for head-to-head leagues. */
  total: number | null;
  movement: RankMovement | null;
  /** Set only while the league has not started. */
  startsInGameweek: number | null;
}

export interface FplJourney {
  /** Oldest first. The unfinished season, if any, is last. */
  seasons: JourneySeason[];
  /** Leagues people created or joined. */
  joinedLeagues: JourneyLeague[];
  /** The ones FPL enters every team into: overall, country, club. */
  automaticLeagues: JourneyLeague[];
}

export function buildFplJourney(
  entry: FplEntry,
  history: FplEntryHistory,
): FplJourney {
  return {
    seasons: buildSeasons(entry, history),
    ...buildLeagues(entry),
  };
}

/** FPL sends 0 as well as null for "not ranked yet". */
function rankOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && value > 0 ? value : null;
}

/* ── Seasons ──────────────────────────────────────────────────────────── */

export function seasonLabel(startYear: number): string {
  return `${startYear}/${String((startYear + 1) % 100).padStart(2, "0")}`;
}

function buildSeasons(
  entry: FplEntry,
  history: FplEntryHistory,
): JourneySeason[] {
  const seasons: JourneySeason[] = [];
  for (const past of history.past) {
    const startYear = Number.parseInt(past.season_name, 10);
    if (Number.isNaN(startYear)) continue;
    seasons.push({
      label: seasonLabel(startYear),
      startYear,
      points: past.total_points,
      rank: rankOrNull(past.rank),
      gameweek: null,
    });
  }
  seasons.sort((a, b) => a.startYear - b.startYear);

  const latest = history.current.at(-1);
  if (!latest) return seasons;

  const lastYear = seasons.at(-1)?.startYear;
  const startYear =
    startYearFromJoinedTime(entry.joined_time) ??
    (lastYear === undefined ? null : lastYear + 1);

  // Once FPL files the season under `past`, that copy is the final one.
  if (startYear !== null && lastYear !== undefined && startYear <= lastYear) {
    return seasons;
  }

  seasons.push({
    label: startYear === null ? "This season" : seasonLabel(startYear),
    startYear: startYear ?? 0,
    // `summary_*` is live; `history.current` lags during a gameweek.
    points: entry.summary_overall_points ?? latest.total_points,
    rank: rankOrNull(entry.summary_overall_rank ?? latest.overall_rank),
    gameweek: entry.current_event ?? latest.event,
  });
  return seasons;
}

/**
 * The payload never names the season in progress. FPL makes every manager
 * register again each summer, so the registration date gives it, without
 * assuming the season before was played.
 */
function startYearFromJoinedTime(joined: unknown): number | null {
  if (typeof joined !== "string") return null;
  const date = new Date(joined);
  if (Number.isNaN(date.getTime())) return null;
  const JUNE = 5;
  return date.getUTCMonth() >= JUNE
    ? date.getUTCFullYear()
    : date.getUTCFullYear() - 1;
}

/**
 * The season with the best final rank. Null below two finished seasons, where
 * "best" says nothing.
 */
export function bestSeason(seasons: JourneySeason[]): JourneySeason | null {
  const ranked = seasons.filter((s) => s.gameweek === null && s.rank !== null);
  if (ranked.length < 2) return null;
  return ranked.reduce((best, s) => (s.rank! <= best.rank! ? s : best));
}

export interface SeasonColumn {
  startYear: number;
  /** Null for a season that was skipped. */
  season: JourneySeason | null;
}

/** One column per year from first to last, so a skipped season keeps its place. */
export function seasonColumns(seasons: JourneySeason[]): SeasonColumn[] {
  if (seasons.length === 0) return [];
  const byYear = new Map(seasons.map((s) => [s.startYear, s]));
  const first = seasons[0].startYear;
  const last = seasons[seasons.length - 1].startYear;
  return Array.from({ length: last - first + 1 }, (_, i) => ({
    startYear: first + i,
    season: byYear.get(first + i) ?? null,
  }));
}

/**
 * Label every nth column so labels do not touch, counting back from the newest
 * so that one always has its label.
 */
export function labelStride(columns: number, plotPx: number): number {
  const LABEL_PX = 42; // "24/25" at 12px mono, plus air
  return Math.max(1, Math.ceil((columns * LABEL_PX) / plotPx));
}

/* ── Scales ───────────────────────────────────────────────────────────── */

/**
 * Two decimals. `Math.log` may differ in the last digit between Node and the
 * browser, and React reports the unequal styles as a hydration mismatch.
 */
function percent(share: number): number {
  return Math.round(share * 10_000) / 100;
}

export interface Scale {
  ticks: number[];
  /** Distance from the TOP of the plot, 0 to 100. */
  y: (value: number) => number;
}

/** 1, 2, 5, 10, 20, 50 … up to 50 million; FPL has about 11 million teams. */
const ROUND_RANKS = Array.from({ length: 8 }, (_, power) =>
  [1, 2, 5].map((n) => n * 10 ** power),
).flat();

/**
 * Overall rank, best at the top, on a LOG scale. Ranks run from two figures to
 * eight; on a linear axis 5,000th and 100,000th would be the same pixel.
 */
export function rankScale(ranks: number[]): Scale {
  const best = Math.min(...ranks);
  const worst = Math.max(...ranks);
  let from = ROUND_RANKS.findLastIndex((r) => r <= best);
  let to = ROUND_RANKS.findIndex((r) => r >= worst);
  if (from === -1) from = 0;
  if (to === -1) to = ROUND_RANKS.length - 1;
  // One rank, already round: open the range so there is something to divide by.
  if (from === to) {
    from = Math.max(0, from - 1);
    to = Math.min(ROUND_RANKS.length - 1, to + 1);
  }

  const lo = ROUND_RANKS[from];
  const hi = ROUND_RANKS[to];
  let ticks = ROUND_RANKS.slice(from, to + 1);
  if (ticks.length > 5) ticks = ticks.filter((r) => Number.isInteger(Math.log10(r)));
  if (ticks.length > 6) ticks = ticks.filter((_, i) => i % 2 === 0);

  return {
    ticks,
    y: (rank) => percent(Math.log(rank / lo) / Math.log(hi / lo)),
  };
}

/** Points, from zero: they are drawn as columns, whose length is the claim. */
export function pointsScale(points: number[]): Scale {
  const max = Math.max(10, ...points);
  const top = max * 1.05;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const step =
    [0.5, 1, 2, 5].map((n) => n * magnitude).find((s) => max / s < 4) ?? max;
  const ticks: number[] = [];
  for (let tick = 0; tick <= top; tick += step) ticks.push(tick);
  return { ticks, y: (value) => percent(1 - Math.max(0, value) / top) };
}

/**
 * The lines between neighbouring seasons. A pair with a skipped or unranked
 * season on either side gets none.
 */
export function rankSegments(
  columns: SeasonColumn[],
): { from: number; to: number; unfinished: boolean }[] {
  const segments = [];
  for (let i = 1; i < columns.length; i++) {
    const a = columns[i - 1].season;
    const b = columns[i].season;
    if (a?.rank == null || b?.rank == null) continue;
    segments.push({ from: i - 1, to: i, unfinished: b.gameweek !== null });
  }
  return segments;
}

/* ── Leagues ──────────────────────────────────────────────────────────── */

function buildLeagues(
  entry: FplEntry,
): Pick<FplJourney, "joinedLeagues" | "automaticLeagues"> {
  const gameweek = entry.current_event ?? 0;
  const all = [
    ...(entry.leagues?.classic ?? []).map((l) => ({ raw: l, headToHead: false })),
    ...(entry.leagues?.h2h ?? []).map((l) => ({ raw: l, headToHead: true })),
  ].map(({ raw, headToHead }) => ({
    type: raw.league_type,
    league: toLeague(raw, headToHead, gameweek),
  }));

  const size = (l: JourneyLeague) => l.total ?? Number.POSITIVE_INFINITY;
  /* Private leagues before public ones, and one-team leagues last: nobody to
     be ranked against. */
  const tier = (type: string, l: JourneyLeague) =>
    (type === "x" ? 0 : 1) + (l.total === 1 ? 2 : 0);

  return {
    /* Smallest first: friends and colleagues, ahead of a creator's league of
       sixty thousand. Infinity minus Infinity is NaN, hence the comparison. */
    joinedLeagues: all
      .filter((l) => l.type !== "s")
      .sort(
        (a, b) =>
          tier(a.type, a.league) - tier(b.type, b.league) ||
          compare(size(a.league), size(b.league)),
      )
      .map((l) => l.league),
    automaticLeagues: all
      .filter((l) => l.type === "s")
      .map((l) => l.league)
      .sort((a, b) => compare(b.total ?? 0, a.total ?? 0)),
  };
}

function compare(a: number, b: number): number {
  return a === b ? 0 : a < b ? -1 : 1;
}

function toLeague(
  raw: FplLeague,
  headToHead: boolean,
  gameweek: number,
): JourneyLeague {
  const rank = rankOrNull(raw.entry_rank);
  return {
    key: `${headToHead ? "h2h" : "classic"}-${raw.id}`,
    name: raw.name,
    headToHead,
    rank,
    total: rankOrNull(raw.rank_count),
    movement: rankMovement(rank, rankOrNull(raw.entry_last_rank)),
    startsInGameweek:
      rank === null && raw.start_event > gameweek ? raw.start_event : null,
  };
}

/** A smaller number is a better rank, so going from 8th to 5th is up 3. */
export function rankMovement(
  rank: number | null,
  lastRank: number | null,
): RankMovement | null {
  if (rank === null || lastRank === null) return null;
  const gained = lastRank - rank;
  return {
    direction: gained > 0 ? "up" : gained < 0 ? "down" : "same",
    places: Math.abs(gained),
  };
}

/* ── Numbers ──────────────────────────────────────────────────────────── */

export function formatNumber(value: number): string {
  return value.toLocaleString("en-GB");
}

/** 9,999 in full, then 12K, 750K, 11.4M. */
export function formatCompact(value: number): string {
  if (value < 10_000) return formatNumber(value);
  if (value < 999_500) return `${Math.round(value / 1_000)}K`;
  return `${Number((value / 1_000_000).toFixed(1))}M`;
}
