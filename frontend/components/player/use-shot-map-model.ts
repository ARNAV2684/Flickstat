"use client";

import { useMemo, useState } from "react";
import type { Shot } from "@/types/feed";
import { classifyZone } from "@/lib/utils/shot-map";
import {
  BIG_CHANCE_XG,
  MAX_DEPTH,
  MIN_DEPTH,
  UNIFORM_R,
  ZONE_ORDER,
  zoneRectsFor,
  outcomeFill,
  outcomeOf,
  outcomeStroke,
  seasonLabel,
  seasonStartYear,
  shotY,
  type Outcome,
  type ShotFilter,
} from "@/lib/utils/shot-map-view";
import {
  extractMatches,
  filterByMatch,
  type MatchSelection,
  type TeamBadge,
} from "./match-filter-strip";

/** The card's controls as a caller wants them on first render: the same
 *  keys and values as the card's chips, zone rows and legend. Used by the viz
 *  API and embeds (lib/viz); the site never passes it. */
export interface ShotMapInitial {
  filter?: ShotFilter;
  /** A key from matchOptions (`home|away|date`), or "all". */
  match?: MatchSelection;
  /** A ZONE_ORDER name, pinned as a tap on its row does. */
  zone?: string | null;
  outcome?: Outcome | null;
  uniformSize?: boolean;
  /** One shot, by its provider shot id: picked, as a click on it does. */
  shotId?: string | null;
}

export interface ShotMapModelInput {
  initial?: ShotMapInitial;
  shots: Shot[];
  teamColour: string | null;
  teamName: string | null;
  teams?: TeamBadge[];
  competitionLabel?: string;
  neutralVenue?: boolean;
}

/**
 * Everything the shot map needs that is not layout: filter state, the derived
 * shot list, summary numbers, zone rows, legend and positioned dots.
 *
 * The mobile (design 4a) and desktop (3a) cards are separate components with
 * separate markup, but they must agree on every number and colour — so the
 * maths lives here once rather than being reimplemented per breakpoint.
 */
export function useShotMapModel({
  shots,
  teamColour,
  teamName,
  teams = [],
  competitionLabel = "Premier League",
  neutralVenue = false,
  initial,
}: ShotMapModelInput) {
  const accent = teamColour || "#FF4F38";

  // Open on the player's most recent season rather than "All seasons", so the
  // map reads as "this season" by default. Deliberately the newest season
  // *they have shots in*, not the calendar season: early in a campaign, or for
  // someone who hasn't featured yet, the true current season would open on an
  // empty pitch. Lazy initialiser so the scan runs once, not every render.
  const [season, setSeason] = useState<"all" | number>(() => {
    let newest = -Infinity;
    for (const s of shots) newest = Math.max(newest, seasonStartYear(s.match_date));
    return Number.isFinite(newest) ? newest : "all";
  });
  const [filter, setFilter] = useState<ShotFilter>(initial?.filter ?? "ALL");
  const [matchSel, setMatchSel] = useState<MatchSelection>(initial?.match ?? "all");
  const [hoverZone, setHoverZone] = useState<string | null>(null);
  const [pinnedZone, setPinnedZone] = useState<string | null>(initial?.zone ?? null);
  const [pinnedOutcome, setPinnedOutcome] = useState<Outcome | null>(initial?.outcome ?? null);
  const [selected, setSelected] = useState<Shot | null>(
    () => (initial?.shotId ? shots.find((s) => s.understat_shot_id === initial.shotId) ?? null : null),
  );
  /** Off = radius encodes xG (the default). On = every shot the same size. */
  const [uniformSize, setUniformSize] = useState(initial?.uniformSize ?? false);

  /** A tapped zone latches; a hovered one clears on exit. */
  const activeZone = pinnedZone ?? hoverZone;

  /* Seasons present in the data, newest first. */
  const seasons = useMemo(() => {
    const years = new Set<number>();
    for (const s of shots) years.add(seasonStartYear(s.match_date));
    return [...years].sort((a, b) => b - a);
  }, [shots]);

  const seasonShots = useMemo(
    () => (season === "all" ? shots : shots.filter((s) => seasonStartYear(s.match_date) === season)),
    [shots, season],
  );

  const matchOptions = useMemo(
    () => extractMatches(seasonShots, teamName, teams),
    [seasonShots, teamName, teams],
  );

  const list = useMemo(() => filterByMatch(seasonShots, matchSel), [seasonShots, matchSel]);

  /** Look a shot's fixture up so the reader can show the opponent crest. */
  const matchByKey = useMemo(
    () => new Map(matchOptions.map((m) => [m.key, m])),
    [matchOptions],
  );
  const matchForShot = (s: Shot | null) =>
    s ? matchByKey.get(`${s.home_team}|${s.away_team}|${s.match_date}`) ?? null : null;

  /* ─── Summary (own goals are never the player's goals) ─── */
  const goals = list.filter((s) => outcomeOf(s) === "goal").length;
  const onTarget = list.filter((s) => {
    const o = outcomeOf(s);
    return o === "goal" || o === "saved";
  }).length;
  const totalXg = list.reduce((a, s) => a + Number(s.xg), 0);
  const diff = goals - totalXg;
  const conv = list.length ? Math.round((goals / list.length) * 100) : 0;

  const summary = {
    goals,
    onTarget,
    totalXg,
    goalWord: goals === 1 ? "goal from" : "goals from",
    diffColour: diff >= 0 ? "#4CAF50" : "#F4675C",
    diffLabel: `${diff >= 0 ? "+" : "−"}${Math.abs(diff).toFixed(1)}`,
    headStats: [
      { k: "shots", v: String(list.length) },
      { k: "on target", v: String(onTarget) },
      { k: "conv.", v: `${conv}%` },
      { k: "xG/shot", v: list.length ? (totalXg / list.length).toFixed(2) : "0.00" },
    ],
  };

  /* ─── Crop depth: never hide a shot, but stay tight when we can ─── */
  const depth = useMemo(() => {
    const deepest = list.reduce((m, s) => Math.max(m, shotY(s.x)), 0);
    return Math.min(MAX_DEPTH, Math.max(MIN_DEPTH, deepest + 24));
  }, [list]);

  const selectedMatch = matchSel !== "all" ? matchOptions.find((m) => m.key === matchSel) : null;

  // Callers pass labels like "2025/26 · Premier League". The season selector
  // owns that half now, so drop a leading season token to avoid printing it
  // twice. Labels without one (e.g. "World Cup 2026") pass through untouched.
  const compOnly = competitionLabel.replace(/^\s*\d{4}\/\d{2}\s*·\s*/, "");
  const meta = [
    seasons.length > 1 && season === "all"
      ? "All seasons"
      : seasonLabel(season === "all" ? seasons[0] : season),
    compOnly,
    selectedMatch
      ? `vs ${selectedMatch.opponent}${neutralVenue ? "" : ` (${selectedMatch.venue})`}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  /* ─── Zone rows ─── */
  const zoneRows = useMemo(() => {
    const byZone = new Map<string, { shots: number; goals: number }>();
    for (const s of list) {
      const z = classifyZone(s.x, s.y);
      const e = byZone.get(z) ?? { shots: 0, goals: 0 };
      e.shots++;
      if (outcomeOf(s) === "goal") e.goals++;
      byZone.set(z, e);
    }
    const max = Math.max(1, ...[...byZone.values()].map((v) => v.shots));
    return ZONE_ORDER.filter((z) => byZone.has(z)).map((z) => {
      const e = byZone.get(z)!;
      return { zone: z, ...e, width: Math.round((e.shots / max) * 100) };
    });
  }, [list]);

  /* ─── Legend counts ─── */
  const legend = useMemo(() => {
    const count = (o: Outcome) => list.filter((s) => outcomeOf(s) === o).length;
    return (
      [
        { key: "goal" as Outcome, label: "Goal" },
        { key: "own" as Outcome, label: "Own goal" },
        { key: "saved" as Outcome, label: "Saved" },
        { key: "post" as Outcome, label: "Post" },
        { key: "missed" as Outcome, label: "Missed" },
      ]
        .map((l) => ({
          ...l,
          n: count(l.key),
          fill: outcomeFill(l.key, accent),
          stroke: outcomeStroke(l.key),
        }))
        .filter((l) => l.n > 0)
    );
  }, [list, accent]);

  /* ─── Positioned dots ─── */
  const dots = useMemo(() => {
    return list.map((s, i) => {
      const o = outcomeOf(s);
      const zone = classifyZone(s.x, s.y);
      const xg = Number(s.xg);

      let op = 0.92;
      if (filter === "GOALS" && o !== "goal") op = 0.06;
      else if (filter === "ON TARGET" && o !== "goal" && o !== "saved") op = 0.06;
      else if (filter === "BIG CHANCES" && xg < BIG_CHANCE_XG) op = 0.06;
      if (pinnedOutcome && o !== pinnedOutcome) op = Math.min(op, 0.08);
      if (activeZone && zone !== activeZone) op = Math.min(op, 0.1);
      if (o === "missed" && op > 0.5) op = 0.5;

      const isSel = selected === s;
      if (isSel) op = 1;

      // Dot size carries xG, so a tap-in never looks like a 30-yarder —
      // unless the user has turned that encoding off, in which case every
      // shot is the same size and position is the only variable left.
      const r = uniformSize ? UNIFORM_R : 5 + Math.sqrt(Math.max(0, xg)) * 20;

      return {
        s,
        i,
        o,
        op,
        r: isSel ? r * 1.22 : r,
        fill: outcomeFill(o, accent),
        stroke: outcomeStroke(o),
      };
    });
  }, [list, filter, pinnedOutcome, activeZone, selected, accent, uniformSize]);

  /**
   * Painted smallest-first so big chances sit on top. With uniform sizing
   * every radius ties, so outcome breaks it — goals should never end up
   * buried under a miss that happened to come later in the array.
   */
  const paintedDots = useMemo(() => {
    const rank = (o: Outcome) => (o === "goal" || o === "own" ? 2 : o === "saved" || o === "post" ? 1 : 0);
    return [...dots].sort((a, b) => a.r - b.r || rank(a.o) - rank(b.o));
  }, [dots]);

  return {
    accent,
    // filter state
    season,
    seasons,
    setSeason,
    filter,
    setFilter,
    matchSel,
    setMatchSel,
    matchOptions,
    selectedMatch,
    matchForShot,
    neutralVenue,
    // interaction state
    selected,
    setSelected,
    activeZone,
    setHoverZone,
    pinnedZone,
    setPinnedZone,
    pinnedOutcome,
    setPinnedOutcome,
    uniformSize,
    setUniformSize,
    // derived view data
    list,
    meta,
    summary,
    depth,
    zoneRows,
    legend,
    paintedDots,
    zoneRects: activeZone ? zoneRectsFor(activeZone, depth) : undefined,
    /** Reset selection whenever a filter changes the underlying set. */
    clearSelection: () => setSelected(null),
  };
}

export type ShotMapModel = ReturnType<typeof useShotMapModel>;
