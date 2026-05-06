"use client";

import { useRef, useEffect, useMemo, useState } from "react";
import type { PlayerProfile } from "@/types/player";
import type { Shot } from "@/types/feed";
import type { StandingsRow } from "@/types/team";
import {
  COL,
  toSvgX as _toSvgX,
  toSvgY as _toSvgY,
  splitLayers,
} from "@/lib/utils/shot-map";

/* ─── Filter config ─── */
type ShotFilter = "all" | "goals" | "on_target";
const FILTERS: { key: ShotFilter; label: string }[] = [
  { key: "all", label: "All shots" },
  { key: "goals", label: "Goals" },
  { key: "on_target", label: "On target" },
];

/* ─── SVG dimensions (same as ShotMapFull) ─── */
const VB_W = 400;
const VB_H = 440;
const PAD_X = 16;
const PAD_Y = 15;
const PITCH_W = VB_W - PAD_X * 2;
const PITCH_H = VB_H - PAD_Y * 2;
const GOAL_H_SVG = 94;
const GOAL_TOP = PAD_Y + (PITCH_H - GOAL_H_SVG) / 2;
const GOAL_NET_W = 20;

function toSvgX(ux: number): number { return _toSvgX(ux, PAD_X, PITCH_W); }
function toSvgY(uy: number): number { return _toSvgY(uy, PAD_Y, PITCH_H); }

/* ─── Pitch geometry (computed once) ─── */
const goalLineX = PAD_X + PITCH_W;
const paW = (16.5 / 52.5) * PITCH_W;
const paH = (40.32 / 68) * PITCH_H;
const paX = goalLineX - paW;
const paTop = PAD_Y + (PITCH_H - paH) / 2;
const syW = (5.5 / 52.5) * PITCH_W;
const syH = (18.32 / 68) * PITCH_H;
const syX = goalLineX - syW;
const syTop = PAD_Y + (PITCH_H - syH) / 2;
const penSpotX = goalLineX - (11 / 52.5) * PITCH_W;
const penSpotY = PAD_Y + PITCH_H / 2;
const arcR = (9.15 / 52.5) * PITCH_W;
const goalPostTop = GOAL_TOP;
const goalPostBot = GOAL_TOP + GOAL_H_SVG;
const goalNetRight = goalLineX + GOAL_NET_W;

/* ═══════════════════════════════════════════════════════════
   Single shot-map pitch (static, no zoom/pan)
   ═══════════════════════════════════════════════════════════ */
function ShotPitch({ shots, goalColour }: { shots: Shot[]; goalColour: string }) {
  const { missedBlocked, saved, posts, goalShots } = splitLayers(shots);
  const hR = PITCH_H * 0.12;
  const cx = PAD_X;
  const cy = PAD_Y + PITCH_H / 2;

  return (
    <div
      className="relative w-full rounded-lg overflow-hidden"
      style={{
        aspectRatio: `${VB_W} / ${VB_H}`,
        background: "rgba(255,255,255,0.018)",
        border: "1px solid rgba(255,255,255,0.045)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.03), 0 0 30px rgba(0,0,0,0.3)",
      }}
    >
      {/* Glass tint */}
      <div
        className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
        style={{
          background: "linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)",
          borderRadius: "8px 0 0 0",
        }}
      />
      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
        <defs>
          <linearGradient id="compareTint" x1="0.3" y1="0" x2="0.7" y2="1">
            <stop offset="0%" stopColor={goalColour} stopOpacity="0.04" />
            <stop offset="100%" stopColor={goalColour} stopOpacity="0.008" />
          </linearGradient>
          <filter id="compareGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="1.5" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        <rect x="0" y="0" width={VB_W} height={VB_H} fill={`url(#compareTint)`} />

        {/* Pitch markings */}
        <rect x={PAD_X} y={PAD_Y} width={PITCH_W} height={PITCH_H} rx="2" fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth={1.2} />
        <rect x={paX} y={paTop} width={paW} height={paH} fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth={0.8} />
        <rect x={syX} y={syTop} width={syW} height={syH} fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth={0.8} />
        <circle cx={penSpotX} cy={penSpotY} r={2} fill="rgba(255,255,255,0.06)" />
        <path d={`M ${paX} ${paTop + 12} A ${arcR} ${arcR} 0 0 0 ${paX} ${paTop + paH - 12}`} fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth={0.8} />
        <path d={`M ${cx} ${cy - hR} A ${hR} ${hR} 0 0 1 ${cx} ${cy + hR}`} fill="none" stroke="rgba(255,255,255,0.025)" strokeWidth={0.8} />

        {/* Goal net */}
        <rect x={goalLineX} y={goalPostTop} width={GOAL_NET_W} height={GOAL_H_SVG} rx="1.5" fill="rgba(255,255,255,0.012)" />
        {[1,2,3,4,5].map(i => (
          <line key={`nv-${i}`} x1={goalLineX + (i * GOAL_NET_W) / 6} y1={goalPostTop} x2={goalLineX + (i * GOAL_NET_W) / 6} y2={goalPostBot} stroke="rgba(255,255,255,0.035)" strokeWidth={0.25} />
        ))}
        {[1,2].map(i => (
          <line key={`nh-${i}`} x1={goalLineX} y1={goalPostTop + (i * GOAL_H_SVG) / 3} x2={goalNetRight} y2={goalPostTop + (i * GOAL_H_SVG) / 3} stroke="rgba(255,255,255,0.025)" strokeWidth={0.25} />
        ))}
        <line x1={goalLineX} y1={goalPostTop} x2={goalLineX + 0.5} y2={goalPostBot} stroke="rgba(255,255,255,0.18)" strokeWidth={1.4} strokeLinecap="round" />
        <line x1={goalLineX} y1={goalPostTop} x2={goalNetRight + 0.3} y2={goalPostTop} stroke="rgba(255,255,255,0.18)" strokeWidth={1.4} strokeLinecap="round" />
        <line x1={goalLineX} y1={goalPostBot} x2={goalNetRight + 0.3} y2={goalPostBot} stroke="rgba(255,255,255,0.18)" strokeWidth={1.4} strokeLinecap="round" />

        {/* Layer 1: Missed + Blocked */}
        {missedBlocked.map((s, i) => (
          <circle key={`m-${i}`} cx={toSvgX(s.x)} cy={toSvgY(s.y)} r={3} fill="rgba(150,150,160,0.30)" />
        ))}
        {/* Layer 2: Saved */}
        {saved.map((s, i) => (
          <g key={`s-${i}`}>
            <circle cx={toSvgX(s.x)} cy={toSvgY(s.y)} r={4.5} fill="none" stroke={COL.SavedShot} strokeWidth={0.7} opacity={0.30} />
            <circle cx={toSvgX(s.x)} cy={toSvgY(s.y)} r={2.5} fill={COL.SavedShot} opacity={0.45} />
          </g>
        ))}
        {/* Layer 3: Post */}
        {posts.map((s, i) => (
          <g key={`p-${i}`}>
            <circle cx={toSvgX(s.x)} cy={toSvgY(s.y)} r={4} fill="none" stroke={COL.ShotOnPost} strokeWidth={0.8} opacity={0.50} />
            <circle cx={toSvgX(s.x)} cy={toSvgY(s.y)} r={2} fill={COL.ShotOnPost} opacity={0.55} />
          </g>
        ))}
        {/* Layer 4: Goals (team colour) */}
        {goalShots.map((s, i) => (
          <g key={`g-${i}`}>
            <circle cx={toSvgX(s.x)} cy={toSvgY(s.y)} r={8} fill={goalColour} opacity={0.04} />
            <circle cx={toSvgX(s.x)} cy={toSvgY(s.y)} r={5.5} fill={goalColour} opacity={0.07} />
            <circle cx={toSvgX(s.x)} cy={toSvgY(s.y)} r={4} fill={goalColour} opacity={0.88} filter="url(#compareGlow)" />
          </g>
        ))}
      </svg>
    </div>
  );
}

/* ─── Mini stats strip above each pitch ─── */
function StatsStrip({ shots, colour }: { shots: Shot[]; colour: string }) {
  const goals = shots.filter(s => s.result === "Goal").length;
  const onTarget = shots.filter(s => s.result === "Goal" || s.result === "SavedShot").length;
  const totalXg = shots.reduce((sum, s) => sum + Number(s.xg), 0);
  const conv = shots.length > 0 ? ((goals / shots.length) * 100).toFixed(0) : "0";

  const items = [
    { v: String(shots.length), l: "shots" },
    { v: String(onTarget), l: "on target" },
    { v: String(goals), l: "goals" },
    { v: totalXg.toFixed(1), l: "xG" },
    { v: `${conv}%`, l: "conv." },
  ];

  return (
    <div className="flex justify-center gap-2 sm:gap-3">
      {items.map(item => (
        <div key={item.l} className="text-center">
          <p className="text-[13px] sm:text-[15px] font-medium tabular-nums" style={{ color: colour }}>{item.v}</p>
          <p className="text-white/25 text-[9px] sm:text-[10px]">{item.l}</p>
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */
interface CompareShotMapProps {
  playerA: PlayerProfile;
  playerB: PlayerProfile;
  shotsA: Shot[];
  shotsB: Shot[];
  colourA: string;
  colourB: string;
  standings: StandingsRow[];
}

export function CompareShotMap({
  playerA, playerB, shotsA, shotsB, colourA, colourB, standings,
}: CompareShotMapProps) {
  const [opponentFilter, setOpponentFilter] = useState<string>("all");
  const [isOpponentMenuOpen, setIsOpponentMenuOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<ShotFilter>("all");
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpponentMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Team badge mapping (same logic as CompareHeatmap)
  const teamBadges = useMemo(() => {
    const map: Record<string, string> = {};
    const overrides: Record<string, string> = {
      Wolves: "Wolverhampton Wanderers",
      Tottenham: "Tottenham Hotspur",
      Brighton: "Brighton & Hove Albion",
      "West Ham": "West Ham United",
      Bournemouth: "AFC Bournemouth",
      Sunderland: "Sunderland AFC",
      Newcastle: "Newcastle United",
      Leicester: "Leicester City",
    };
    standings.forEach(s => {
      map[s.team_name] = s.badge_url || "";
      const simple = s.team_name
        .replace(/ FC$/i, "").replace(/^AFC /i, "")
        .replace(/ United$/i, "").replace(/ Wanderers$/i, "")
        .replace(/ Hotspur$/i, "").replace(/ & Hove Albion$/i, "").trim();
      if (!map[simple]) map[simple] = s.badge_url || "";
    });
    Object.entries(overrides).forEach(([short, full]) => {
      if (map[full] && !map[short]) map[short] = map[full];
    });
    return map;
  }, [standings]);

  // Unique opponents (union of both players, excluding own teams)
  const uniqueOpponents = useMemo(() => {
    const opps = new Set<string>();
    const add = (s: Shot, ownTeam: string | null) => {
      if (s.home_team && s.home_team !== ownTeam) opps.add(s.home_team);
      if (s.away_team && s.away_team !== ownTeam) opps.add(s.away_team);
    };
    shotsA.forEach(s => add(s, playerA.team_name));
    shotsB.forEach(s => add(s, playerB.team_name));
    return Array.from(opps)
      .filter(o => o !== playerA.team_name && o !== playerB.team_name)
      .sort();
  }, [shotsA, shotsB, playerA.team_name, playerB.team_name]);

  // Filter by opponent
  const filterByOpponent = (shots: Shot[], ownTeam: string | null) =>
    opponentFilter === "all"
      ? shots
      : shots.filter(s => {
          const opp = s.home_team === ownTeam ? s.away_team : s.home_team;
          return opp === opponentFilter;
        });

  // Filter by shot type
  const filterByType = (shots: Shot[]) => {
    if (activeFilter === "goals") return shots.filter(s => s.result === "Goal");
    if (activeFilter === "on_target") return shots.filter(s => s.result === "Goal" || s.result === "SavedShot");
    return shots;
  };

  const oppFilteredA = useMemo(() => filterByOpponent(shotsA, playerA.team_name), [shotsA, opponentFilter, playerA.team_name]);
  const oppFilteredB = useMemo(() => filterByOpponent(shotsB, playerB.team_name), [shotsB, opponentFilter, playerB.team_name]);
  const filteredA = useMemo(() => filterByType(oppFilteredA), [oppFilteredA, activeFilter]);
  const filteredB = useMemo(() => filterByType(oppFilteredB), [oppFilteredB, activeFilter]);

  // Build legend from union of both filtered sets
  const legend = useMemo(() => {
    const all = [...filteredA, ...filteredB];
    const goalsCount = all.filter(s => s.result === "Goal").length;
    const savedCount = all.filter(s => s.result === "SavedShot").length;
    const postsCount = all.filter(s => s.result === "ShotOnPost").length;
    const missedCount = all.filter(s => s.result === "MissedShots" || s.result === "BlockedShot").length;
    return [
      { key: "Goal", label: "Goal", count: goalsCount, colour: "#fff" },
      { key: "Save", label: "Saved", count: savedCount, colour: COL.SavedShot },
      { key: "Post", label: "Post", count: postsCount, colour: COL.ShotOnPost },
      { key: "Miss", label: "Missed", count: missedCount, colour: "rgba(150,150,160,0.5)" },
    ].filter(l => l.count > 0);
  }, [filteredA, filteredB]);

  return (
    <div className="space-y-3">
      {/* Header + dropdown */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold">
          Shot Map
        </h2>
        <div className="flex items-center gap-2">
          {/* Opponent dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setIsOpponentMenuOpen(!isOpponentMenuOpen)}
              className="flex items-center gap-2 bg-white/[0.03] border border-white/10 rounded-md py-1.5 pl-2.5 pr-8 text-xs text-white/80 focus:outline-none hover:bg-white/[0.05] transition-colors min-w-[160px]"
            >
              {opponentFilter === "all" ? (
                <div className="w-4 h-4 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                  <div className="w-1.5 h-1.5 rounded-full bg-white/20" />
                </div>
              ) : (
                <img src={teamBadges[opponentFilter]} alt={opponentFilter} className="w-4 h-4 object-contain" onError={e => (e.currentTarget.style.display = "none")} />
              )}
              <span className="truncate">{opponentFilter === "all" ? "All Opponents" : opponentFilter}</span>
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-white/40">
                <svg width="10" height="6" viewBox="0 0 10 6" fill="none" className={`transition-transform duration-200 ${isOpponentMenuOpen ? "rotate-180" : ""}`}>
                  <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </button>

            {isOpponentMenuOpen && (
              <div className="absolute top-full left-0 mt-1 w-full max-h-[240px] overflow-y-auto bg-[#0b1015] border border-white/10 rounded-md shadow-2xl z-[50] scrollbar-thin scrollbar-thumb-white/10">
                <button
                  onClick={() => { setOpponentFilter("all"); setIsOpponentMenuOpen(false); }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors hover:bg-white/5 ${opponentFilter === "all" ? "bg-white/[0.04] text-white" : "text-white/60"}`}
                >
                  <div className="w-4 h-4 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-white/20" />
                  </div>
                  <span>All Opponents</span>
                </button>
                {uniqueOpponents.map(opp => (
                  <button
                    key={opp}
                    onClick={() => { setOpponentFilter(opp); setIsOpponentMenuOpen(false); }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors hover:bg-white/5 ${opponentFilter === opp ? "bg-white/[0.04] text-white" : "text-white/60"}`}
                  >
                    <img src={teamBadges[opp]} alt={opp} className="w-4 h-4 object-contain" onError={e => (e.currentTarget.style.display = "none")} />
                    <span className="truncate">{opp}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-4 sm:p-6 overflow-hidden" style={{ background: "#0a0a0a" }}>
        {/* Filter pills */}
        <div className="flex justify-center gap-1.5 mb-4">
          {FILTERS.map(f => (
            <button
              key={f.key}
              onClick={() => setActiveFilter(f.key)}
              className={`shrink-0 px-3 py-1 rounded-full text-[11px] border transition-all ${
                activeFilter === f.key
                  ? "bg-white/[0.07] border-white/20 text-white/70"
                  : "bg-transparent border-white/[0.08] text-white/25"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Desktop: side-by-side horizontal */}
        <div className="hidden sm:grid grid-cols-2 gap-6 items-start">
          <div className="space-y-3">
            <p className="text-center text-xs font-medium text-white/40 uppercase tracking-wider">{playerA.name}</p>
            <StatsStrip shots={oppFilteredA} colour={colourA} />
            <ShotPitch shots={filteredA} goalColour={colourA} />
          </div>
          <div className="space-y-3">
            <p className="text-center text-xs font-medium text-white/40 uppercase tracking-wider">{playerB.name}</p>
            <StatsStrip shots={oppFilteredB} colour={colourB} />
            <ShotPitch shots={filteredB} goalColour={colourB} />
          </div>
        </div>

        {/* Mobile: stacked */}
        <div className="flex sm:hidden flex-col gap-6">
          <div className="space-y-3">
            <p className="text-center text-[10px] font-medium text-white/40 uppercase tracking-wider">{playerA.name}</p>
            <StatsStrip shots={oppFilteredA} colour={colourA} />
            <ShotPitch shots={filteredA} goalColour={colourA} />
          </div>
          <div className="space-y-3">
            <p className="text-center text-[10px] font-medium text-white/40 uppercase tracking-wider">{playerB.name}</p>
            <StatsStrip shots={oppFilteredB} colour={colourB} />
            <ShotPitch shots={filteredB} goalColour={colourB} />
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center justify-center gap-3 mt-4 flex-wrap">
          {legend.map(l => (
            <div key={l.key} className="flex items-center gap-1.5">
              <svg width="10" height="10" viewBox="0 0 12 12" className="shrink-0">
                {l.key === "Goal" ? (
                  <>
                    <circle cx="6" cy="6" r="5.5" fill={colourA} opacity="0.3" />
                    <circle cx="6" cy="6" r="3.5" fill={colourA} opacity="0.9" />
                  </>
                ) : l.key === "Save" ? (
                  <>
                    <circle cx="6" cy="6" r="5" fill="none" stroke={l.colour} strokeWidth="0.8" opacity="0.4" />
                    <circle cx="6" cy="6" r="3" fill={l.colour} opacity="0.55" />
                  </>
                ) : l.key === "Post" ? (
                  <>
                    <circle cx="6" cy="6" r="4.5" fill="none" stroke={l.colour} strokeWidth="0.9" opacity="0.6" />
                    <circle cx="6" cy="6" r="2.5" fill={l.colour} opacity="0.65" />
                  </>
                ) : (
                  <circle cx="6" cy="6" r="3.5" fill={l.colour} opacity="0.5" />
                )}
              </svg>
              <span className="text-white/25 text-[10px]">
                {l.label} <span className="text-white/50 font-medium">{l.count}</span>
              </span>
            </div>
          ))}
        </div>

        {/* Direction indicator */}
        <div className="flex items-center justify-end mt-6 gap-1.5 text-white/15 text-[11px] pr-2">
          <span>Attack</span>
          <div className="flex items-center gap-0.5">
            <div className="w-8 h-[1.5px] bg-white/15" />
            <div className="w-0 h-0" style={{ borderTop: "4px solid transparent", borderBottom: "4px solid transparent", borderLeft: "6px solid rgba(255,255,255,0.15)" }} />
          </div>
        </div>
      </div>
    </div>
  );
}
