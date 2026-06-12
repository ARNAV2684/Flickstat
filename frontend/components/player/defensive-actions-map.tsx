"use client";

import { useState, useMemo } from "react";
import type { DefensiveAction, DefensiveFilter, PlayerEventStats } from "@/types/player";
import { formatMatchLabel } from "@/lib/utils/match-label";
import { MatchFilterStrip, extractMatches, filterByMatch, type MatchSelection, type TeamBadge } from "./match-filter-strip";

/* ─── Colour palette (muted, premium) ─── */
const COL: Record<string, string> = {
  Tackle: "#C2605A",
  Interception: "#7A8ABF",
  BallRecovery: "#5CA897",
  Aerial: "#B89E5C",
  Clearance: "#6A9EAF",
};

/* ─── Filter config ─── */
const FILTERS: { key: DefensiveFilter; label: string }[] = [
  { key: "all", label: "All actions" },
  { key: "Tackle", label: "Tackles" },
  { key: "Interception", label: "Interceptions" },
  { key: "BallRecovery", label: "Recoveries" },
  { key: "Aerial", label: "Aerials" },
  { key: "Clearance", label: "Clearances" },
];

/* ─── SVG dimensions — full pitch, horizontal ─── */
const VB_W = 360;
const VB_H = 234;
const PAD = 8;
const PITCH_W = VB_W - PAD * 2;
const PITCH_H = VB_H - PAD * 2;

/** WhoScored x (0–100) → SVG x (left to right) */
function toSvgX(wsX: number): number {
  return PAD + (wsX / 100) * PITCH_W;
}

/** WhoScored y (0=right, 100=left) → SVG y (top to bottom, flipped) */
function toSvgY(wsY: number): number {
  return PAD + ((100 - wsY) / 100) * PITCH_H;
}

/* ─── Pill icon SVGs (10×10 viewBox) ─── */
function PillIcon({ type }: { type: DefensiveFilter }) {
  if (type === "all") {
    return (
      <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 10 10">
        <circle cx="5" cy="5" r="3" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
        <circle cx="5" cy="5" r="0.8" fill="rgba(255,255,255,0.4)" />
      </svg>
    );
  }
  const col = COL[type] ?? "#fff";
  switch (type) {
    case "Tackle":
      return (
        <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 10 10">
          <line x1="2.5" y1="2.5" x2="7.5" y2="7.5" stroke={col} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="7.5" y1="2.5" x2="2.5" y2="7.5" stroke={col} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "Interception":
      return (
        <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 10 10">
          <polygon points="5,1.5 8.5,5 5,8.5 1.5,5" fill={col} fillOpacity="0.25" stroke={col} strokeWidth="1" />
        </svg>
      );
    case "BallRecovery":
      return (
        <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 10 10">
          <circle cx="5" cy="5" r="3.2" fill={col} fillOpacity="0.25" stroke={col} strokeWidth="1" />
        </svg>
      );
    case "Aerial":
      return (
        <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 10 10">
          <polyline points="2,7 5,2.5 8,7" fill="none" stroke={col} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "Clearance":
      return (
        <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 10 10">
          <rect x="1.5" y="3.5" width="7" height="3" rx="1.5" fill={col} fillOpacity="0.25" stroke={col} strokeWidth="0.9" />
        </svg>
      );
    default:
      return null;
  }
}

/* ─── Shape renderers for pitch markers ─── */
function TackleMarker({ cx, cy, won }: { cx: number; cy: number; won: boolean }) {
  const s = won ? 4 : 3;
  const sw = won ? 1.6 : 0.9;
  const col = COL.Tackle;
  return (
    <g opacity={won ? 0.75 : 0.3}>
      <line x1={cx - s} y1={cy - s} x2={cx + s} y2={cy + s} stroke={col} strokeWidth={sw} strokeLinecap="round" />
      <line x1={cx + s} y1={cy - s} x2={cx - s} y2={cy + s} stroke={col} strokeWidth={sw} strokeLinecap="round" />
    </g>
  );
}

function InterceptionMarker({ cx, cy, won }: { cx: number; cy: number; won: boolean }) {
  const s = won ? 4.5 : 3.5;
  const col = COL.Interception;
  const pts = `${cx},${cy - s} ${cx + s},${cy} ${cx},${cy + s} ${cx - s},${cy}`;
  return (
    <g opacity={won ? 0.75 : 0.3}>
      <polygon points={pts} fill={won ? col : "none"} fillOpacity={won ? 0.25 : 0} stroke={col} strokeWidth={won ? 1.2 : 0.8} />
    </g>
  );
}

function RecoveryMarker({ cx, cy, won }: { cx: number; cy: number; won: boolean }) {
  const r = won ? 3.8 : 3;
  const col = COL.BallRecovery;
  return (
    <g opacity={won ? 0.7 : 0.3}>
      <circle cx={cx} cy={cy} r={r} fill={won ? col : "none"} fillOpacity={won ? 0.22 : 0} stroke={col} strokeWidth={won ? 1.1 : 0.8} />
    </g>
  );
}

function AerialMarker({ cx, cy, won }: { cx: number; cy: number; won: boolean }) {
  const s = won ? 4 : 3.2;
  const h = won ? 5 : 4;
  const col = COL.Aerial;
  return (
    <g opacity={won ? 0.7 : 0.28}>
      <polyline
        points={`${cx - s},${cy + h * 0.4} ${cx},${cy - h * 0.5} ${cx + s},${cy + h * 0.4}`}
        fill="none" stroke={col} strokeWidth={won ? 1.5 : 0.9} strokeLinecap="round" strokeLinejoin="round"
      />
    </g>
  );
}

function ClearanceMarker({ cx, cy, won }: { cx: number; cy: number; won: boolean }) {
  const w = won ? 5.5 : 4;
  const h = won ? 2.5 : 2;
  const col = COL.Clearance;
  return (
    <g opacity={won ? 0.65 : 0.25}>
      <rect x={cx - w} y={cy - h} width={w * 2} height={h * 2} rx={h} fill={won ? col : "none"} fillOpacity={won ? 0.2 : 0} stroke={col} strokeWidth={won ? 1.1 : 0.7} />
    </g>
  );
}

const MARKER: Record<string, React.FC<{ cx: number; cy: number; won: boolean }>> = {
  Tackle: TackleMarker,
  Interception: InterceptionMarker,
  BallRecovery: RecoveryMarker,
  Aerial: AerialMarker,
  Clearance: ClearanceMarker,
};

function isWon(outcome: string): boolean {
  return outcome === "Successful" || outcome === "successful";
}

/* ─── Zone classification (WhoScored coords 0-100, full pitch) ─── */
function classifyDefZone(wsX: number, wsY: number): string {
  // wsX 0=left (own goal), 100=right (opponent goal)
  // wsY 0=right touchline, 100=left touchline (inverted)
  if (wsX <= 17) return "Own Box";
  if (wsX <= 33) return "Defensive Third";
  if (wsX <= 67) return "Middle Third";
  if (wsX <= 83) return "Attacking Third";
  return "Opponent Box";
}

const EVENT_LABELS: Record<string, string> = {
  Tackle: "Tackle",
  Interception: "Interception",
  BallRecovery: "Ball Recovery",
  Aerial: "Aerial Duel",
  Clearance: "Clearance",
};

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */
interface DefensiveActionsMapProps {
  actions: DefensiveAction[];
  playerName: string;
  teamColour: string | null;
  teamName: string | null;
  eventStats: PlayerEventStats | null;
  teams?: TeamBadge[];
  /** No-match-selected subtitle (default EPL). WC passes "World Cup 2026". */
  competitionLabel?: string;
  /** Hide the (H)/(A) venue tag — WC fixtures are neutral single-legs. */
  neutralVenue?: boolean;
}

export function DefensiveActionsMap({
  actions,
  playerName,
  teamColour,
  teamName,
  eventStats,
  teams = [],
  competitionLabel = "2025/26 · Premier League",
  neutralVenue = false,
}: DefensiveActionsMapProps) {
  const [activeFilter, setActiveFilter] = useState<DefensiveFilter>("all");
  const [selectedAction, setSelectedAction] = useState<DefensiveAction | null>(null);
  const [matchSelection, setMatchSelection] = useState<MatchSelection>("all");

  const colour = teamColour || "#ffffff";

  /* ─── Match filter options ─── */
  const matchOptions = useMemo(() => extractMatches(actions, teamName, teams), [actions, teamName, teams]);

  if (actions.length === 0) return null;

  /* ─── Apply match filter first ─── */
  const matchFiltered = filterByMatch(actions, matchSelection);

  /* ─── Stats — from eventStats for season, from events for match filter ─── */
  const stats = matchSelection === "all"
    ? [
        { label: "Tackles", value: eventStats?.total_tackles ?? 0 },
        { label: "Intercept.", value: eventStats?.interceptions ?? 0 },
        { label: "Recoveries", value: eventStats?.ball_recoveries ?? 0 },
        { label: "Aerials", value: eventStats?.total_aerials ?? 0 },
        { label: "Clearances", value: eventStats?.clearances ?? 0 },
      ]
    : [
        { label: "Tackles", value: matchFiltered.filter((a) => a.event_type === "Tackle").length },
        { label: "Intercept.", value: matchFiltered.filter((a) => a.event_type === "Interception").length },
        { label: "Recoveries", value: matchFiltered.filter((a) => a.event_type === "BallRecovery").length },
        { label: "Aerials", value: matchFiltered.filter((a) => a.event_type === "Aerial").length },
        { label: "Clearances", value: matchFiltered.filter((a) => a.event_type === "Clearance").length },
      ];

  /* ─── Filter actions by type ─── */
  const filtered = activeFilter === "all"
    ? matchFiltered
    : matchFiltered.filter((a) => a.event_type === activeFilter);

  /* ─── Tap handler ─── */
  function handleInteraction(
    e: React.MouseEvent<SVGSVGElement> | React.TouchEvent<SVGSVGElement>,
  ) {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();

    let clientX: number, clientY: number;
    if ("touches" in e) {
      if (e.touches.length === 0) return;
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    // Map screen → viewBox → WhoScored coords
    const svgX = ((clientX - rect.left) / rect.width) * VB_W;
    const svgY = ((clientY - rect.top) / rect.height) * VB_H;
    const wsX = ((svgX - PAD) / PITCH_W) * 100;
    const wsY = 100 - ((svgY - PAD) / PITCH_H) * 100;

    let best: DefensiveAction | null = null;
    let bestDist = Infinity;
    for (const a of filtered) {
      const dx = wsX - a.x;
      const dy = wsY - a.y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }

    // Within ~6 units radius
    if (best && bestDist < 36) {
      setSelectedAction(best);
    } else {
      setSelectedAction(null);
    }
  }

  /* ─── Pitch geometry ─── */
  const L = "rgba(255,255,255,0.04)"; // pitch line colour
  // Penalty areas
  const boxW = PITCH_W * 0.18;
  const boxH = PITCH_H * 0.62;
  const boxY = PAD + (PITCH_H - boxH) / 2;
  const sixW = PITCH_W * 0.06;
  const sixH = PITCH_H * 0.28;
  const sixY = PAD + (PITCH_H - sixH) / 2;
  // Goal areas
  const goalH = PITCH_H * 0.2;
  const goalY = PAD + (PITCH_H - goalH) / 2;
  // Centre
  const midX = PAD + PITCH_W / 2;
  const midY = PAD + PITCH_H / 2;
  const circleR = PITCH_H * 0.15;

  return (
    <div>
      <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
        Defensive Actions Map
      </h2>
      <div
        // pb-12 reserves a 48px strip at the bottom for the Shareable share
        // button (right) and the capture-only watermark (left) so they
        // don't overlap the Successful/Unsuccessful outcome legend below.
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4 pb-12"
        style={{ background: "#0a0a0a" }}
      >
        {/* ── Header ── */}
        <div className="mb-3">
          <p className="text-[#e8e8e8] text-[15px] font-medium">{playerName}</p>
          <p className="text-white/20 text-xs mt-0.5">
            {matchSelection !== "all" && (() => {
              const m = matchOptions.find((mo) => mo.key === matchSelection);
              return m ? `vs ${m.opponent}${neutralVenue ? "" : ` (${m.venue})`} · ${m.dateLabel}` : null;
            })() || competitionLabel}
          </p>
        </div>

        {/* ── Stats row ── */}
        <div className="flex gap-4 mb-3">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col">
              <span className="text-[#e8e8e8] text-lg font-bold tabular-nums font-mono leading-tight">
                {s.value}
              </span>
              <span className="text-white/22 text-[7px] uppercase tracking-wide mt-0.5">
                {s.label}
              </span>
            </div>
          ))}
        </div>

        {/* ── Pitch container — glassmorphism ── */}
        <div
          className="relative w-full overflow-hidden rounded-lg"
          style={{
            aspectRatio: `${VB_W} / ${VB_H}`,
            background: "rgba(255,255,255,0.018)",
            border: "1px solid rgba(255,255,255,0.045)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.03), 0 0 30px rgba(0,0,0,0.3)",
          }}
        >
          {/* Glass sheen */}
          <div
            className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
            style={{
              background: "linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)",
              borderRadius: "8px 0 0 0",
            }}
          />

          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
            onClick={handleInteraction}
            onTouchStart={handleInteraction}
          >
            <defs>
              <linearGradient id="defGlassTint" x1="0" y1="0" x2="1" y2="0.5">
                <stop offset="0%" stopColor={colour} stopOpacity="0.02" />
                <stop offset="100%" stopColor={colour} stopOpacity="0.004" />
              </linearGradient>
            </defs>

            {/* Glass tint */}
            <rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#defGlassTint)" />

            {/* ═══ PITCH MARKINGS ═══ */}
            {/* Outline */}
            <rect x={PAD} y={PAD} width={PITCH_W} height={PITCH_H} rx="3" fill="none" stroke={L} strokeWidth="0.6" />
            {/* Half-way line */}
            <line x1={midX} y1={PAD} x2={midX} y2={PAD + PITCH_H} stroke={L} strokeWidth="0.5" />
            {/* Centre circle */}
            <circle cx={midX} cy={midY} r={circleR} fill="none" stroke={L} strokeWidth="0.5" />
            <circle cx={midX} cy={midY} r="1" fill="rgba(255,255,255,0.03)" />

            {/* Left penalty area */}
            <rect x={PAD} y={boxY} width={boxW} height={boxH} fill="none" stroke={L} strokeWidth="0.5" />
            <rect x={PAD} y={sixY} width={sixW} height={sixH} fill="none" stroke={L} strokeWidth="0.4" />
            {/* Left goal */}
            <rect x={PAD - 8} y={goalY} width={8} height={goalH} rx="1" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="0.5" />

            {/* Right penalty area */}
            <rect x={PAD + PITCH_W - boxW} y={boxY} width={boxW} height={boxH} fill="none" stroke={L} strokeWidth="0.5" />
            <rect x={PAD + PITCH_W - sixW} y={sixY} width={sixW} height={sixH} fill="none" stroke={L} strokeWidth="0.4" />
            {/* Right goal */}
            <rect x={PAD + PITCH_W} y={goalY} width={8} height={goalH} rx="1" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="0.4" />

            {/* ═══ ACTION MARKERS ═══ */}
            {filtered.map((a, i) => {
              const Marker = MARKER[a.event_type];
              if (!Marker) return null;
              return (
                <Marker
                  key={i}
                  cx={toSvgX(a.x)}
                  cy={toSvgY(a.y)}
                  won={isWon(a.outcome)}
                />
              );
            })}
          </svg>
        </div>

        {/* ── Direction indicator ── */}
        <div className="flex items-center justify-end mt-2 gap-1.5 text-white/35 text-[11px]">
          <span>Attack</span>
          <div className="flex items-center gap-0.5">
            <div className="w-8 h-[1.5px] bg-white/30" />
            <div
              className="w-0 h-0"
              style={{
                borderTop: "4px solid transparent",
                borderBottom: "4px solid transparent",
                borderLeft: "6px solid rgba(255,255,255,0.30)",
              }}
            />
          </div>
        </div>

        {/* ── Info bar (on tap) ── */}
        {selectedAction && (
          <div className="mt-2 bg-white/[0.03] border border-white/[0.06] rounded-[10px] px-3.5 py-2.5">
            <div className="flex items-center gap-2 mb-1.5">
              <PillIcon type={selectedAction.event_type as DefensiveFilter} />
              <p className="text-white/80 text-[13px] font-medium">
                {EVENT_LABELS[selectedAction.event_type] ?? selectedAction.event_type} · {selectedAction.minute}&apos;
                <span className="text-white/35 font-normal ml-1.5">
                  {formatMatchLabel(selectedAction.home_team, selectedAction.away_team, selectedAction.match_date, teamName)}
                </span>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Outcome</span>
                <span className={`text-xs font-medium ${isWon(selectedAction.outcome) ? "text-emerald-400/70" : "text-red-400/60"}`}>
                  {isWon(selectedAction.outcome) ? "Won" : "Lost"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Zone</span>
                <span className="text-white/60 text-xs font-medium">
                  {classifyDefZone(selectedAction.x, selectedAction.y)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ── Filter pills ── */}
        <div className="flex gap-1.5 mt-2 overflow-x-auto hide-scrollbar pb-0.5 flex-wrap">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => { setActiveFilter(f.key); setSelectedAction(null); }}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-semibold border transition-all tracking-wide ${
                activeFilter === f.key
                  ? "bg-white/[0.05] border-white/[0.10] text-white/65"
                  : "bg-transparent border-white/[0.06] text-white/30"
              }`}
            >
              <PillIcon type={f.key} />
              {f.label}
            </button>
          ))}
        </div>

        {/* ── Match filter ── */}
        <MatchFilterStrip
          matches={matchOptions}
          selected={matchSelection}
          neutralVenue={neutralVenue}
          onChange={(next) => { setMatchSelection(next); setSelectedAction(null); }}
        />

        {/* ── Outcome legend — mirrors the pitch marker styling ── */}
        <div className="flex items-center gap-5 mt-3 px-0.5 text-[10px] tracking-wide">
          <div className="flex items-center gap-1.5">
            <svg className="w-3 h-3" viewBox="0 0 10 10">
              <circle
                cx="5"
                cy="5"
                r="3.5"
                fill="rgba(255,255,255,0.28)"
                stroke="rgba(255,255,255,0.85)"
                strokeWidth="1.2"
                opacity="0.9"
              />
            </svg>
            <span className="text-white/65">Successful</span>
          </div>
          <div className="flex items-center gap-1.5">
            <svg className="w-3 h-3" viewBox="0 0 10 10">
              <circle
                cx="5"
                cy="5"
                r="3"
                fill="none"
                stroke="rgba(255,255,255,0.38)"
                strokeWidth="0.9"
                opacity="0.55"
              />
            </svg>
            <span className="text-white/35">Unsuccessful</span>
          </div>
        </div>
      </div>
    </div>
  );
}
