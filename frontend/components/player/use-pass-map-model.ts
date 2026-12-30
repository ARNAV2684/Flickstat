"use client";

import { useMemo, useState } from "react";
import type { PassFilter, PassEvent } from "@/types/player";
import {
  extractMatches,
  type MatchOption,
  type MatchSelection,
  type TeamBadge,
} from "./match-filter-strip";
import {
  CORNER_CHIP_THRESHOLD,
  DEFAULT_ACCENT,
  FAIL_COL,
  NO_PASSES,
  RAW_LAYER_MAX,
  type Shaped,
  type ZoneStat,
  CELL_X,
  CELL_Y,
  COLS,
  matchKeyOf,
  shape,
  withAlpha,
  zoneName,
  zoneStats,
} from "./pass-map-geometry";

/* ═══════════════════════════════════════════════════════════
   PASS MAP — shared model

   Everything the desktop and mobile cards both need: filtering, the
   layer/zone/selection state machine, and the derived counts. Neither card
   owns any of this; they differ only in markup and projection.

   The two cards are BOTH mounted (the seam is CSS — see pass-map-flow.tsx),
   so each gets its own instance of this hook and its own independent state.
   That is deliberate: a phone never sees the desktop card's state and vice
   versa, so there is nothing to keep in sync.
   ═══════════════════════════════════════════════════════════ */

export type ZoneOutcome = "all" | "ok" | "fail";

/** The card's controls as a caller wants them on first render: the same keys
 *  and values as the card's own controls, nothing it cannot already show.
 *  Used by the viz API and embeds (lib/viz); the site never passes it, so its
 *  defaults are unchanged. The mobile card still forces zones on and the
 *  outcome split off, exactly as it does for a reader. */
export interface PassMapInitial {
  filter?: PassFilter;
  /** A key from matchOptions (`home|away|date`), or "all". */
  match?: MatchSelection;
  /** A zone index, 0..23: column + 6 * row, row 0 on the left touchline. */
  zone?: number | null;
  zoneOutcome?: ZoneOutcome;
  zonesOn?: boolean;
  /** One pass, by its WhoScored event id: picked, as a click on it does. */
  passId?: string | null;
}

export interface PassMapModelInput {
  passes: PassEvent[];
  teamColour: string | null;
  teamName: string | null;
  teams?: TeamBadge[];
  competitionLabel?: string;
  neutralVenue?: boolean;
  /**
   * Mobile drops two desktop affordances, per design 1c: there is no
   * zones on/off switch (zones are always on, because a bare pass is too
   * thin to tap) and no completed/unsuccessful split inside a zone (the
   * sheet lists every pass instead). Forcing both here keeps one state
   * machine rather than two.
   */
  variant: "desktop" | "mobile";
  initial?: PassMapInitial;
}

/** What both cards take — the switcher hands them the same object. The model
 *  itself has no use for `playerName`; only the card headers render it. */
export type PassMapCardProps = Omit<PassMapModelInput, "variant"> & {
  playerName: string;
};

export function usePassMapModel({
  passes,
  teamColour,
  teamName,
  teams = [],
  competitionLabel = "2025/26 · Premier League",
  neutralVenue = false,
  variant,
  initial,
}: PassMapModelInput) {
  const isMobile = variant === "mobile";

  const [filter, setFilter] = useState<PassFilter>(initial?.filter ?? "all");
  const [matchSel, setMatchSel] = useState<MatchSelection>(initial?.match ?? "all");
  const [zone, setZone] = useState<number | null>(initial?.zone ?? null);
  const [hoverZone, setHoverZone] = useState<number | null>(null);
  // shape() ids are list positions, so the event id maps to its index.
  const [sel, setSel] = useState<number | null>(() => {
    if (!initial?.passId) return null;
    const i = passes.findIndex((p) => p.event_id === initial.passId);
    return i >= 0 ? i : null;
  });
  const [zoneOutcomeRaw, setZoneOutcome] = useState<ZoneOutcome>(initial?.zoneOutcome ?? "all");
  const [zonesOnRaw, setZonesOn] = useState(initial?.zonesOn ?? true);

  const zonesOn = isMobile ? true : zonesOnRaw;
  const zoneOutcome: ZoneOutcome = isMobile ? "all" : zoneOutcomeRaw;

  const accent = teamColour || DEFAULT_ACCENT;

  /* ─── Source data ─── */
  const all = useMemo(() => shape(passes), [passes]);
  const matchOptions = useMemo(
    () => extractMatches(passes, teamName, teams),
    [passes, teamName, teams],
  );
  const matchFiltered = useMemo(
    () =>
      matchSel === "all" ? all : all.filter((s) => matchKeyOf(s.raw) === matchSel),
    [all, matchSel],
  );

  /* Corners are partitioned out of open play: a corner is a set-piece, and
   * mixing them into "all passes" skews both the flow arrows and the
   * accuracy line. They get their own layer instead. */
  const { openPlay, corners } = useMemo(() => {
    const op: Shaped[] = [];
    const co: Shaped[] = [];
    for (const p of matchFiltered) (p.corner ? co : op).push(p);
    return { openPlay: op, corners: co };
  }, [matchFiltered]);

  const seasonCorners = useMemo(
    () => all.reduce((n, p) => (p.corner ? n + 1 : n), 0),
    [all],
  );
  const showCornerChip = seasonCorners >= CORNER_CHIP_THRESHOLD;

  /* ─── Active layer ─── */
  const layer = useMemo(() => {
    if (filter === "corner") return corners;
    if (filter === "progressive") return openPlay.filter((p) => p.prog);
    if (filter === "key") return openPlay.filter((p) => p.keyP);
    return openPlay;
  }, [filter, openPlay, corners]);

  /* ─── Header stats — stable across layers ───
   * The chips carry per-layer counts, so the header stays the player's
   * overall open-play line and doesn't jump as you switch filters. */
  const stats = useMemo(() => {
    const n = openPlay.length;
    const ok = openPlay.filter((p) => p.ok).length;
    return [
      { k: "passes", v: String(n) },
      { k: "accuracy", v: `${n ? Math.round((ok / n) * 100) : 0}%` },
      { k: "prog.", v: String(openPlay.filter((p) => p.prog).length) },
      { k: "key", v: String(openPlay.filter((p) => p.keyP).length) },
    ];
  }, [openPlay]);

  const chips = useMemo(() => {
    const c: { key: PassFilter; label: string; n: number }[] = [
      { key: "all", label: "All passes", n: openPlay.length },
      {
        key: "progressive",
        label: "Progressive",
        n: openPlay.filter((p) => p.prog).length,
      },
      { key: "key", label: "Key passes", n: openPlay.filter((p) => p.keyP).length },
    ];
    if (showCornerChip)
      c.push({ key: "corner", label: "Corners", n: corners.length });
    return c;
  }, [openPlay, corners, showCornerChip]);

  /* ─── Mode ─── */
  const inZone = zonesOn && zone !== null;
  const few = layer.length <= RAW_LAYER_MAX;
  const mode: "flow" | "zone" | "passes" = !zonesOn
    ? "passes"
    : inZone
      ? "zone"
      : few
        ? "passes"
        : "flow";

  /* ─── Zone drill-down ─── */
  const zoneAll = useMemo(
    () =>
      inZone
        ? layer
            .filter((p) => p.cell === zone)
            .sort((a, b) => a.raw.minute - b.raw.minute)
        : NO_PASSES,
    [inZone, layer, zone],
  );
  const zoneRows = useMemo(
    () =>
      zoneOutcome === "all"
        ? zoneAll
        : zoneAll.filter((p) => (zoneOutcome === "ok" ? p.ok : !p.ok)),
    [zoneAll, zoneOutcome],
  );

  /* Passes drawn individually. Empty in flow mode — that's the whole point:
   * the zone arrows stand in for them until you open a zone. */
  const shown = useMemo(
    () => (mode === "zone" ? zoneRows : mode === "passes" ? layer : NO_PASSES),
    [mode, zoneRows, layer],
  );

  const stats24: ZoneStat[] = useMemo(() => zoneStats(layer), [layer]);

  /* ─── Selection ─── */
  const selected = sel === null ? null : shown.find((p) => p.id === sel) ?? null;
  const navIndex = selected ? shown.findIndex((p) => p.id === selected.id) : -1;
  const step = (d: number) => {
    if (!shown.length) return;
    const next = shown[(Math.max(navIndex, 0) + d + shown.length) % shown.length];
    setSel(next.id);
  };

  /* ─── Zone panel ─── */
  const zoneInfo = useMemo(() => {
    if (!inZone || zone === null) return null;
    const c = zone % COLS;
    const r = Math.floor(zone / COLS);
    const name = zoneName(c * CELL_X + CELL_X / 2, r * CELL_Y + CELL_Y / 2);
    const ok = zoneAll.filter((p) => p.ok).length;
    const dest: Record<string, number> = {};
    for (const p of zoneRows) dest[p.to] = (dest[p.to] || 0) + 1;
    return {
      name,
      summary: `${zoneAll.length} passes · ${
        zoneAll.length ? Math.round((ok / zoneAll.length) * 100) : 0
      }%`,
      chips: (
        [
          ["all", "All", zoneAll.length, "rgba(255,255,255,0.4)"],
          ["ok", "Completed", zoneAll.filter((p) => p.ok).length, accent],
          ["fail", "Unsuccessful", zoneAll.filter((p) => !p.ok).length, FAIL_COL],
        ] as const
      ).filter(([k, , n]) => k === "all" || n > 0),
      dest: Object.entries(dest)
        .sort((x, y) => y[1] - x[1])
        .slice(0, 2)
        .map(([n, v]) => ({
          name: n,
          pct: `${Math.round((v / (zoneRows.length || 1)) * 100)}%`,
        })),
    };
  }, [inZone, zone, zoneAll, zoneRows, accent]);

  /* ─── Direction split ─── */
  const dirSplit = useMemo(() => {
    let f = 0;
    let s = 0;
    let b = 0;
    for (const p of layer) {
      const dx = p.ex - p.sx;
      const dy = Math.abs(p.ey - p.sy);
      if (dx > 2 && dx > dy * 0.5) f++;
      else if (dx < -2 && -dx > dy * 0.5) b++;
      else s++;
    }
    const n = layer.length || 1;
    return [
      { k: "Forward", raw: f, bar: accent },
      { k: "Sideways", raw: s, bar: withAlpha(accent, 0.5) },
      { k: "Backward", raw: b, bar: "rgba(255,255,255,0.25)" },
    ].map((d) => ({ ...d, v: `${Math.round((d.raw / n) * 100)}%` }));
  }, [layer, accent]);

  /* ─── Labels ─── */
  const activeMatch: MatchOption | undefined =
    matchSel === "all" ? undefined : matchOptions.find((m) => m.key === matchSel);

  const meta = activeMatch
    ? `${competitionLabel} · vs ${activeMatch.opponentShort}${
        neutralVenue ? "" : ` (${activeMatch.venue})`
      }`
    : `${competitionLabel} · ${matchOptions.length} ${
        matchOptions.length === 1 ? "match" : "matches"
      }`;

  /** "vs Arsenal (H) · 19 Sept" for the selected pass's fixture */
  const selFixture = (() => {
    if (!selected) return "";
    const m = matchOptions.find((o) => o.key === matchKeyOf(selected.raw));
    if (!m) return "";
    return `vs ${m.opponentShort}${neutralVenue ? "" : ` (${m.venue})`} · ${m.dateLabel}`;
  })();

  const selTitle = selected
    ? selected.corner
      ? "Corner"
      : selected.keyP
        ? "Key pass"
        : selected.prog
          ? "Progressive pass"
          : "Pass"
    : mode === "flow"
      ? "Pick a zone"
      : "Pick a pass";

  /** Who received the selected pass (inferred at ingest, PR #231). Null is a
   *  real answer — unsuccessful pass, a competition without receivers yet, an
   *  unmapped player or an ambiguous duel — so both cards render nothing for
   *  it rather than an "Unknown" on every pass. */
  const selReceiver = selected?.raw.receiver_name ?? null;

  /** Rows for the detail panel — two columns, only what we actually store. */
  const selRows = selected
    ? [
        {
          k: "Outcome",
          v: selected.ok ? "Completed" : "Unsuccessful",
          fg: selected.ok ? "#4CAF50" : "#F4675C",
        },
        {
          k: "Distance",
          v: `${Math.round(selected.dist)} m`,
          fg: "rgba(255,255,255,0.82)",
        },
        ...(selected.prog && selTitle !== "Progressive pass"
          ? [{ k: "Progressive", v: "Yes", fg: accent }]
          : []),
        ...(selected.keyP && selTitle !== "Key pass"
          ? [{ k: "Key pass", v: "Yes", fg: "#FF4F38" }]
          : []),
      ]
    : [];

  /* ─── Transitions ─── */
  const pickFilter = (k: PassFilter) => {
    setFilter(k);
    setZone(null);
    setSel(null);
    setZoneOutcome("all");
  };
  const pickMatch = (k: MatchSelection) => {
    setMatchSel(k);
    setZone(null);
    setSel(null);
    setZoneOutcome("all");
  };
  const pickZone = (i: number, n: number) => {
    if (!n) return;
    setZone(zone === i ? null : i);
    setSel(null);
    setHoverZone(null);
    setZoneOutcome("all");
  };
  const clearZone = () => {
    setZone(null);
    setSel(null);
    setZoneOutcome("all");
  };
  const toggleZones = () => {
    setZonesOn(!zonesOn);
    setZone(null);
    setSel(null);
    setHoverZone(null);
    setZoneOutcome("all");
  };

  return {
    accent,
    // data
    matchOptions,
    layer,
    shown,
    stats,
    chips,
    stats24,
    zoneAll,
    zoneRows,
    zoneInfo,
    dirSplit,
    // state
    filter,
    matchSel,
    zone,
    hoverZone,
    sel,
    selected,
    navIndex,
    zonesOn,
    zoneOutcome,
    inZone,
    few,
    mode,
    // labels
    meta,
    selFixture,
    selTitle,
    selRows,
    selReceiver,
    // actions
    setHoverZone,
    setSel,
    setZoneOutcome,
    pickFilter,
    pickMatch,
    pickZone,
    clearZone,
    toggleZones,
    step,
  };
}

export type PassMapModel = ReturnType<typeof usePassMapModel>;
