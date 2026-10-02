"use client";

import { useMemo, useState } from "react";
import type { HeatmapFilter, TouchEvent } from "@/types/player";
import { extractMatches, type MatchOption, type MatchSelection, type TeamBadge } from "./match-filter-strip";
import { classifyZone, computeStats, eventToFilter, isLikelyCornerKick } from "./touch-heatmap";

/* ═══════════════════════════════════════════════════════════
   HEATMAP — zone-grid model (design 1b)

   The heat itself looks like a picture, so 1b lays a faint 6 × 3 grid over
   it and labels every zone with its share of touches: what is clickable is
   visible before you click. Picking a zone dims the rest of the pitch,
   drops a dot on each of its touches, and lists them in the rail.
   ═══════════════════════════════════════════════════════════ */

/* ─── Pitch geometry (viewBox 680 × 443, pitch inset 4) ─── */
export const VB_W = 680;
export const VB_H = 443;
export const PX = 4;
export const PY = 4;
export const PW = 672;
export const PH = 435.2;
export const COLS = 6;
export const ROWS = 3;
export const CELL_W = PW / COLS;
export const CELL_H = PH / ROWS;

/** Column names run own goal → opponent goal; rows run top → bottom of the
 *  screen, which is the player's LEFT touchline (WhoScored y = 100) down to
 *  the right (y = 0). */
const COL_NAMES = ["Own box", "Def. third", "Own half", "Opp. half", "Att. third", "Opp. box"];
const ROW_NAMES = ["Left", "Central", "Right"];

/* ─── Touch categories — the filter chips, plus "other" ─── */
export type Category = Exclude<HeatmapFilter, "all"> | "other";

export const CAT_COLOUR: Record<Category, string> = {
  pass: "#4A90D9",
  carry: "#E8A838",
  shot: "#FF4F38",
  dribble: "#D4637A",
  defensive: "#4CAF50",
  other: "#A0A0B8",
};

export const CAT_LABEL: Record<Category, string> = {
  pass: "Pass",
  carry: "Carry",
  shot: "Shot",
  dribble: "Dribble",
  defensive: "Defensive",
  other: "Other",
};

export const FILTERS: { key: HeatmapFilter; label: string }[] = [
  { key: "all", label: "All touches" },
  { key: "pass", label: "Passes" },
  { key: "carry", label: "Carries" },
  { key: "shot", label: "Shots" },
  { key: "dribble", label: "Dribbles" },
  { key: "defensive", label: "Defensive" },
];

/** WhoScored event names → words a reader uses. Anything unlisted gets its
 *  CamelCase split ("KeeperPickup" → "Keeper pickup"). */
const EVENT_LABEL: Record<string, string> = {
  BallTouch: "Ball touch",
  BallRecovery: "Recovery",
  SavedShot: "Shot · saved",
  MissedShots: "Shot · missed",
  ShotOnPost: "Shot · post",
  TakeOn: "Take-on",
};
function eventLabel(type: string): string {
  return (
    EVENT_LABEL[type] ??
    type.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/ (\w)/g, (_, c: string) => " " + c.toLowerCase())
  );
}

export interface Touch {
  id: number;
  raw: TouchEvent;
  /** Screen-space position in %, origin top-left (x towards goal). */
  sx: number;
  sy: number;
  row: number;
  col: number;
  cell: number;
  cat: Category;
  label: string;
  /** Composite fixture key, same shape `extractMatches` builds. */
  mk: string;
}

type MatchSafe = TouchEvent & { home_team: string; away_team: string; match_date: string };

export interface HeatmapModelInput {
  touchEvents: TouchEvent[];
  isGoalkeeper?: boolean;
  teamName?: string | null;
  teams?: TeamBadge[];
  competitionLabel?: string;
  neutralVenue?: boolean;
}

export function useHeatmapModel({
  touchEvents,
  isGoalkeeper = false,
  teamName = null,
  teams = [],
  competitionLabel = "2025/26 · Premier League",
  neutralVenue = false,
}: HeatmapModelInput) {
  const [filter, setFilter] = useState<HeatmapFilter>("all");
  const [matchSel, setMatchSel] = useState<MatchSelection>("all");
  const [zone, setZone] = useState<number | null>(null);
  const [hoverZone, setHoverZone] = useState<number | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  /** Mobile only: the action chip inside an open zone. */
  const [act, setAct] = useState<Category | null>(null);
  /** Mobile only: which match group is expanded in the zone list. */
  const [openM, setOpenM] = useState<string | null>(null);

  /* ─── Source ─── */
  const safe = useMemo(
    () =>
      touchEvents.filter(
        (t): t is MatchSafe =>
          typeof t.home_team === "string" &&
          typeof t.away_team === "string" &&
          typeof t.match_date === "string",
      ),
    [touchEvents],
  );

  const all: Touch[] = useMemo(
    () =>
      safe.map((t, id) => {
        const sx = t.x;
        const sy = 100 - t.y;
        const col = Math.min(COLS - 1, Math.max(0, Math.floor((sx / 100) * COLS)));
        const row = Math.min(ROWS - 1, Math.max(0, Math.floor((sy / 100) * ROWS)));
        const f = eventToFilter(t.event_type);
        return {
          id,
          raw: t,
          sx,
          sy,
          row,
          col,
          cell: row * COLS + col,
          cat: f === "all" ? "other" : f,
          label: eventLabel(t.event_type),
          mk: `${t.home_team}|${t.away_team}|${t.match_date}`,
        };
      }),
    [safe],
  );

  const matchOptions = useMemo(() => extractMatches(safe, teamName, teams), [safe, teamName, teams]);
  const matchByKey = useMemo(() => new Map(matchOptions.map((m) => [m.key, m])), [matchOptions]);

  /* Match first, then corners out — the same order and the same corner rule
   * as TouchHeatmap, so the two cards' numbers agree. */
  const base = useMemo(
    () => all.filter((t) => (matchSel === "all" || t.mk === matchSel) && !isLikelyCornerKick(t.raw)),
    [all, matchSel],
  );
  const visible = useMemo(
    () => (filter === "all" ? base : base.filter((t) => t.cat === filter)),
    [base, filter],
  );

  const chips = useMemo(
    () =>
      FILTERS.map((f) => ({
        ...f,
        n: f.key === "all" ? base.length : base.filter((t) => t.cat === f.key).length,
      })),
    [base],
  );

  const stats = useMemo(() => {
    const s = computeStats(
      base.map((t) => t.raw),
      filter,
      isGoalkeeper,
    );
    return [
      { k: filter === "all" ? "touches" : FILTERS.find((f) => f.key === filter)!.label.toLowerCase(), v: String(s.total) },
      { k: "main zone", v: s.total ? s.mainZone : "—" },
      { k: "att. half", v: s.total ? `${s.attPct}%` : "—" },
    ];
  }, [base, filter, isGoalkeeper]);

  /* ─── Zones ─── */
  const cells = useMemo(() => {
    const total = visible.length || 1;
    const pts: Touch[][] = Array.from({ length: COLS * ROWS }, () => []);
    for (const t of visible) pts[t.cell].push(t);
    const maxN = Math.max(1, ...pts.map((p) => p.length));
    return pts.map((p, i) => {
      const row = Math.floor(i / COLS);
      const col = i % COLS;
      return {
        i,
        row,
        col,
        pts: p,
        n: p.length,
        share: p.length / total,
        /** 0..1 relative to the busiest zone — drives label opacity. */
        rel: p.length / maxN,
        name: `${ROW_NAMES[row]} · ${COL_NAMES[col]}`,
      };
    });
  }, [visible]);

  const zSel = zone === null ? null : cells[zone];

  const top = useMemo(
    () =>
      cells
        .filter((c) => c.n)
        .sort((a, b) => b.n - a.n)
        .slice(0, 5),
    [cells],
  );

  /** Zone touches in the order a reader expects: newest match first (the
   *  same order as the match chips), then by minute. */
  const matchOrder = useMemo(() => new Map(matchOptions.map((m, i) => [m.key, i])), [matchOptions]);
  const zoneRows = useMemo(
    () =>
      zSel
        ? [...zSel.pts].sort(
            (a, b) =>
              (matchOrder.get(a.mk) ?? 0) - (matchOrder.get(b.mk) ?? 0) || a.raw.minute - b.raw.minute,
          )
        : [],
    [zSel, matchOrder],
  );

  const selected = zoneRows.find((t) => t.id === sel) ?? null;

  /** Category counts inside the open zone, busiest first. */
  const mix = useMemo(() => {
    const c: Partial<Record<Category, number>> = {};
    for (const t of zoneRows) c[t.cat] = (c[t.cat] ?? 0) + 1;
    return (Object.entries(c) as [Category, number][]).sort((a, b) => b[1] - a[1]);
  }, [zoneRows]);

  /* ─── Mobile: zone touches grouped by match ───
   * `act` and `openM` survive a filter change (see pickFilter), so they can
   * name something the new filter has emptied — an action chip with no touches
   * left in this zone, or a match group that no longer exists. Rather than
   * reset them, ignore them while they don't apply: switching back to a
   * filter where they do brings them straight back. */
  const actEff = act !== null && zoneRows.some((t) => t.cat === act) ? act : null;
  const actPool = useMemo(
    () => (actEff ? zoneRows.filter((t) => t.cat === actEff) : zoneRows),
    [zoneRows, actEff],
  );
  const groups = useMemo(() => {
    const out: { m: MatchOption; pts: Touch[] }[] = [];
    for (const m of matchOptions) {
      const pts = actPool.filter((t) => t.mk === m.key);
      if (pts.length) out.push({ m, pts });
    }
    return out;
  }, [matchOptions, actPool]);
  /** The prev/next order on mobile: group by group, as the list reads. */
  const flat = useMemo(() => groups.flatMap((g) => g.pts), [groups]);
  const openMEff = openM !== null && groups.some((g) => g.m.key === openM) ? openM : null;

  /* ─── Touch detail ─── */
  const detail = (t: Touch | null) => {
    if (!t) return null;
    const m = matchByKey.get(t.mk);
    const venue = neutralVenue || !m ? "" : ` (${m.venue})`;
    const rows = [
      { k: "Action", v: t.label },
      { k: "Outcome", v: t.raw.outcome ?? "—" },
      { k: "Zone", v: classifyZone(t.raw.x, t.raw.y).full },
      { k: "Match", v: m ? `${m.opponentShort}${venue}` : "—" },
    ];
    if (t.raw.is_key_pass) rows.push({ k: "Key pass", v: "Yes" });
    if (t.raw.is_progressive) rows.push({ k: "Progressive", v: "Yes" });
    return {
      title: t.label,
      min: `${t.raw.minute}'`,
      col: CAT_COLOUR[t.cat],
      badge: m?.badgeUrl ?? null,
      match: m ? `vs ${m.opponentShort}${venue} · ${m.dateLabel}` : "",
      rows,
    };
  };

  /** "Pass · Successful" — the row label in both rails. */
  const rowLabel = (t: Touch) => (t.raw.outcome ? `${t.label} · ${t.raw.outcome}` : t.label);

  const navIn = (list: Touch[]) => {
    const i = selected ? list.findIndex((t) => t.id === selected.id) : -1;
    const n = list.length;
    return {
      pos: i >= 0 ? `${i + 1} of ${n}` : "",
      go: (d: number) => {
        if (!n) return;
        const next = list[(Math.max(i, 0) + d + n) % n];
        setSel(next.id);
        setOpenM(next.mk);
      },
    };
  };

  /* ─── Labels ─── */
  const active = matchSel === "all" ? null : matchByKey.get(matchSel) ?? null;
  const meta = `Heatmap · ${
    active
      ? `vs ${active.opponentShort}${neutralVenue ? "" : ` (${active.venue})`} · ${active.dateLabel}`
      : competitionLabel
  } · excl. corners`;

  /* ─── Transitions ─── */
  const resetDrill = () => {
    setSel(null);
    setHoverZone(null);
    setAct(null);
    setOpenM(null);
  };
  /* A filter change narrows WHAT is counted, not WHERE you are looking, so it
   * leaves the open zone, the picked touch, the action chip and the open match
   * group alone. Each re-derives against the new filter: `zSel` re-reads its
   * cell, `selected` is looked up in the new zone rows (null if the filter hid
   * it, back again if you undo the filter), and actEff / openMEff above drop
   * out while they don't apply. Only the hover goes — the pointer is on a chip,
   * not the pitch. The heat canvas does repaint, because it IS the filter's
   * output; nothing else about the card resets. */
  const pickFilter = (k: HeatmapFilter) => {
    setFilter(k);
    setHoverZone(null);
  };
  const pickMatch = (k: MatchSelection) => {
    setMatchSel(k);
    setHoverZone(null);
  };
  const pickZone = (i: number) => {
    if (!cells[i].n) return;
    setZone(i);
    resetDrill();
  };
  const backToZones = () => {
    setZone(null);
    resetDrill();
  };
  /** Mobile: pick a dot → open its match group too, and drop an action chip
   *  that would hide it. */
  const pickTouchMobile = (t: Touch) => {
    setSel(t.id);
    setOpenM(t.mk);
    if (actEff && actEff !== t.cat) setAct(null);
  };
  const pickAct = (c: Category | null) => {
    setAct(c);
    setSel(null);
    setOpenM(null);
  };
  const toggleGroup = (mk: string) => {
    setOpenM(openMEff === mk ? null : mk);
    setSel(null);
  };

  return {
    // data
    matchOptions,
    visible,
    chips,
    stats,
    cells,
    top,
    zSel,
    zoneRows,
    selected,
    mix,
    groups,
    flat,
    actPool,
    // state
    filter,
    matchSel,
    zone,
    hoverZone,
    sel,
    act: actEff,
    openM: openMEff,
    neutralVenue,
    meta,
    // helpers
    detail,
    rowLabel,
    navIn,
    // actions
    setHoverZone,
    setSel,
    pickFilter,
    pickMatch,
    pickZone,
    backToZones,
    pickTouchMobile,
    pickAct,
    toggleGroup,
  };
}

export type HeatmapModel = ReturnType<typeof useHeatmapModel>;
