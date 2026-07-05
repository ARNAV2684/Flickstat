"use client";

import Image from "next/image";
import { useState, useRef, useCallback, useMemo } from "react";
import type { MatchPlayerStat } from "@/types/match";

interface Props {
  players: MatchPlayerStat[];
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
  homeScore: number | null;
  awayScore: number | null;
}

/* ── Stat axis options ── */
type StatKey =
  | "key_passes"
  | "passes"
  | "defensive"
  | "dribbles"
  | "shot_assists"
  | "goals"
  | "aerials_won"
  | "fouls_drawn"
  | "progressive_passes";

const STAT_OPTIONS: { value: StatKey; label: string }[] = [
  { value: "key_passes", label: "Key Passes" },
  { value: "passes", label: "Successful Passes" },
  { value: "defensive", label: "Defensive Actions" },
  { value: "dribbles", label: "Dribbles Won" },
  { value: "shot_assists", label: "Shot Assists" },
  { value: "goals", label: "Goals" },
  { value: "aerials_won", label: "Aerials Won" },
  { value: "fouls_drawn", label: "Fouls Drawn" },
  { value: "progressive_passes", label: "Progressive Passes" },
];

const LABELS: Record<StatKey, string> = {
  key_passes: "Key Passes",
  passes: "Passes",
  defensive: "Def. Actions",
  dribbles: "Dribbles",
  shot_assists: "Shot Assists",
  goals: "Goals",
  aerials_won: "Aerials Won",
  fouls_drawn: "Fouls Drawn",
  progressive_passes: "Prog. Passes",
};

/* ── Pre-set story combos ── */
interface StoryPreset {
  label: string;
  x: StatKey;
  y: StatKey;
  quadrants: [string, string, string, string]; // [TR, TL, BR, BL]
}

const PRESETS: StoryPreset[] = [
  {
    label: "Creativity",
    x: "key_passes",
    y: "shot_assists",
    quadrants: ["Creative Engine", "Provider", "Chance Maker", "Supporting Role"],
  },
  {
    label: "Ball Carrying",
    x: "dribbles",
    y: "progressive_passes",
    quadrants: ["Progressive Carrier", "Line Breaker", "Trickster", "Positional"],
  },
  {
    label: "Defensive Work",
    x: "defensive",
    y: "aerials_won",
    quadrants: ["Complete Defender", "Aerial Specialist", "Ground Dueler", "Light Touch"],
  },
  {
    label: "Passing Range",
    x: "passes",
    y: "key_passes",
    quadrants: ["Playmaker", "Creator", "Distributor", "Limited Passer"],
  },
  {
    label: "Goal Threat",
    x: "shot_assists",
    y: "goals",
    quadrants: ["Complete Forward", "Poacher", "Provider", "Quiet Match"],
  },
];

type TeamFilter = "all" | "home" | "away";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/* ── SVG geometry ──
   Higher internal resolution than the old 420×340 so that when the chart
   stretches to the card width on desktop it scales down (crisp) instead of up
   (chunky). All type / strokes / radii are tuned as a small fraction of this
   box so they read fine and refined at full width. */
const CW = 760;
const CH = 600;
const ML = 80;
const MR = 30;
const MT = 26;
const MB = 64;
const PW = CW - ML - MR;
const PH = CH - MT - MB;

/* ── Shared select arrow SVG ── */
const SELECT_ARROW = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='rgba(var(--fs-ink-rgb),0.15)' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E")`;

export function PlayerScatter({
  players,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
  homeScore,
  awayScore,
}: Props) {
  const [xKey, setXKey] = useState<StatKey>("key_passes");
  const [yKey, setYKey] = useState<StatKey>("passes");
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [tipPos, setTipPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const [teamFilter, setTeamFilter] = useState<TeamFilter>("all");
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const colourMap: Record<string, string> = {
    [homeTeam]: homeColour,
    [awayTeam]: awayColour,
  };

  // Filter players by team
  const filtered = useMemo(() => {
    if (teamFilter === "all") return players;
    return players.filter((p) => p.side === teamFilter);
  }, [players, teamFilter]);

  // Compute scales from ALL players (not filtered) for consistent axes
  const xMax = Math.max(1, ...players.map((p) => p[xKey])) * 1.15;
  const yMax = Math.max(1, ...players.map((p) => p[yKey])) * 1.15;

  const sx = (v: number) => ML + (v / xMax) * PW;
  const sy = (v: number) => MT + PH - (v / yMax) * PH;

  // Mean crosshair values (from filtered set)
  const xMean = filtered.length > 0 ? filtered.reduce((s, p) => s + p[xKey], 0) / filtered.length : 0;
  const yMean = filtered.length > 0 ? filtered.reduce((s, p) => s + p[yKey], 0) / filtered.length : 0;

  // Grid ticks
  const xTicks = 5;
  const yTicks = 5;

  // Outlier threshold for showing labels
  const xThresh = Math.max(1, ...players.map((p) => p[xKey])) * 0.7;
  const yThresh = Math.max(1, ...players.map((p) => p[yKey])) * 0.7;

  // Minutes range for dot sizing
  const maxMinutes = Math.max(1, ...players.map((p) => p.minutes_played));
  const dotR = useCallback(
    (p: MatchPlayerStat) => 4 + (p.minutes_played / maxMinutes) * 6.5,
    [maxMinutes],
  );

  // De-clutter: fan out players sharing the EXACT same (x,y) so a stack of
  // zeros doesn't render as one blob. Data positions are otherwise untouched.
  const jitter = useMemo(() => {
    const groups = new Map<string, number[]>();
    filtered.forEach((p, i) => {
      const key = `${p[xKey]}:${p[yKey]}`;
      const arr = groups.get(key);
      if (arr) arr.push(i);
      else groups.set(key, [i]);
    });
    const offs = new Map<number, { dx: number; dy: number }>();
    for (const idxs of groups.values()) {
      if (idxs.length < 2) continue;
      const rad = Math.min(11, 5 + idxs.length * 0.9);
      idxs.forEach((i, k) => {
        const ang = (2 * Math.PI * k) / idxs.length - Math.PI / 2;
        offs.set(i, { dx: Math.cos(ang) * rad, dy: Math.sin(ang) * rad });
      });
    }
    return offs;
  }, [filtered, xKey, yKey]);

  // Final on-canvas position for a dot (scale + jitter, clamped to plot).
  const pos = useCallback(
    (idx: number) => {
      const p = filtered[idx];
      const j = jitter.get(idx);
      const r = dotR(p);
      const cx = Math.max(ML + r, Math.min(ML + PW - r, sx(p[xKey]) + (j?.dx ?? 0)));
      const cy = Math.max(MT + r, Math.min(MT + PH - r, sy(p[yKey]) + (j?.dy ?? 0)));
      return { cx, cy };
    },
    // sx/sy are derived from xKey/yKey/xMax/yMax each render — safe to omit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filtered, jitter, dotR, xKey, yKey, xMax, yMax],
  );

  // Sort: selected last (renders on top)
  const sortedIndices = useMemo(() => {
    const indices = filtered.map((_, i) => i);
    return indices.sort((a, b) => {
      if (a === selected) return 1;
      if (b === selected) return -1;
      return 0;
    });
  }, [filtered, selected]);

  // Find current preset's quadrant labels
  const currentPreset = PRESETS.find((p) => p.label === activePreset && p.x === xKey && p.y === yKey);

  const handleHover = useCallback(
    (idx: number) => {
      setHovered(idx);
      const wrap = wrapRef.current;
      const svgEl = svgRef.current;
      if (!wrap || !svgEl) return;

      const wrapR = wrap.getBoundingClientRect();
      const svgR = svgEl.getBoundingClientRect();
      const scX = svgR.width / CW;
      const scY = svgR.height / CH;
      const { cx, cy } = pos(idx);

      let left = (svgR.left - wrapR.left) + cx * scX + 16;
      const top = (svgR.top - wrapR.top) + cy * scY - 20;
      if (left > wrapR.width - 150) left = (svgR.left - wrapR.left) + cx * scX - 165;

      setTipPos({ left, top });
    },
    [pos],
  );

  const handlePreset = (preset: StoryPreset) => {
    setXKey(preset.x);
    setYKey(preset.y);
    setActivePreset(preset.label);
    setSelected(null);
  };

  const handleAxisChange = (axis: "x" | "y", val: StatKey) => {
    if (axis === "x") setXKey(val);
    else setYKey(val);
    setActivePreset(null); // clear preset when manually changing axes
    setSelected(null);
  };

  if (!players.length) return null;

  // Insight text
  const insightPlayer = selected !== null ? filtered[selected] : null;
  const hoveredPlayer = hovered !== null ? filtered[hovered] : null;

  // Quadrant split coordinates (the avg crosshair)
  const mx = sx(xMean);
  const my = sy(yMean);

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      {/* Header */}
      <div className="px-5 pt-5 relative z-[1]">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35 mb-3.5">
          Player Comparison Scatter &middot; Match Analysis
        </p>

        {/* Team names + score */}
        <div className="flex items-center justify-center gap-3 md:gap-4 mb-1.5">
          <div className="flex-1 text-center">
            <div className="flex items-center justify-center gap-2">
              {homeBadge && <Image src={homeBadge} alt={homeTeam} width={24} height={24} className="object-contain w-5 h-5 md:w-6 md:h-6" unoptimized crossOrigin="anonymous" />}
              <span className="text-[16px] md:text-[19px] font-extrabold tracking-tight" style={{ color: homeColour + "d8" }}>
                {homeTeam}
              </span>
            </div>
          </div>
          <span className="font-mono text-[12px] md:text-[13px] font-bold uppercase tracking-[1px] text-text-primary/25 shrink-0">vs</span>
          <div className="flex-1 text-center">
            <div className="flex items-center justify-center gap-2">
              {awayBadge && <Image src={awayBadge} alt={awayTeam} width={24} height={24} className="object-contain w-5 h-5 md:w-6 md:h-6" unoptimized crossOrigin="anonymous" />}
              <span className="text-[16px] md:text-[19px] font-extrabold tracking-tight" style={{ color: awayColour + "d8" }}>
                {awayTeam}
              </span>
            </div>
          </div>
        </div>

        {homeScore !== null && awayScore !== null && (
          <p className="font-mono text-[30px] md:text-[34px] font-black text-center text-text-primary/85 tracking-[6px] mb-1">
            {homeScore} &mdash; {awayScore}
          </p>
        )}
      </div>

      {/* Pre-set story pills */}
      <div className="flex gap-1.5 px-5 pb-2.5 pt-1 relative z-10 flex-wrap">
        {PRESETS.map((preset) => {
          const isActive = activePreset === preset.label && xKey === preset.x && yKey === preset.y;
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

      {/* Axis selectors + team filter row */}
      <div className="flex gap-2 px-5 pb-3 relative z-10">
        <div className="flex-1 flex flex-col gap-1">
          <span className="font-mono text-[9px] font-bold tracking-[1.5px] text-text-primary/45 uppercase">X Axis</span>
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
          <span className="font-mono text-[9px] font-bold tracking-[1.5px] text-text-primary/45 uppercase">Y Axis</span>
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

      {/* Team filter toggle */}
      <div className="flex gap-1 px-5 pb-3.5 relative z-10">
        {(["all", "home", "away"] as TeamFilter[]).map((f) => {
          const isActive = teamFilter === f;
          const label = f === "all" ? "All Players" : f === "home" ? homeTeam : awayTeam;
          const col = f === "home" ? homeColour : f === "away" ? awayColour : undefined;
          return (
            <button
              key={f}
              onClick={() => { setTeamFilter(f); setSelected(null); setHovered(null); }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-[10px] font-bold border transition-all"
              style={{
                background: isActive ? (col ? col + "1f" : "rgba(var(--fs-ink-rgb),0.06)") : "rgba(var(--fs-ink-rgb),0.02)",
                borderColor: isActive ? (col ? col + "44" : "rgba(var(--fs-ink-rgb),0.1)") : "rgba(var(--fs-ink-rgb),0.05)",
                color: isActive ? (col ? col + "ee" : "rgba(var(--fs-ink-rgb),0.8)") : "rgba(var(--fs-ink-rgb),0.45)",
              }}
            >
              {f !== "all" && <div className="w-1.5 h-1.5 rounded-full" style={{ background: col, opacity: isActive ? 0.8 : 0.3 }} />}
              {label}
            </button>
          );
        })}
      </div>

      {/* Chart */}
      <div ref={wrapRef} className="mx-2.5 rounded-xl overflow-visible relative bg-text-primary/[0.012] border border-text-primary/[0.04] p-1.5" style={{ boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.015)" }}>
        {/* Inner glass sheen */}
        <div className="absolute -top-px -left-px right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent rounded-tl-xl pointer-events-none" />

        <svg ref={svgRef} viewBox={`0 0 ${CW} ${CH}`} className="w-full block relative z-[1]" style={{ overflow: "visible" }}>
          <defs>
            <filter id="dotGlow">
              <feGaussianBlur stdDeviation="5" />
            </filter>
            <filter id="dotShadow" x="-60%" y="-60%" width="220%" height="220%">
              <feDropShadow dx="0" dy="1" stdDeviation="1.4" floodColor="rgba(0,0,0,0.5)" />
            </filter>
          </defs>

          {/* Quadrant wash — faint emphasis on the top-right "elite" cell when a
              story preset is active, so the eye lands on the standout players. */}
          {currentPreset && (
            <>
              <rect x={mx} y={MT} width={ML + PW - mx} height={my - MT} fill="rgba(var(--fs-ink-rgb),0.022)" />
              <rect x={ML} y={MT} width={mx - ML} height={my - MT} fill="rgba(var(--fs-ink-rgb),0.006)" />
              <rect x={mx} y={my} width={ML + PW - mx} height={MT + PH - my} fill="rgba(var(--fs-ink-rgb),0.006)" />
            </>
          )}

          {/* Grid lines */}
          {Array.from({ length: yTicks + 1 }, (_, i) => {
            const v = (yMax / yTicks) * i;
            const y = sy(v);
            return (
              <g key={`yg-${i}`}>
                <line x1={ML} y1={y} x2={ML + PW} y2={y} stroke="rgba(var(--fs-ink-rgb),0.035)" strokeWidth="0.8" />
                <text x={ML - 9} y={y + 4} textAnchor="end" fontFamily="monospace" fontSize="11" fontWeight="600" fill="rgba(var(--fs-ink-rgb),0.4)">
                  {Math.round(v)}
                </text>
              </g>
            );
          })}
          {Array.from({ length: xTicks + 1 }, (_, i) => {
            const v = (xMax / xTicks) * i;
            const x = sx(v);
            return (
              <g key={`xg-${i}`}>
                <line x1={x} y1={MT} x2={x} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.035)" strokeWidth="0.8" />
                <text x={x} y={MT + PH + 20} textAnchor="middle" fontFamily="monospace" fontSize="11" fontWeight="600" fill="rgba(var(--fs-ink-rgb),0.4)">
                  {Math.round(v * 10) / 10}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line x1={ML} y1={MT} x2={ML} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.14)" strokeWidth="1" />
          <line x1={ML} y1={MT + PH} x2={ML + PW} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.14)" strokeWidth="1" />

          {/* Axis labels */}
          <text x={ML + PW / 2} y={CH - 6} textAnchor="middle" fontFamily="monospace" fontSize="12" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.5)" letterSpacing="1.6">
            {LABELS[xKey].toUpperCase()}
          </text>
          <text
            x="18" y={MT + PH / 2} textAnchor="middle" fontFamily="monospace" fontSize="12" fontWeight="700"
            fill="rgba(var(--fs-ink-rgb),0.5)" letterSpacing="1.6"
            transform={`rotate(-90 18 ${MT + PH / 2})`}
          >
            {LABELS[yKey].toUpperCase()}
          </text>

          {/* Mean crosshairs */}
          <line x1={mx} y1={MT} x2={mx} y2={MT + PH} stroke="rgba(var(--fs-ink-rgb),0.07)" strokeWidth="1" strokeDasharray="5 5" />
          <line x1={ML} y1={my} x2={ML + PW} y2={my} stroke="rgba(var(--fs-ink-rgb),0.07)" strokeWidth="1" strokeDasharray="5 5" />
          <text x={mx + 5} y={MT + 13} fontFamily="monospace" fontSize="10" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.4)">avg</text>
          <text x={ML + PW - 4} y={my - 5} textAnchor="end" fontFamily="monospace" fontSize="10" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.4)">avg</text>

          {/* Quadrant labels (only for active preset) */}
          {currentPreset && (
            <>
              <text x={mx + (ML + PW - mx) / 2} y={MT + (my - MT) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="11.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.34)" letterSpacing="0.5">
                {currentPreset.quadrants[0]}
              </text>
              <text x={ML + (mx - ML) / 2} y={MT + (my - MT) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="11.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.26)" letterSpacing="0.5">
                {currentPreset.quadrants[1]}
              </text>
              <text x={mx + (ML + PW - mx) / 2} y={my + (MT + PH - my) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="11.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.26)" letterSpacing="0.5">
                {currentPreset.quadrants[2]}
              </text>
              <text x={ML + (mx - ML) / 2} y={my + (MT + PH - my) / 2 + 3} textAnchor="middle" fontFamily="monospace" fontSize="11.5" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.26)" letterSpacing="0.5">
                {currentPreset.quadrants[3]}
              </text>
            </>
          )}

          {/* Player dots — size scaled by minutes played */}
          {(() => {
            // Pre-compute label positions with collision avoidance. Only the
            // strongest few players get a name so the canvas stays clean.
            const LABEL_H = 13;
            const LABEL_MIN_GAP = 3;
            type LabelEntry = { idx: number; cx: number; cy: number; r: number; labelY: number; surname: string };
            const candidates: LabelEntry[] = [];

            for (const idx of sortedIndices) {
              const p = filtered[idx];
              const { cx, cy } = pos(idx);
              const r = dotR(p);
              const isOutlier = p[xKey] >= xThresh || p[yKey] >= yThresh;
              if (isOutlier && idx !== selected) {
                const surname = p.name.includes(" ") ? p.name.split(" ").slice(-1)[0] : p.name;
                candidates.push({ idx, cx, cy, r, labelY: cy - r - 6, surname });
              }
            }

            // Keep the top 8 by distance from the plot origin (most standout).
            candidates.sort((a, b) => (b.cx - b.cy) - (a.cx - a.cy));
            const MAX_LABELS = 8;
            const outlierLabels = candidates
              .slice(0)
              .sort((a, b) => {
                const da = Math.hypot(a.cx - ML, MT + PH - a.cy);
                const db = Math.hypot(b.cx - ML, MT + PH - b.cy);
                return db - da;
              })
              .slice(0, MAX_LABELS);

            // Sort labels top-to-bottom for nudging
            outlierLabels.sort((a, b) => a.labelY - b.labelY);

            // Nudge overlapping labels apart
            for (let i = 1; i < outlierLabels.length; i++) {
              for (let j = 0; j < i; j++) {
                const a = outlierLabels[j];
                const b = outlierLabels[i];
                if (Math.abs(a.cx - b.cx) < 70) {
                  const overlap = (a.labelY + LABEL_H + LABEL_MIN_GAP) - b.labelY;
                  if (overlap > 0) {
                    outlierLabels[j] = { ...a, labelY: a.labelY - overlap / 2 };
                    outlierLabels[i] = { ...b, labelY: b.labelY + overlap / 2 };
                  }
                }
              }
            }

            const labelMap = new Map(outlierLabels.map((l) => [l.idx, l]));

            return sortedIndices.map((idx) => {
              const p = filtered[idx];
              const { cx, cy } = pos(idx);
              const col = colourMap[p.team] ?? "#888";
              const isSel = idx === selected;
              const baseR = dotR(p);
              const r = isSel ? baseR + 4 : baseR;
              const label = labelMap.get(idx);

              return (
                <g key={`${p.name}-${idx}`}>
                  {isSel ? (
                    <>
                      <circle cx={cx} cy={cy} r={r + 12} fill={col} opacity={0.07} filter="url(#dotGlow)" />
                      <circle cx={cx} cy={cy} r={r} fill={col} opacity={0.92} stroke="rgba(var(--fs-ink-rgb),0.55)" strokeWidth={2.2} filter="url(#dotShadow)" />
                      <text x={cx} y={cy - r - 8} textAnchor="middle" fontSize="13" fontWeight="800" fill="rgba(var(--fs-ink-rgb),0.95)">
                        {p.name}
                      </text>
                    </>
                  ) : (
                    <>
                      <circle cx={cx} cy={cy} r={r} fill={col} opacity={0.82} stroke="rgba(var(--fs-ink-rgb),0.14)" strokeWidth={0.9} filter="url(#dotShadow)" />
                      {label && (
                        <>
                          {Math.abs(label.labelY - (cy - baseR - 6)) > 3 && (
                            <line x1={cx} y1={cy - baseR - 1.5} x2={cx} y2={label.labelY + 3} stroke="rgba(var(--fs-ink-rgb),0.18)" strokeWidth="0.7" />
                          )}
                          <text x={cx} y={label.labelY} textAnchor="middle" fontSize="11" fontWeight="700" fill="rgba(var(--fs-ink-rgb),0.66)">
                            {label.surname}
                          </text>
                        </>
                      )}
                    </>
                  )}
                  {/* Hit area */}
                  <circle
                    cx={cx} cy={cy} r={20} fill="transparent" className="cursor-pointer"
                    onClick={() => setSelected(selected === idx ? null : idx)}
                    onMouseEnter={() => handleHover(idx)}
                    onMouseLeave={() => setHovered(null)}
                  />
                </g>
              );
            });
          })()}
        </svg>

        {/* Tooltip */}
        {hoveredPlayer && hovered !== null && (
          <div
            className="absolute pointer-events-none z-50 px-3.5 py-2.5 rounded-[11px] border border-text-primary/[0.07] max-w-[220px] whitespace-nowrap"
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
              <span className="font-mono text-[9.5px] font-bold" style={{ color: (colourMap[hoveredPlayer.team] ?? "#888") + "ee" }}>
                {hoveredPlayer.team}
              </span>
              <span className="font-mono text-[9px] font-semibold text-text-primary/45">
                {hoveredPlayer.minutes_played}&apos;
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <div className="text-center">
                <p className="font-mono text-[13px] font-extrabold text-text-primary/85">{hoveredPlayer[xKey]}</p>
                <p className="text-[8px] font-semibold text-text-primary/55 uppercase tracking-wide mt-0.5">{LABELS[xKey]}</p>
              </div>
              <div className="text-center">
                <p className="font-mono text-[13px] font-extrabold text-text-primary/85">{hoveredPlayer[yKey]}</p>
                <p className="text-[8px] font-semibold text-text-primary/55 uppercase tracking-wide mt-0.5">{LABELS[yKey]}</p>
              </div>
              <div className="text-center">
                <p className="font-mono text-[13px] font-extrabold text-text-primary/85">{hoveredPlayer.goals}</p>
                <p className="text-[8px] font-semibold text-text-primary/55 uppercase tracking-wide mt-0.5">Goals</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 items-center px-5 pt-3 pb-1.5 relative z-[1]">
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-text-primary/60">
          <div className="w-2.5 h-2.5 rounded-full" style={{ background: homeColour, opacity: 0.85 }} />
          {homeTeam}
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-text-primary/60">
          <div className="w-2.5 h-2.5 rounded-full" style={{ background: awayColour, opacity: 0.85 }} />
          {awayTeam}
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-text-primary/60">
          <div className="w-3 h-3 rounded-full border-2 border-text-primary/60" style={{ boxShadow: "0 0 6px rgba(var(--fs-ink-rgb),0.18)" }} />
          Selected
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-text-primary/60">
          <svg width="22" height="12"><circle cx="6" cy="6" r="2.5" fill="rgba(var(--fs-ink-rgb),0.5)" /><circle cx="16" cy="6" r="5" fill="rgba(var(--fs-ink-rgb),0.5)" /></svg>
          Size = Minutes
        </div>
      </div>

      {/* Insight bar ── mb-14 (56px) reserves a bottom strip for the
          Shareable share button (right) and watermark (left) when wrapped. */}
      <div className="mx-5 mb-14 px-3 py-2.5 rounded-[9px] bg-text-primary/[0.025] border border-text-primary/[0.05] text-[10px] font-medium text-text-primary/60 leading-relaxed relative z-[1]">
        {insightPlayer ? (
          <span>
            <strong className="text-text-primary/85 font-extrabold">{insightPlayer.name}</strong>
            {" "}({insightPlayer.team}, {insightPlayer.minutes_played}&apos;) —{" "}
            <span className="font-mono font-bold text-[10.5px] text-text-primary/85">{insightPlayer[xKey]}</span> {LABELS[xKey]} ({ordinal(players.filter((p) => p[xKey] > insightPlayer[xKey]).length + 1)} in match),{" "}
            <span className="font-mono font-bold text-[10.5px] text-text-primary/85">{insightPlayer[yKey]}</span> {LABELS[yKey]} ({ordinal(players.filter((p) => p[yKey] > insightPlayer[yKey]).length + 1)} in match)
            {insightPlayer.goals > 0 && <> · {insightPlayer.goals} goal{insightPlayer.goals > 1 ? "s" : ""} scored</>}.
          </span>
        ) : (
          "Tap a story preset or pick axes to explore. Click any player to highlight. Dot size reflects minutes played."
        )}
      </div>

      {/* Bottom accent */}
      <div className="h-[2px] bg-gradient-to-r from-transparent via-text-primary/[0.04] to-transparent" />
    </div>
  );
}
