"use client";

import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import type { SeasonScatterPlayer } from "@/types/player";
import { LeagueFilter } from "@/components/ui/league-filter";
import { LeagueBadge } from "@/components/home/league-badge";
import { useLeagueScope } from "@/lib/home/league-scope";
import { LeagueTick, LeagueRule } from "@/components/home/league-accent";

interface Props {
  /**
   * Every player in the competition the route is for, already scoped to it
   * server-side. Switching the league filter navigates, so this arrives
   * re-fetched rather than being filtered down here.
   */
  players: SeasonScatterPlayer[];
  /** Season being shown, e.g. "2026/27". Was hardcoded to "2025/26". */
  seasonLabel?: string;
}

/* ══════════════════════════════════════════════════════════════════════
   Stat axis options
   ══════════════════════════════════════════════════════════════════════ */
type StatKey =
  | "goals"
  | "npg"
  | "assists"
  | "npxg"
  | "xa"
  | "key_passes"
  | "xg_chain"
  | "xg_buildup"
  | "rating"
  | "minutes"
  | "market_value";

const STAT_OPTIONS: { value: StatKey; label: string; per90: boolean }[] = [
  { value: "goals", label: "Goals", per90: true },
  { value: "npg", label: "Non-Pen Goals", per90: true },
  { value: "assists", label: "Assists", per90: true },
  { value: "npxg", label: "Non-Pen xG", per90: true },
  { value: "xa", label: "Expected Assists", per90: true },
  { value: "key_passes", label: "Key Passes", per90: true },
  { value: "xg_chain", label: "xG Chain", per90: true },
  { value: "xg_buildup", label: "xG Buildup", per90: true },
  { value: "rating", label: "Rating (WS)", per90: false },
  { value: "minutes", label: "Minutes", per90: false },
  { value: "market_value", label: "Market Value", per90: false },
];

const LABELS: Record<StatKey, string> = {
  goals: "Goals",
  npg: "NP Goals",
  assists: "Assists",
  npxg: "NP xG",
  xa: "xA",
  key_passes: "Key Passes",
  xg_chain: "xG Chain",
  xg_buildup: "xG Buildup",
  rating: "Rating",
  minutes: "Minutes",
  market_value: "Market Value",
};

/** Extract the raw numeric value (total, not per-90) for a player + stat */
function rawValue(p: SeasonScatterPlayer, k: StatKey): number {
  switch (k) {
    case "goals":        return Number(p.goals_us ?? 0);
    case "npg":          return Number(p.npg_us ?? 0);
    case "assists":      return Number(p.assists_us ?? 0);
    case "npxg":         return Number(p.npxg_us ?? 0);
    case "xa":           return Number(p.xa_us ?? 0);
    case "key_passes":   return Number(p.key_passes_us ?? 0);
    case "xg_chain":     return Number(p.xg_chain_us ?? 0);
    case "xg_buildup":   return Number(p.xg_buildup_us ?? 0);
    case "rating":       return Number(p.overall_rating_ws ?? 0);
    case "minutes":      return Number(p.minutes_us ?? 0);
    case "market_value": return Number(p.market_value_eur ?? 0);
  }
}

/** Per-90 or total, depending on toggle and stat type */
function statValue(p: SeasonScatterPlayer, k: StatKey, per90: boolean): number {
  const raw = rawValue(p, k);
  const opt = STAT_OPTIONS.find((o) => o.value === k);
  if (!per90 || !opt?.per90) return raw;
  const mins = Number(p.minutes_us ?? 0);
  if (mins <= 0) return 0;
  return (raw / mins) * 90;
}

/** Format the value for display: 2 decimals for per-90 + floats, integers otherwise */
function fmtValue(v: number, k: StatKey, per90: boolean): string {
  if (k === "market_value") {
    // €123.5m / €500k
    if (v >= 1_000_000) return `€${(v / 1_000_000).toFixed(1)}m`;
    if (v >= 1_000)      return `€${(v / 1_000).toFixed(0)}k`;
    return `€${v}`;
  }
  if (k === "rating")  return v.toFixed(2);
  if (k === "minutes") return Math.round(v).toString();
  const opt = STAT_OPTIONS.find((o) => o.value === k);
  if (per90 && opt?.per90) return v.toFixed(2);
  // Totals: integers for counting stats, 2dp for xG-family floats
  if (["goals", "npg", "assists", "key_passes"].includes(k)) return Math.round(v).toString();
  return v.toFixed(2);
}

/* ══════════════════════════════════════════════════════════════════════
   Story presets
   ══════════════════════════════════════════════════════════════════════ */
interface StoryPreset {
  label: string;
  x: StatKey;
  y: StatKey;
  per90: boolean;
  position?: PositionFilter;
  quadrants: [string, string, string, string]; // [TR, TL, BR, BL]
}

const PRESETS: StoryPreset[] = [
  {
    label: "Golden Boot",
    x: "npxg",
    y: "npg",
    per90: false,
    quadrants: ["Clinical Star", "Overachievers", "Wasteful Striker", "Peripheral"],
  },
  {
    label: "Creators",
    x: "key_passes",
    y: "xa",
    per90: false,
    quadrants: ["Elite Creator", "Quality Over Quantity", "Volume Passer", "Low Impact"],
  },
  {
    label: "Clinical",
    x: "npxg",
    y: "goals",
    per90: true,
    quadrants: ["Elite Scorer", "Overachievers", "Wasteful", "Low Threat"],
  },
  {
    label: "Complete",
    x: "xg_chain",
    y: "rating",
    per90: false,
    quadrants: ["Superstar", "Steady", "Involved", "Rotation"],
  },
  {
    label: "Value",
    x: "market_value",
    y: "goals",
    per90: false,
    quadrants: ["Rightly Priced", "Bargain", "Overvalued", "Cheap & Quiet"],
  },
];

/* ══════════════════════════════════════════════════════════════════════
   Filters
   ══════════════════════════════════════════════════════════════════════ */
type PositionFilter = "ALL" | "GK" | "DEF" | "MID" | "FWD";

const POSITION_OPTIONS: { value: PositionFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "FWD", label: "FWD" },
  { value: "MID", label: "MID" },
  { value: "DEF", label: "DEF" },
  { value: "GK",  label: "GK" },
];

/* ══════════════════════════════════════════════════════════════════════
   SVG layout
   ══════════════════════════════════════════════════════════════════════ */
const CW = 420;
const CH = 340;
const ML = 46;
const MR = 18;
const MT = 14;
const MB = 38;
const PW = CW - ML - MR;
const PH = CH - MT - MB;

const SELECT_ARROW = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='rgba(var(--fs-ink-rgb),0.15)' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E")`;

/* ══════════════════════════════════════════════════════════════════════
   Component
   ══════════════════════════════════════════════════════════════════════ */
export function SeasonPlayerScatter({ players, seasonLabel = "2025/26" }: Props) {
  /* ── League scope ──
     The scatter plots a population against itself — axis domains, quadrant
     lines and the team rail all derive from whoever is in the set — so it's
     comparative within a closed set and carries a league filter alongside its
     existing axis/position/team controls. The filter navigates rather than
     filtering in place, so `players` is already this league's population and
     every downstream memo re-derives from it. */
  const { league, setLeague } = useLeagueScope();

  /* ── Slider ceiling, from the data ──
     Was a fixed 2700' (thirty games). Two matchdays into 2026/27 the whole
     population sits under 180', so all but the first inch of the track did
     nothing, and the 450' default landed past the end of it — every player
     filtered out, an empty chart under a "0 of 350 players" caption.

     Rounding up to the next whole game keeps the stops meaningful (one notch
     is one match) and grows the useful range as the season does, so the
     control becomes a real noise filter later without needing to be touched
     again. */
  const minutesCeiling = useMemo(() => {
    const highest = players.reduce(
      (acc, p) => Math.max(acc, Number(p.minutes_us ?? 0)),
      0,
    );
    return Math.max(90, Math.ceil(highest / 90) * 90);
  }, [players]);

  const [xKey, setXKey] = useState<StatKey>("npxg");
  const [yKey, setYKey] = useState<StatKey>("npg");
  const [per90, setPer90] = useState<boolean>(false);
  const [positionFilter, setPositionFilter] = useState<PositionFilter>("ALL");
  const [teamFilter, setTeamFilter] = useState<string | null>(null); // team_name, null = all
  /* Starts at zero deliberately: early in a season a floor hides everyone.
     Raise it from the slider once there are enough minutes for a floor to be
     removing noise rather than removing the league. */
  const [minMinutes, setMinMinutes] = useState<number>(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [tipPos, setTipPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [pinned, setPinned] = useState<string[]>([]); // lens_player_ids, max 2
  const [zoom, setZoom] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const isDraggingRef = useRef<boolean>(false);

  /* ── Switching league replaces the whole population ──
     Team filter, selection and pins all point at players that no longer exist,
     so clear them. Adjusted during render rather than in an effect (React's
     "adjusting state when a prop changes" pattern) — an effect here would
     render one frame with a stale team filter matching nobody, i.e. a visibly
     empty plot. */
  const [prevLeague, setPrevLeague] = useState(league);
  if (prevLeague !== league) {
    setPrevLeague(league);
    setTeamFilter(null);
    setSelected(null);
    setPinned([]);
    // The ceiling is data-derived, so the new league's may be lower than the
    // floor carried over from the old one — which would filter out every
    // player and leave a slider pinned past the end of its own track.
    if (minMinutes > minutesCeiling) setMinMinutes(0);
  }

  /* ── Zoom levels and handlers ── */
  const ZOOM_LEVELS = [1, 1.5, 2, 3, 4, 6];
  const canZoomIn = zoom < ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
  const canZoomOut = zoom > ZOOM_LEVELS[0];
  const zoomIn = useCallback(() => {
    setZoom((z) => ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, ZOOM_LEVELS.indexOf(z) + 1)]);
  }, [ZOOM_LEVELS]);
  const zoomOut = useCallback(() => {
    setZoom((z) => ZOOM_LEVELS[Math.max(0, ZOOM_LEVELS.indexOf(z) - 1)]);
  }, [ZOOM_LEVELS]);

  /* ── Reset zoom + pan whenever the plotted data fundamentally changes ── */
  useEffect(() => {
    setZoom(1);
    setPanOffset({ dx: 0, dy: 0 });
  }, [xKey, yKey, per90, positionFilter, teamFilter, minMinutes, activePreset, league]);


  /* ── Reset pan when zoom goes back to 1× — nothing to pan anymore ── */
  useEffect(() => {
    if (zoom === 1) setPanOffset({ dx: 0, dy: 0 });
  }, [zoom]);


  /* ── Team list (derived from full player pool, not filtered set) ── */
  const teamOptions = useMemo(() => {
    const seen = new Map<string, { name: string; badge_url: string | null; colour_primary: string | null }>();
    for (const p of players) {
      if (!p.team_name) continue;
      if (!seen.has(p.team_name)) {
        seen.set(p.team_name, {
          name: p.team_name,
          badge_url: p.badge_url,
          colour_primary: p.colour_primary,
        });
      }
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [players]);

  /* ── Filtering (position + team + minutes) ── */
  const filtered = useMemo(() => {
    return players.filter((p) => {
      if ((p.minutes_us ?? 0) < minMinutes) return false;
      if (positionFilter !== "ALL" && p.position_cat !== positionFilter) return false;
      if (teamFilter !== null && p.team_name !== teamFilter) return false;
      return true;
    });
  }, [players, positionFilter, teamFilter, minMinutes]);

  /* ── Axis scales — computed from filtered set ── */
  const xMax = useMemo(() => {
    const vals = filtered.map((p) => statValue(p, xKey, per90));
    return Math.max(0.1, ...vals) * 1.12;
  }, [filtered, xKey, per90]);

  const yMax = useMemo(() => {
    const vals = filtered.map((p) => statValue(p, yKey, per90));
    return Math.max(0.1, ...vals) * 1.12;
  }, [filtered, yKey, per90]);

  const sx = useCallback((v: number) => ML + (v / xMax) * PW, [xMax]);
  const sy = useCallback((v: number) => MT + PH - (v / yMax) * PH, [yMax]);

  /* ── Zoom transform ──
   * Always scales around the plot centre. Dot/label sizes stay constant —
   * only positions spread apart, which separates dense clusters. Use pan
   * (drag) to navigate once zoomed in; selecting a player just highlights
   * them without shifting the view.
   */
  const ZOOM_CX = ML + PW / 2;
  const ZOOM_CY = MT + PH / 2;

  const zx = useCallback(
    (cx: number) => (cx - ZOOM_CX) * zoom + ZOOM_CX + panOffset.dx,
    [zoom, ZOOM_CX, panOffset.dx],
  );
  const zy = useCallback(
    (cy: number) => (cy - ZOOM_CY) * zoom + ZOOM_CY + panOffset.dy,
    [zoom, ZOOM_CY, panOffset.dy],
  );

  const xMean = useMemo(
    () => (filtered.length ? filtered.reduce((s, p) => s + statValue(p, xKey, per90), 0) / filtered.length : 0),
    [filtered, xKey, per90],
  );
  const yMean = useMemo(
    () => (filtered.length ? filtered.reduce((s, p) => s + statValue(p, yKey, per90), 0) / filtered.length : 0),
    [filtered, yKey, per90],
  );

  /* ── Outlier threshold for label display ── */
  const xThresh = useMemo(() => {
    const raw = Math.max(0.1, ...filtered.map((p) => statValue(p, xKey, per90)));
    return raw * 0.78;
  }, [filtered, xKey, per90]);
  const yThresh = useMemo(() => {
    const raw = Math.max(0.1, ...filtered.map((p) => statValue(p, yKey, per90)));
    return raw * 0.78;
  }, [filtered, yKey, per90]);

  const maxMinutes = useMemo(
    () => Math.max(1, ...filtered.map((p) => p.minutes_us ?? 0)),
    [filtered],
  );

  /* ── Layout outlier labels with vertical collision avoidance ──
     Positions are computed in zoomed screen space. After a downward sweep
     we run an upward sweep that clamps labels to the plot bottom, so
     dense clusters at the bottom (common when "minutes" is on an axis)
     push UP instead of spilling below the x-axis.
  */
  const labelPositions = useMemo(() => {
    type Pos = { id: string; cx: number; cy: number; labelY: number };
    const out: Pos[] = [];
    const plotTop = MT + 10;
    const plotBottom = MT + PH - 4;
    filtered.forEach((p) => {
      const xv = statValue(p, xKey, per90);
      const yv = statValue(p, yKey, per90);
      if (xv < xThresh && yv < yThresh) return;
      const cx = zx(sx(xv));
      const cy = zy(sy(yv));
      // Skip dots that have been zoomed outside the plot area — their
      // labels would be clipped anyway.
      if (cx < ML || cx > ML + PW || cy < MT || cy > MT + PH) return;
      out.push({ id: p.lens_player_id, cx, cy, labelY: cy - 8 });
    });
    out.sort((a, b) => a.cy - b.cy);
    const MIN_GAP = 11;
    // Downward sweep — push labels down to avoid overlap
    for (let i = 1; i < out.length; i++) {
      const prev = out[i - 1];
      const cur = out[i];
      if (Math.abs(cur.cx - prev.cx) < 40 && cur.labelY - prev.labelY < MIN_GAP) {
        cur.labelY = prev.labelY + MIN_GAP;
      }
    }
    // Upward sweep — clamp labels that spilled past the plot bottom, and
    // push previous labels up to keep the min gap.
    for (let i = out.length - 1; i >= 0; i--) {
      if (out[i].labelY > plotBottom) out[i].labelY = plotBottom;
      if (i > 0) {
        const prev = out[i - 1];
        const cur = out[i];
        if (Math.abs(cur.cx - prev.cx) < 40 && cur.labelY - prev.labelY < MIN_GAP) {
          prev.labelY = cur.labelY - MIN_GAP;
        }
      }
    }
    // Final top clamp — in case the upward sweep pushed the topmost label above plot top
    for (let i = 0; i < out.length; i++) {
      if (out[i].labelY < plotTop) out[i].labelY = plotTop;
    }
    return new Map(out.map((p) => [p.id, p.labelY]));
  }, [filtered, zx, zy, sx, sy, xKey, yKey, per90, xThresh, yThresh]);

  /* ── Hit-target ordering: higher-minutes players claim overlapping taps ── */
  const hitOrder = useMemo(() => {
    return [...filtered]
      .map((p, i) => ({ p, i }))
      .sort((a, b) => (a.p.minutes_us ?? 0) - (b.p.minutes_us ?? 0))
      .map((entry) => entry.p.lens_player_id);
  }, [filtered]);

  /* ── Render order: selected + pinned on top ── */
  const renderOrder = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const aSel = a.lens_player_id === selected ? 2 : pinned.includes(a.lens_player_id) ? 1 : 0;
      const bSel = b.lens_player_id === selected ? 2 : pinned.includes(b.lens_player_id) ? 1 : 0;
      return aSel - bSel;
    });
  }, [filtered, selected, pinned]);

  const currentPreset = PRESETS.find(
    (p) => p.label === activePreset && p.x === xKey && p.y === yKey && p.per90 === per90,
  );

  /* ── Handlers ── */
  const handleHover = useCallback(
    (id: string, _e: React.MouseEvent) => {
      setHovered(id);
      const wrap = wrapRef.current;
      const svgEl = svgRef.current;
      if (!wrap || !svgEl) return;

      const wrapR = wrap.getBoundingClientRect();
      const svgR = svgEl.getBoundingClientRect();
      const scX = svgR.width / CW;
      const scY = svgR.height / CH;
      const p = filtered.find((pl) => pl.lens_player_id === id);
      if (!p) return;
      const cx = zx(sx(statValue(p, xKey, per90)));
      const cy = zy(sy(statValue(p, yKey, per90)));

      let left = (svgR.left - wrapR.left) + cx * scX + 16;
      const top = (svgR.top - wrapR.top) + cy * scY - 20;
      if (left > wrapR.width - 160) left = (svgR.left - wrapR.left) + cx * scX - 175;

      setTipPos({ left, top });
    },
    [filtered, xKey, yKey, per90, sx, sy, zx, zy],
  );

  const handleDotClick = (id: string) => {
    // Suppress dot selection if the click ended a pan drag.
    if (isDraggingRef.current) return;
    if (compareMode) {
      setPinned((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id); // un-pin
        if (prev.length >= 2) return [prev[1], id]; // drop oldest
        return [...prev, id];
      });
      return;
    }
    setSelected(selected === id ? null : id);
  };

  /* ── Pan via drag (active only when zoomed in) ── */
  const DRAG_THRESHOLD = 4; // pixels
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (zoom <= 1) return;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: panOffset.dx,
      panY: panOffset.dy,
    };
    isDraggingRef.current = false;
  }, [zoom, panOffset]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    const start = dragStartRef.current;
    if (!start) return;
    const pxDx = e.clientX - start.x;
    const pxDy = e.clientY - start.y;
    if (!isDraggingRef.current) {
      if (pxDx * pxDx + pxDy * pxDy < DRAG_THRESHOLD * DRAG_THRESHOLD) return;
      isDraggingRef.current = true;
    }
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    // Convert screen-pixel movement into viewBox units so pan tracks the cursor
    const sx = CW / rect.width;
    const sy = CH / rect.height;
    setPanOffset({ dx: start.panX + pxDx * sx, dy: start.panY + pxDy * sy });
  }, []);

  const endDrag = useCallback(() => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    // Leave isDraggingRef true briefly so the synthetic click fired after
    // pointerup on the hit area is suppressed, then reset on next frame.
    if (isDraggingRef.current) {
      requestAnimationFrame(() => {
        isDraggingRef.current = false;
      });
    }
  }, []);

  const handlePreset = (preset: StoryPreset) => {
    setXKey(preset.x);
    setYKey(preset.y);
    setPer90(preset.per90);
    setActivePreset(preset.label);
    setSelected(null);
    if (preset.position) setPositionFilter(preset.position);
  };

  const handleAxisChange = (axis: "x" | "y", val: StatKey) => {
    if (axis === "x") setXKey(val);
    else setYKey(val);
    setActivePreset(null);
    setSelected(null);
  };

  const toggleCompareMode = () => {
    setCompareMode((m) => {
      if (m) setPinned([]);
      return !m;
    });
    setSelected(null);
  };

  const handleTeamSelect = (team: string | null) => {
    setTeamFilter(team);
    setSelected(null);
    // Drop any pinned players whose team no longer matches
    if (team !== null) {
      setPinned((prev) => prev.filter((id) => players.find((p) => p.lens_player_id === id)?.team_name === team));
    }
    setActivePreset(null);
  };

  /* ── Derived: selected and pinned players for overlays ── */
  const selectedPlayer = useMemo(
    () => (selected ? filtered.find((p) => p.lens_player_id === selected) : null),
    [filtered, selected],
  );
  const hoveredPlayer = useMemo(
    () => (hovered ? filtered.find((p) => p.lens_player_id === hovered) : null),
    [filtered, hovered],
  );
  const pinnedPlayers = useMemo(
    () => pinned.map((id) => filtered.find((p) => p.lens_player_id === id)).filter(Boolean) as SeasonScatterPlayer[],
    [filtered, pinned],
  );

  /* ── Insight line ── */
  const insightPlayer = selectedPlayer ?? (pinnedPlayers.length === 1 ? pinnedPlayers[0] : null);

  /* ── Early empty guard (after all hooks) ── */
  if (!players.length) return null;

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      {/* ── Header ── */}
      <div className="px-5 pt-5 relative z-[1]">
        {/* Title + league. The league name lives in the badge (desktop) or
            the filter (mobile, until the league pill lands) rather than the
            title, so the two can't drift out of sync. */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <LeagueTick />
            <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
              Season Player Comparison &middot; {seasonLabel}
            </p>
          </div>
          <LeagueFilter
            variant="compact"
            value={league}
            onChange={setLeague}
            label="Filter the player comparison by league"
            className="md:hidden"
          />
          <LeagueBadge className="hidden md:inline-flex" />
        </div>
        <LeagueRule className="mb-2.5" />

        <p className="text-[12.5px] text-text-primary/55 font-medium leading-snug mb-1">
          Compare every player on any two metrics. Tap a story preset to jump to a narrative, or pick your own axes.
        </p>
        <p className="font-mono text-[10px] text-text-primary/25 font-medium tracking-[1px] mb-2">
          {filtered.length} of {players.length} players &middot; min {minMinutes}&apos;
          {teamFilter ? ` · ${teamFilter} only` : ""}
          {positionFilter !== "ALL" ? ` · ${positionFilter}` : ""}
        </p>
      </div>

      {/* ── Preset pills ── */}
      <div className="flex gap-1.5 px-5 pb-2.5 pt-1 relative z-10 flex-wrap">
        {PRESETS.map((preset) => {
          const isActive =
            activePreset === preset.label && xKey === preset.x && yKey === preset.y && per90 === preset.per90;
          return (
            <button
              key={preset.label}
              onClick={() => handlePreset(preset)}
              className="px-2.5 py-1.5 rounded-full text-[9.5px] font-bold uppercase tracking-[1px] border transition-all"
              style={{
                background: isActive ? "rgba(var(--fs-ink-rgb),0.08)" : "rgba(var(--fs-ink-rgb),0.02)",
                borderColor: isActive ? "rgba(var(--fs-ink-rgb),0.16)" : "rgba(var(--fs-ink-rgb),0.06)",
                color: isActive ? "rgba(var(--fs-ink-rgb),0.85)" : "rgba(var(--fs-ink-rgb),0.5)",
              }}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* ── Axis selectors ── */}
      <div className="flex gap-2 px-5 pb-2.5 relative z-10">
        <div className="flex-1 flex flex-col gap-1">
          <span className="font-mono text-[10px] font-bold tracking-[1.5px] text-text-primary/45 uppercase">X Axis</span>
          <select
            value={xKey}
            onChange={(e) => handleAxisChange("x", e.target.value as StatKey)}
            className="w-full px-2.5 py-2 rounded-[10px] bg-text-primary/[0.025] border border-text-primary/[0.05] text-text-primary/75 text-[10.5px] font-semibold appearance-none cursor-pointer focus:outline-none focus:border-text-primary/[0.1] transition-all"
            style={{ backgroundImage: SELECT_ARROW, backgroundRepeat: "no-repeat", backgroundPosition: "right 8px center" }}
          >
            {STAT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value} className="bg-[#141418] text-white/70">{o.label}</option>
            ))}
          </select>
        </div>
        <div className="flex-1 flex flex-col gap-1">
          <span className="font-mono text-[10px] font-bold tracking-[1.5px] text-text-primary/45 uppercase">Y Axis</span>
          <select
            value={yKey}
            onChange={(e) => handleAxisChange("y", e.target.value as StatKey)}
            className="w-full px-2.5 py-2 rounded-[10px] bg-text-primary/[0.025] border border-text-primary/[0.05] text-text-primary/75 text-[10.5px] font-semibold appearance-none cursor-pointer focus:outline-none focus:border-text-primary/[0.1] transition-all"
            style={{ backgroundImage: SELECT_ARROW, backgroundRepeat: "no-repeat", backgroundPosition: "right 8px center" }}
          >
            {STAT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value} className="bg-[#141418] text-white/70">{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Per-90 toggle + Compare toggle ── */}
      <div className="flex gap-2 px-5 pb-2.5 relative z-10">
        <button
          onClick={() => { setPer90((p) => !p); setActivePreset(null); }}
          className="flex-1 px-2.5 py-1.5 rounded-[8px] text-[10px] font-bold border transition-all"
          style={{
            background: per90 ? "rgba(var(--fs-ink-rgb),0.08)" : "rgba(var(--fs-ink-rgb),0.02)",
            borderColor: per90 ? "rgba(var(--fs-ink-rgb),0.16)" : "rgba(var(--fs-ink-rgb),0.05)",
            color: per90 ? "rgba(var(--fs-ink-rgb),0.85)" : "rgba(var(--fs-ink-rgb),0.5)",
          }}
        >
          {per90 ? "PER 90 ON" : "TOTALS"}
        </button>
        <button
          onClick={toggleCompareMode}
          className="flex-1 px-2.5 py-1.5 rounded-[8px] text-[10px] font-bold border transition-all"
          style={{
            background: compareMode ? "rgba(var(--fs-ink-rgb),0.08)" : "rgba(var(--fs-ink-rgb),0.02)",
            borderColor: compareMode ? "rgba(var(--fs-ink-rgb),0.18)" : "rgba(var(--fs-ink-rgb),0.05)",
            color: compareMode ? "rgba(var(--fs-ink-rgb),0.9)" : "rgba(var(--fs-ink-rgb),0.5)",
          }}
        >
          {compareMode ? `COMPARE · ${pinned.length}/2` : "COMPARE"}
        </button>
      </div>

      {/* ── Position filter pills ── */}
      <div className="flex gap-1 px-5 pb-2.5 relative z-10">
        {POSITION_OPTIONS.map((opt) => {
          const isActive = positionFilter === opt.value;
          return (
            <button
              key={opt.value}
              onClick={() => { setPositionFilter(opt.value); setSelected(null); }}
              className="flex-1 py-1.5 rounded-[7px] text-[10px] font-bold border transition-all"
              style={{
                background: isActive ? "rgba(var(--fs-ink-rgb),0.07)" : "rgba(var(--fs-ink-rgb),0.02)",
                borderColor: isActive ? "rgba(var(--fs-ink-rgb),0.14)" : "rgba(var(--fs-ink-rgb),0.05)",
                color: isActive ? "rgba(var(--fs-ink-rgb),0.85)" : "rgba(var(--fs-ink-rgb),0.45)",
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* ── Team filter rail (horizontally scrollable) ── */}
      <div className="pb-2.5 relative z-10">
        <div className="flex items-center justify-between px-5 mb-1.5">
          <span className="font-mono text-[10px] font-bold tracking-[1.5px] text-text-primary/45 uppercase">Team</span>
          {teamFilter && (
            <button
              onClick={() => handleTeamSelect(null)}
              className="font-mono text-[10px] font-bold tracking-[1px] text-text-primary/55 hover:text-text-primary/85 transition-colors uppercase"
            >
              clear
            </button>
          )}
        </div>
        <div
          className="flex gap-1.5 overflow-x-auto pl-5 pr-5 pb-1 [&::-webkit-scrollbar]:hidden"
          style={{
            scrollbarWidth: "none",
            msOverflowStyle: "none",
          }}
        >
          {/* "All" pill */}
          <button
            onClick={() => handleTeamSelect(null)}
            className="shrink-0 h-9 px-3 rounded-[9px] border text-[10px] font-bold uppercase tracking-[1px] transition-all flex items-center justify-center"
            style={{
              background: teamFilter === null ? "rgba(var(--fs-ink-rgb),0.07)" : "rgba(var(--fs-ink-rgb),0.02)",
              borderColor: teamFilter === null ? "rgba(var(--fs-ink-rgb),0.16)" : "rgba(var(--fs-ink-rgb),0.05)",
              color: teamFilter === null ? "rgba(var(--fs-ink-rgb),0.9)" : "rgba(var(--fs-ink-rgb),0.5)",
            }}
          >
            All
          </button>
          {teamOptions.map((t) => {
            const isActive = teamFilter === t.name;
            const col = t.colour_primary ?? "#888";
            return (
              <button
                key={t.name}
                onClick={() => handleTeamSelect(t.name)}
                title={t.name}
                className="shrink-0 h-9 w-9 rounded-[9px] border transition-all flex items-center justify-center relative"
                style={{
                  background: isActive ? `${col}22` : "rgba(var(--fs-ink-rgb),0.02)",
                  borderColor: isActive ? col : "rgba(var(--fs-ink-rgb),0.05)",
                  boxShadow: isActive ? `0 0 0 1px ${col}55, 0 4px 14px ${col}33` : "none",
                }}
              >
                {t.badge_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={t.badge_url}
                    alt={t.name}
                    // crossOrigin: required so html-to-image can serialize
                    // the team-filter badges into the shared PNG. Supabase
                    // Storage sends Access-Control-Allow-Origin: * so the
                    // CORS fetch succeeds and keeps canvas clean.
                    crossOrigin="anonymous"
                    className="w-6 h-6 object-contain"
                    style={{ opacity: isActive ? 1 : 0.72, filter: isActive ? "none" : "saturate(0.85)" }}
                  />
                ) : (
                  <span className="font-mono text-[10px] font-extrabold text-text-primary/70">
                    {t.name.slice(0, 3).toUpperCase()}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Min minutes slider ── */}
      <div className="px-5 pb-3.5 relative z-10">
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-mono text-[10px] font-bold tracking-[1.5px] text-text-primary/45 uppercase">Min Minutes</span>
          <span className="font-mono text-[10px] font-extrabold text-text-primary/70">{minMinutes}&apos;</span>
        </div>
        <input
          type="range"
          min={0}
          max={minutesCeiling}
          step={90}
          value={minMinutes}
          onChange={(e) => { setMinMinutes(Number(e.target.value)); setSelected(null); }}
          className="w-full h-1 rounded-full appearance-none cursor-pointer accent-text-primary/70"
          style={{ background: "rgba(var(--fs-ink-rgb),0.08)" }}
        />
      </div>

      {/* ── Chart ── */}
      <div
        ref={wrapRef}
        className={`mx-2.5 rounded-xl overflow-visible relative bg-text-primary/[0.012] border border-text-primary/[0.04] p-1.5 ${zoom > 1 ? "cursor-grab active:cursor-grabbing select-none" : ""}`}
        style={{
          boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.015)",
          touchAction: zoom > 1 ? "none" : "auto",
          WebkitUserSelect: zoom > 1 ? "none" : "auto",
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
      >
        <div className="absolute -top-px -left-px right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent rounded-tl-xl pointer-events-none" />

        <svg ref={svgRef} viewBox={`0 0 ${CW} ${CH}`} className="w-full block relative z-[1]" style={{ overflow: "visible" }}>
          <defs>
            <filter id="seasonDotGlow">
              <feGaussianBlur stdDeviation="4" />
            </filter>
            {/* Clip zoomed dots/labels to the plot area so they can't spill
                onto axes, titles, or the x-axis line. */}
            <clipPath id="seasonPlotClip">
              <rect x={ML} y={MT} width={PW} height={PH} />
            </clipPath>
          </defs>

          {/* Grid */}
          {Array.from({ length: 6 }, (_, i) => {
            const v = (yMax / 5) * i;
            const y = sy(v);
            return (
              <g key={`yg-${i}`}>
                <line x1={ML} y1={y} x2={ML + PW} y2={y} stroke="rgba(var(--fs-ink-rgb),0.04)" strokeWidth="0.5" />
                <text x={ML - 6} y={y + 3} textAnchor="end" fontFamily="monospace" fontSize="9" fontWeight="600" fill="rgba(var(--fs-ink-rgb),0.45)">
                  {fmtValue(v, yKey, per90)}
                </text>
              </g>
            );
          })}
          {Array.from({ length: 6 }, (_, i) => {
            const v = (xMax / 5) * i;
            const x = sx(v);
            return (
              <g key={`xg-${i}`}>
                <line x1={x} y1={MT} x2={x} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.04)" strokeWidth="0.5" />
                <text x={x} y={MT + PH + 14} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="600" fill="rgba(var(--fs-ink-rgb),0.45)">
                  {fmtValue(v, xKey, per90)}
                </text>
              </g>
            );
          })}

          {/* Axis lines */}
          <line x1={ML} y1={MT} x2={ML} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.12)" strokeWidth="0.7" />
          <line x1={ML} y1={MT + PH} x2={ML + PW} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.12)" strokeWidth="0.7" />

          {/* Axis labels */}
          <text x={ML + PW / 2} y={CH - 4} textAnchor="middle" fontFamily="monospace" fontSize="9.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.55)" letterSpacing="1.2">
            {LABELS[xKey].toUpperCase()}{per90 && STAT_OPTIONS.find((o) => o.value === xKey)?.per90 ? " / 90" : ""}
          </text>
          <text
            x="10"
            y={MT + PH / 2}
            textAnchor="middle"
            fontFamily="monospace"
            fontSize="9.5"
            fontWeight="700"
            fill="rgba(var(--fs-ink-rgb),0.55)"
            letterSpacing="1.2"
            transform={`rotate(-90 10 ${MT + PH / 2})`}
          >
            {LABELS[yKey].toUpperCase()}{per90 && STAT_OPTIONS.find((o) => o.value === yKey)?.per90 ? " / 90" : ""}
          </text>

          {/* Mean crosshair */}
          <line x1={sx(xMean)} y1={MT} x2={sx(xMean)} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth="0.8" strokeDasharray="3 3" />
          <line x1={ML} y1={sy(yMean)} x2={ML + PW} y2={sy(yMean)} stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth="0.8" strokeDasharray="3 3" />
          <text x={sx(xMean) + 4} y={MT + 11} fontFamily="monospace" fontSize="8.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.45)">avg</text>
          <text x={ML + PW - 3} y={sy(yMean) - 4} textAnchor="end" fontFamily="monospace" fontSize="8.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.45)">avg</text>

          {/* Quadrant labels */}
          {currentPreset && (
            <>
              <text x={sx(xMean) + (ML + PW - sx(xMean)) / 2} y={MT + (sy(yMean) - MT) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.32)" letterSpacing="0.5">
                {currentPreset.quadrants[0]}
              </text>
              <text x={ML + (sx(xMean) - ML) / 2} y={MT + (sy(yMean) - MT) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.32)" letterSpacing="0.5">
                {currentPreset.quadrants[1]}
              </text>
              <text x={sx(xMean) + (ML + PW - sx(xMean)) / 2} y={sy(yMean) + (MT + PH - sy(yMean)) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.32)" letterSpacing="0.5">
                {currentPreset.quadrants[2]}
              </text>
              <text x={ML + (sx(xMean) - ML) / 2} y={sy(yMean) + (MT + PH - sy(yMean)) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="9" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.32)" letterSpacing="0.5">
                {currentPreset.quadrants[3]}
              </text>
            </>
          )}

          {/* Zoomed content — dots, labels, hit areas, compare connector.
              Clipped to the plot rect so nothing spills onto axes/titles. */}
          <g clipPath="url(#seasonPlotClip)">
            {/* Compare mode connector */}
            {compareMode && pinnedPlayers.length === 2 && (() => {
              const a = pinnedPlayers[0];
              const b = pinnedPlayers[1];
              const ax = zx(sx(statValue(a, xKey, per90)));
              const ay = zy(sy(statValue(a, yKey, per90)));
              const bx = zx(sx(statValue(b, xKey, per90)));
              const by = zy(sy(statValue(b, yKey, per90)));
              return (
                <line
                  x1={ax} y1={ay} x2={bx} y2={by}
                  stroke="rgba(var(--fs-ink-rgb),0.35)" strokeWidth="1.2" strokeDasharray="3 3"
                />
              );
            })()}

            {/* Player dots */}
            {renderOrder.map((p) => {
              const id = p.lens_player_id;
              const xv = statValue(p, xKey, per90);
              const yv = statValue(p, yKey, per90);
              const cx = zx(sx(xv));
              const cy = zy(sy(yv));
              const col = p.colour_primary ?? "#888";
              const isSel = id === selected;
              const isPin = pinned.includes(id);

              const minNorm = (p.minutes_us ?? 0) / maxMinutes;
              const baseR = 2.5 + minNorm * 4.5;
              const r = isSel || isPin ? baseR + 4 : baseR;

              const surname = p.name.includes(" ") ? p.name.split(" ").slice(-1)[0] : p.name;
              const labelY = labelPositions.get(id);

              return (
                <g key={id}>
                  {(isSel || isPin) && (
                    <>
                      <circle cx={cx} cy={cy} r={r + 10} fill={col} opacity={0.06} filter="url(#seasonDotGlow)" />
                      <circle cx={cx} cy={cy} r={r} fill={col} opacity={0.9} stroke="rgba(var(--fs-ink-rgb),0.5)" strokeWidth={2} />
                      <text x={cx} y={cy - r - 6} textAnchor="middle" fontSize="11" fontWeight="800" fill="rgba(var(--fs-ink-rgb),0.92)">
                        {p.name}
                      </text>
                    </>
                  )}
                  {!isSel && !isPin && (
                    <>
                      <circle cx={cx} cy={cy} r={r} fill={col} opacity={0.58} stroke="rgba(0,0,0,0.28)" strokeWidth={0.5} />
                      {labelY !== undefined && (
                        <text x={cx} y={labelY} textAnchor="middle" fontSize="9" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.62)">
                          {surname}
                        </text>
                      )}
                    </>
                  )}
                </g>
              );
            })}

            {/* Hit areas (drawn last, iterated in hit-priority order so higher-minute player wins) */}
            {hitOrder.map((id) => {
              const p = filtered.find((pl) => pl.lens_player_id === id);
              if (!p) return null;
              const cx = zx(sx(statValue(p, xKey, per90)));
              const cy = zy(sy(statValue(p, yKey, per90)));
              return (
                <circle
                  key={`hit-${id}`}
                  cx={cx} cy={cy} r={14} fill="transparent" className="cursor-pointer"
                  onClick={() => handleDotClick(id)}
                  onMouseEnter={(e) => handleHover(id, e)}
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}
          </g>

          {/* ── Zoom controls (top-right of plot) ── */}
          {(() => {
            const BW = 20;
            const BH = 20;
            const GAP = 2;
            const x1 = ML + PW - BW - 4;
            const x2 = x1 - BW - GAP;
            const yB = MT + 4;
            return (
              <g pointerEvents="all">
                {/* Minus button */}
                <g
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={canZoomOut ? zoomOut : undefined}
                  className={canZoomOut ? "cursor-pointer" : "cursor-default"}
                  style={{ opacity: canZoomOut ? 1 : 0.35 }}
                >
                  <rect x={x2} y={yB} width={BW} height={BH} rx={4}
                    fill="rgba(20,20,24,0.8)" stroke="rgba(var(--fs-ink-rgb),0.12)" strokeWidth={0.8} />
                  <line x1={x2 + 5} y1={yB + BH / 2} x2={x2 + BW - 5} y2={yB + BH / 2}
                    stroke="rgba(var(--fs-ink-rgb),0.75)" strokeWidth={1.5} strokeLinecap="round" />
                </g>
                {/* Plus button */}
                <g
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={canZoomIn ? zoomIn : undefined}
                  className={canZoomIn ? "cursor-pointer" : "cursor-default"}
                  style={{ opacity: canZoomIn ? 1 : 0.35 }}
                >
                  <rect x={x1} y={yB} width={BW} height={BH} rx={4}
                    fill="rgba(20,20,24,0.8)" stroke="rgba(var(--fs-ink-rgb),0.12)" strokeWidth={0.8} />
                  <line x1={x1 + 5} y1={yB + BH / 2} x2={x1 + BW - 5} y2={yB + BH / 2}
                    stroke="rgba(var(--fs-ink-rgb),0.75)" strokeWidth={1.5} strokeLinecap="round" />
                  <line x1={x1 + BW / 2} y1={yB + 5} x2={x1 + BW / 2} y2={yB + BH - 5}
                    stroke="rgba(var(--fs-ink-rgb),0.75)" strokeWidth={1.5} strokeLinecap="round" />
                </g>
                {/* Current zoom level */}
                <text
                  x={x2 - 4}
                  y={yB + BH / 2 + 3}
                  textAnchor="end"
                  fontFamily="monospace"
                  fontSize="9"
                  fontWeight="700"
                  fill="rgba(var(--fs-ink-rgb),0.55)"
                >
                  {zoom}×
                </text>
              </g>
            );
          })()}
        </svg>

        {/* Tooltip */}
        {hoveredPlayer && hovered && (
          <div
            className="absolute pointer-events-none z-50 px-3.5 py-2.5 rounded-[11px] border border-text-primary/[0.07] max-w-[230px] whitespace-nowrap"
            style={{
              left: tipPos.left,
              top: tipPos.top,
              background: "rgba(8,8,12,0.94)",
              backdropFilter: "blur(14px)",
              boxShadow: "0 8px 28px rgba(0,0,0,0.6)",
            }}
          >
            <p className="text-[12px] font-extrabold text-text-primary/90 mb-0.5">{hoveredPlayer.name}</p>
            <div className="flex items-center gap-1.5 mb-1.5">
              <span className="font-mono text-[9.5px] font-bold" style={{ color: (hoveredPlayer.colour_primary ?? "#888") + "ee" }}>
                {hoveredPlayer.team_name ?? ""}
              </span>
              <span className="font-mono text-[10px] font-semibold text-text-primary/45">
                {hoveredPlayer.position_cat ?? ""} &middot; {hoveredPlayer.minutes_us ?? 0}&apos;
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="text-center">
                <p className="font-mono text-[13px] font-extrabold text-text-primary/85">
                  {fmtValue(statValue(hoveredPlayer, xKey, per90), xKey, per90)}
                </p>
                <p className="text-[10px] font-semibold text-text-primary/55 uppercase tracking-wide mt-0.5">
                  {LABELS[xKey]}{per90 && STAT_OPTIONS.find((o) => o.value === xKey)?.per90 ? " /90" : ""}
                </p>
              </div>
              <div className="text-center">
                <p className="font-mono text-[13px] font-extrabold text-text-primary/85">
                  {fmtValue(statValue(hoveredPlayer, yKey, per90), yKey, per90)}
                </p>
                <p className="text-[10px] font-semibold text-text-primary/55 uppercase tracking-wide mt-0.5">
                  {LABELS[yKey]}{per90 && STAT_OPTIONS.find((o) => o.value === yKey)?.per90 ? " /90" : ""}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Compare strip (only when 2 pinned) ── */}
      {compareMode && pinnedPlayers.length === 2 && (() => {
        const [a, b] = pinnedPlayers;
        const ax = statValue(a, xKey, per90);
        const bx = statValue(b, xKey, per90);
        const ay = statValue(a, yKey, per90);
        const by = statValue(b, yKey, per90);
        const xWinner = ax > bx ? "a" : ax < bx ? "b" : null;
        const yWinner = ay > by ? "a" : ay < by ? "b" : null;
        return (
          <div className="mx-5 mt-3.5 mb-1 rounded-[12px] border border-text-primary/[0.07] bg-text-primary/[0.03] p-3 relative z-[1]">
            <div className="grid grid-cols-2 gap-3">
              {[a, b].map((p, idx) => {
                const key = idx === 0 ? "a" : "b";
                const xW = xWinner === key;
                const yW = yWinner === key;
                return (
                  <div key={p.lens_player_id} className="flex flex-col">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <div className="w-2 h-2 rounded-full shrink-0" style={{ background: p.colour_primary ?? "#888" }} />
                      <p className="text-[11px] font-extrabold text-text-primary/90 truncate">{p.name}</p>
                    </div>
                    <p className="font-mono text-[8.5px] font-semibold text-text-primary/40 mb-1.5 truncate">
                      {p.team_name} &middot; {p.position_cat ?? ""}
                    </p>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <p className="text-[10px] uppercase tracking-wide font-semibold text-text-primary/45 mb-0.5">
                          {LABELS[xKey]}{per90 && STAT_OPTIONS.find((o) => o.value === xKey)?.per90 ? " /90" : ""}
                        </p>
                        <p className={`font-mono text-[13px] font-extrabold ${xW ? "text-text-primary/95" : "text-text-primary/50"}`}>
                          {xW && "▲ "}{fmtValue(idx === 0 ? ax : bx, xKey, per90)}
                        </p>
                      </div>
                      <div className="flex-1">
                        <p className="text-[10px] uppercase tracking-wide font-semibold text-text-primary/45 mb-0.5">
                          {LABELS[yKey]}{per90 && STAT_OPTIONS.find((o) => o.value === yKey)?.per90 ? " /90" : ""}
                        </p>
                        <p className={`font-mono text-[13px] font-extrabold ${yW ? "text-text-primary/95" : "text-text-primary/50"}`}>
                          {yW && "▲ "}{fmtValue(idx === 0 ? ay : by, yKey, per90)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ── Compare-mode helper line (when pinned < 2) ── */}
      {compareMode && pinnedPlayers.length < 2 && (
        <div className="mx-5 mt-3 mb-1 rounded-[10px] border border-dashed border-text-primary/[0.08] bg-text-primary/[0.015] px-3 py-2 text-[10px] font-medium text-text-primary/45 text-center relative z-[1]">
          {pinnedPlayers.length === 0
            ? "Tap any two players to compare them head-to-head."
            : `1 player pinned — pick one more to compare (currently: ${pinnedPlayers[0].name}).`}
        </div>
      )}

      {/* ── Legend ── */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 items-center px-5 pt-3 pb-1.5 relative z-[1]">
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-text-primary/60">
          <div className="w-2.5 h-2.5 rounded-full bg-text-primary/50" />
          Player (team colour)
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-text-primary/60">
          <svg width="22" height="12"><circle cx="6" cy="6" r="2.5" fill="rgba(var(--fs-ink-rgb),0.5)" /><circle cx="16" cy="6" r="5" fill="rgba(var(--fs-ink-rgb),0.5)" /></svg>
          Size = Minutes
        </div>
      </div>

      {/* ── Insight bar ──
          Bumped mb-4.5 → mb-14 (56px) to reserve space for the Shareable
          share button / watermark at bottom-right when this scatter is
          wrapped in <Shareable>. Other viz add pb-12 on their inner card
          for the same purpose; here we push the insight bar up since the
          outer wrapper uses overflow-hidden. */}
      <div className="mx-5 mb-14 px-3 py-2.5 rounded-[9px] bg-text-primary/[0.025] border border-text-primary/[0.05] text-[10px] font-medium text-text-primary/60 leading-relaxed relative z-[1]">
        {insightPlayer ? (
          <span>
            <strong className="text-text-primary/85 font-extrabold">{insightPlayer.name}</strong>
            {" "}
            ({insightPlayer.team_name ?? ""}, {insightPlayer.minutes_us ?? 0}&apos;) &mdash;{" "}
            <span className="font-mono font-bold text-[10.5px] text-text-primary/85">
              {fmtValue(statValue(insightPlayer, xKey, per90), xKey, per90)}
            </span>{" "}
            {LABELS[xKey]}
            {per90 && STAT_OPTIONS.find((o) => o.value === xKey)?.per90 ? "/90" : ""}
            ,{" "}
            <span className="font-mono font-bold text-[10.5px] text-text-primary/85">
              {fmtValue(statValue(insightPlayer, yKey, per90), yKey, per90)}
            </span>{" "}
            {LABELS[yKey]}
            {per90 && STAT_OPTIONS.find((o) => o.value === yKey)?.per90 ? "/90" : ""}
            .
          </span>
        ) : compareMode ? (
          "Compare Mode — pin two players to see their stats head-to-head."
        ) : (
          "Pick a story preset, or choose your own X/Y metrics. Toggle Per 90 for rate stats. Filter by position, team or minutes."
        )}
      </div>

      {/* Bottom accent */}
      <div className="h-[2px] bg-gradient-to-r from-transparent via-text-primary/[0.04] to-transparent" />
    </div>
  );
}
