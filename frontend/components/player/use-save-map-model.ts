"use client";

import { useMemo, useState } from "react";
import type { ShotFaced } from "@/types/player";
import { classifyZone } from "@/lib/utils/shot-map";
import {
  BIG_CHANCE_XG,
  MAX_DEPTH,
  MIN_DEPTH,
  UNIFORM_R,
  ZONE_ORDER,
  zoneRectsFor,
  seasonLabel,
  seasonStartYear,
  shotY,
} from "@/lib/utils/shot-map-view";
import {
  extractMatches,
  filterByMatch,
  type MatchSelection,
  type TeamBadge,
} from "./match-filter-strip";

/* ─── Save-map vocabulary ─── */

export type SaveOutcome = "saved" | "conceded";
export type SaveFilter = "ALL" | "SAVED" | "CONCEDED" | "BIG CHANCES";
export const SAVE_FILTERS: SaveFilter[] = ["ALL", "SAVED", "CONCEDED", "BIG CHANCES"];

/** The red the shot map already uses for a negative xG diff. */
export const CONCEDED_COL = "#F4675C";
/** Positive green, as on the shot map's diff and zone goal counts. */
export const GOOD_COL = "#4CAF50";

export const saveOutcomeOf = (s: ShotFaced): SaveOutcome =>
  s.result === "Goal" ? "conceded" : "saved";

/** A save is the keeper's success, so it takes the team accent — the role a
 *  goal plays on the shot map. Conceded goals are the muted, red layer. */
export function saveFill(o: SaveOutcome, accent: string): string {
  return o === "saved" ? accent : `${CONCEDED_COL}55`;
}
export function saveStroke(o: SaveOutcome): string {
  return o === "saved" ? "#ffffffcc" : CONCEDED_COL;
}

/** The card's controls as a caller wants them on first render (the viz
 *  API's embeds, lib/viz). The site never passes it. */
export interface SaveMapInitial {
  filter?: SaveFilter;
  /** A key from matchOptions (`home|away|date`), or "all". */
  match?: MatchSelection;
  /** A ZONE_ORDER name, pinned as tapping its row does. */
  zone?: string | null;
  outcome?: SaveOutcome | null;
  uniformSize?: boolean;
  /** One shot faced, by its shot id. */
  shotId?: string | null;
}

export interface SaveMapModelInput {
  initial?: SaveMapInitial;
  shotsFaced: ShotFaced[];
  teamColour: string | null;
  teamName: string | null;
  teams?: TeamBadge[];
  competitionLabel?: string;
  neutralVenue?: boolean;
}

/**
 * Everything the goalkeeper save map needs that is not layout. The save-map
 * twin of useShotMapModel: same filter/selection/zone/size mechanics and the
 * same field names (so SeasonSelect, MatchChips and ClearMatch from
 * shot-map-parts take this model unchanged), but over the shots a keeper
 * FACED, split saved / conceded.
 */
export function useSaveMapModel({
  shotsFaced,
  teamColour,
  teamName,
  teams = [],
  competitionLabel = "Premier League",
  neutralVenue = false,
  initial,
}: SaveMapModelInput) {
  const accent = teamColour || "#FF4F38";

  // Newest season he faced a shot in, as on the shot map.
  const [season, setSeason] = useState<"all" | number>(() => {
    let newest = -Infinity;
    for (const s of shotsFaced) newest = Math.max(newest, seasonStartYear(s.match_date));
    return Number.isFinite(newest) ? newest : "all";
  });
  const [filter, setFilter] = useState<SaveFilter>(initial?.filter ?? "ALL");
  const [matchSel, setMatchSel] = useState<MatchSelection>(initial?.match ?? "all");
  const [hoverZone, setHoverZone] = useState<string | null>(null);
  const [pinnedZone, setPinnedZone] = useState<string | null>(initial?.zone ?? null);
  const [pinnedOutcome, setPinnedOutcome] = useState<SaveOutcome | null>(initial?.outcome ?? null);
  const [selected, setSelected] = useState<ShotFaced | null>(
    () => (initial?.shotId ? shotsFaced.find((s) => s.shot_id === initial.shotId) ?? null : null),
  );
  const [uniformSize, setUniformSize] = useState(initial?.uniformSize ?? false);

  const activeZone = pinnedZone ?? hoverZone;

  const seasons = useMemo(() => {
    const years = new Set<number>();
    for (const s of shotsFaced) years.add(seasonStartYear(s.match_date));
    return [...years].sort((a, b) => b - a);
  }, [shotsFaced]);

  const seasonShots = useMemo(
    () =>
      season === "all"
        ? shotsFaced
        : shotsFaced.filter((s) => seasonStartYear(s.match_date) === season),
    [shotsFaced, season],
  );

  const matchOptions = useMemo(
    () => extractMatches(seasonShots, teamName, teams),
    [seasonShots, teamName, teams],
  );

  const list = useMemo(() => filterByMatch(seasonShots, matchSel), [seasonShots, matchSel]);

  const matchByKey = useMemo(() => new Map(matchOptions.map((m) => [m.key, m])), [matchOptions]);
  const matchForShot = (s: ShotFaced | null) =>
    s ? matchByKey.get(`${s.home_team}|${s.away_team}|${s.match_date}`) ?? null : null;

  /* ─── Summary ─── */
  const summary = useMemo(() => {
    const faced = list.length;
    const conceded = list.filter((s) => saveOutcomeOf(s) === "conceded").length;
    const saves = faced - conceded;
    const xgFaced = list.reduce((a, s) => a + s.xg, 0);

    // xGOT is the keeper's number — it prices where the shot was placed, which
    // is what he actually had to stop. But only BSD has it, so use it only
    // when EVERY shot in view has one; a blend of two models is worse than
    // either. WC always qualifies; club selections only when every match in
    // view came through the BSD fallback.
    const useXgot = faced > 0 && list.every((s) => s.xgot != null);
    const expected = useXgot ? list.reduce((a, s) => a + (s.xgot ?? 0), 0) : xgFaced;
    const prevented = expected - conceded;

    const big = list.filter((s) => s.xg >= BIG_CHANCE_XG);
    const bigSaved = big.filter((s) => saveOutcomeOf(s) === "saved").length;
    const pens = list.filter((s) => s.situation === "Penalty");
    const pensSaved = pens.filter((s) => saveOutcomeOf(s) === "saved").length;

    return {
      saves,
      faced,
      conceded,
      xgFaced,
      savePct: faced ? Math.round((saves / faced) * 100) : 0,
      saveWord: saves === 1 ? "save from" : "saves from",
      prevented,
      preventedBase: useXgot ? "xGOT" : "xG",
      preventedColour: prevented >= 0 ? GOOD_COL : CONCEDED_COL,
      preventedLabel: `${prevented >= 0 ? "+" : "−"}${Math.abs(prevented).toFixed(1)}`,
      preventedTitle: `Goals prevented: ${useXgot ? "xGOT" : "xG"} of on-target shots faced (${expected.toFixed(2)}) minus goals conceded (${conceded}).`,
      headStats: [
        { k: "conceded", v: String(conceded) },
        { k: "xG faced", v: xgFaced.toFixed(1) },
        { k: "big ch.", v: `${bigSaved}/${big.length}` },
        { k: "pens", v: `${pensSaved}/${pens.length}` },
      ],
    };
  }, [list]);

  /* ─── Crop depth: never hide a shot, but stay tight when we can ─── */
  const depth = useMemo(() => {
    const deepest = list.reduce((m, s) => Math.max(m, shotY(s.x)), 0);
    return Math.min(MAX_DEPTH, Math.max(MIN_DEPTH, deepest + 24));
  }, [list]);

  const selectedMatch = matchSel !== "all" ? matchOptions.find((m) => m.key === matchSel) : null;

  const compOnly = competitionLabel.replace(/^\s*\d{4}\/\d{2}\s*·\s*/, "");
  const meta = [
    seasons.length > 1 && season === "all"
      ? "All seasons"
      : seasons.length > 0
        ? seasonLabel(season === "all" ? seasons[0] : season)
        : null,
    compOnly,
    selectedMatch
      ? `vs ${selectedMatch.opponent}${neutralVenue ? "" : ` (${selectedMatch.venue})`}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  /* ─── Zone rows: saved / faced per zone ─── */
  const zoneRows = useMemo(() => {
    const byZone = new Map<string, { faced: number; saved: number }>();
    for (const s of list) {
      const z = classifyZone(s.x, s.y);
      const e = byZone.get(z) ?? { faced: 0, saved: 0 };
      e.faced++;
      if (saveOutcomeOf(s) === "saved") e.saved++;
      byZone.set(z, e);
    }
    const max = Math.max(1, ...[...byZone.values()].map((v) => v.faced));
    return ZONE_ORDER.filter((z) => byZone.has(z)).map((z) => {
      const e = byZone.get(z)!;
      return { zone: z, ...e, width: Math.round((e.faced / max) * 100) };
    });
  }, [list]);

  /* ─── Legend ─── */
  const legend = useMemo(() => {
    const count = (o: SaveOutcome) => list.filter((s) => saveOutcomeOf(s) === o).length;
    return (
      [
        { key: "saved" as SaveOutcome, label: "Saved" },
        { key: "conceded" as SaveOutcome, label: "Conceded" },
      ]
        .map((l) => ({ ...l, n: count(l.key), fill: saveFill(l.key, accent), stroke: saveStroke(l.key) }))
        .filter((l) => l.n > 0)
    );
  }, [list, accent]);

  /* ─── Positioned dots ─── */
  const dots = useMemo(() => {
    return list.map((s, i) => {
      const o = saveOutcomeOf(s);
      const zone = classifyZone(s.x, s.y);

      let op = 0.92;
      if (filter === "SAVED" && o !== "saved") op = 0.06;
      else if (filter === "CONCEDED" && o !== "conceded") op = 0.06;
      else if (filter === "BIG CHANCES" && s.xg < BIG_CHANCE_XG) op = 0.06;
      if (pinnedOutcome && o !== pinnedOutcome) op = Math.min(op, 0.08);
      if (activeZone && zone !== activeZone) op = Math.min(op, 0.1);

      const isSel = selected === s;
      if (isSel) op = 1;

      const r = uniformSize ? UNIFORM_R : 5 + Math.sqrt(Math.max(0, s.xg)) * 20;

      return {
        s,
        i,
        o,
        op,
        r: isSel ? r * 1.22 : r,
        fill: saveFill(o, accent),
        stroke: saveStroke(o),
      };
    });
  }, [list, filter, pinnedOutcome, activeZone, selected, accent, uniformSize]);

  /** Smallest first so big chances sit on top; on a tie, saves above goals. */
  const paintedDots = useMemo(() => {
    const rank = (o: SaveOutcome) => (o === "saved" ? 1 : 0);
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
    clearSelection: () => setSelected(null),
  };
}

export type SaveMapModel = ReturnType<typeof useSaveMapModel>;
