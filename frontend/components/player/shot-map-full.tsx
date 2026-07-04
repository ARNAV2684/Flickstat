"use client";

import { useState, useCallback, useRef, useEffect, useId, useMemo } from "react";
import type { Shot } from "@/types/feed";
import {
  COL,
  resultLabel,
  classifyZone,
  toSvgX as _toSvgX,
  toSvgY as _toSvgY,
  splitLayers,
  SITUATION_LABELS,
  BODY_LABELS,
} from "@/lib/utils/shot-map";
import { formatMatchLabel } from "@/lib/utils/match-label";
import { MatchFilterStrip, extractMatches, filterByMatch, type MatchSelection, type TeamBadge } from "./match-filter-strip";

/* ─── Filter config ─── */
type ShotFilter = "all" | "goals" | "on_target";

const FILTERS: { key: ShotFilter; label: string }[] = [
  { key: "all", label: "All shots" },
  { key: "goals", label: "Goals" },
  { key: "on_target", label: "On target" },
];

/** Own goals get their own red marker so they never read as a goal the player
 *  scored — and they're excluded from his goal / on-target tallies. */
const OWN_GOAL_COL = "#F4516C";
const isOwnGoal = (s: Shot) => s.is_own_goal === true;

/* ─── SVG dimensions ─── */
const VB_W = 350;
const VB_H = 270;
const PAD_X = 16;
const PAD_Y = 15;
const PITCH_W = VB_W - PAD_X * 2;
const PITCH_H = VB_H - PAD_Y * 2;

const GOAL_H_SVG = 94;
const GOAL_TOP = PAD_Y + (PITCH_H - GOAL_H_SVG) / 2;
const GOAL_NET_W = 20;

/* ─── Zoom constants ─── */
const MIN_SCALE = 1;
const MAX_SCALE = 4;
const TAP_MOVE_THRESHOLD = 6;
const TAP_HIT_RADIUS = 18; // viewBox units around a tap to find nearest shot

function toSvgX(ux: number): number {
  return _toSvgX(ux, PAD_X, PITCH_W);
}
function toSvgY(uy: number): number {
  return _toSvgY(uy, PAD_Y, PITCH_H);
}

/* ─── Transform types ─── */
interface Transform {
  scale: number;
  tx: number;
  ty: number;
}

const IDENTITY: Transform = { scale: 1, tx: 0, ty: 0 };

function clampTransform(t: Transform): Transform {
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, t.scale));
  const minTx = VB_W * (1 - scale);
  const minTy = VB_H * (1 - scale);
  return {
    scale,
    tx: Math.max(minTx, Math.min(0, t.tx)),
    ty: Math.max(minTy, Math.min(0, t.ty)),
  };
}

interface Gesture {
  mode: "none" | "pinch" | "tap" | "pan";
  startTouch?: { x: number; y: number };
  startTransform?: Transform;
  startDist?: number;
  startCenterWorld?: { x: number; y: number };
  totalMove: number;
}

/* ─── Zone summary grid ─── */
function ZoneSummary({ shots }: { shots: Shot[] }) {
  const zones: Record<string, { shots: number; goals: number }> = {};
  for (const s of shots) {
    const z = classifyZone(s.x, s.y);
    if (!zones[z]) zones[z] = { shots: 0, goals: 0 };
    zones[z].shots++;
    if (s.result === "Goal" && !isOwnGoal(s)) zones[z].goals++;
  }

  const entries = Object.entries(zones)
    .filter(([, v]) => v.shots > 0)
    .sort((a, b) => b[1].shots - a[1].shots);

  if (entries.length === 0) return null;

  return (
    <div className="mt-3">
      <p className="text-white/20 text-[9px] uppercase tracking-wider mb-1.5 px-1">
        Shot Zones
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {entries.map(([zone, data]) => (
          <div
            key={zone}
            className="bg-white/[0.03] rounded-[var(--radius-badge)] px-2.5 py-1.5 flex items-center justify-between"
          >
            <span className="text-white/40 text-[10px]">{zone}</span>
            <span className="text-white/70 text-[10px] font-medium tabular-nums">
              {data.goals > 0 && (
                <>
                  <span style={{ color: COL.Goal }}>{data.goals}G</span>
                  <span className="text-white/20"> / </span>
                </>
              )}
              {data.shots}S
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */
interface ShotMapProps {
  shots: Shot[];
  playerName: string;
  teamColour: string | null;
  teamName: string | null;
  teams?: TeamBadge[];
  /** No-match-selected subtitle (default EPL). WC passes "World Cup 2026". */
  competitionLabel?: string;
  /** Hide the (H)/(A) venue tag — WC fixtures are neutral single-legs. */
  neutralVenue?: boolean;
}

export function ShotMapFull({ shots, playerName, teamColour, teamName, teams = [], competitionLabel = "2025/26 · Premier League", neutralVenue = false }: ShotMapProps) {
  const uid = useId();
  const [selectedShot, setSelectedShot] = useState<Shot | null>(null);
  const [activeFilter, setActiveFilter] = useState<ShotFilter>("all");
  const [matchSelection, setMatchSelection] = useState<MatchSelection>("all");
  const [transform, setTransform] = useState<Transform>(IDENTITY);
  const transformRef = useRef<Transform>(IDENTITY);
  const svgRef = useRef<SVGSVGElement>(null);
  const gestureRef = useRef<Gesture>({ mode: "none", totalMove: 0 });
  const lastTouchRef = useRef(0);
  const mouseDragRef = useRef<{
    startX: number;
    startY: number;
    startT: Transform;
    moving: boolean;
  } | null>(null);

  const colour = teamColour || "#ffffff";

  /* ─── Match filter options ─── */
  const matchOptions = useMemo(() => extractMatches(shots, teamName, teams), [shots, teamName, teams]);

  if (shots.length === 0) return null;

  /* ─── Apply match filter first ─── */
  const matchFiltered = filterByMatch(shots, matchSelection);

  /* ─── Stats (reflect match filter; own goals are NOT the player's goals) ─── */
  const goals = matchFiltered.filter((s) => s.result === "Goal" && !isOwnGoal(s)).length;
  const onTarget = matchFiltered.filter(
    (s) => (s.result === "Goal" || s.result === "SavedShot") && !isOwnGoal(s),
  ).length;
  const totalXg = matchFiltered.reduce((sum, s) => sum + Number(s.xg), 0);
  const conversion =
    matchFiltered.length > 0 ? ((goals / matchFiltered.length) * 100).toFixed(0) : "0";

  /* ─── Filter shots by type (own goals only surface under "All shots") ─── */
  const filtered = matchFiltered.filter((s) => {
    if (activeFilter === "goals") return s.result === "Goal" && !isOwnGoal(s);
    if (activeFilter === "on_target") return (s.result === "Goal" || s.result === "SavedShot") && !isOwnGoal(s);
    return true;
  });

  const layers = splitLayers(filtered);
  const { missedBlocked, saved, posts } = layers;
  // Split goals into the player's real goals (gold) and own goals (red marker).
  const ownGoalShots = layers.goalShots.filter(isOwnGoal);
  const goalShots = layers.goalShots.filter((shot) => !isOwnGoal(shot));

  /* ─── Subtitle for selected match ─── */
  const selectedMatch = matchSelection !== "all" ? matchOptions.find((m) => m.key === matchSelection) : null;
  const subtitle = selectedMatch
    ? `vs ${selectedMatch.opponent}${neutralVenue ? "" : ` (${selectedMatch.venue})`} · ${selectedMatch.dateLabel}`
    : competitionLabel;

  /* ─── Legend ─── */
  const legend = [
    { key: "Goal", label: "Goal", count: goalShots.length, colour: colour, filled: true },
    { key: "OwnGoal", label: "Own goal", count: ownGoalShots.length, colour: OWN_GOAL_COL, filled: true },
    { key: "Save", label: "Saved", count: saved.length, colour: COL.SavedShot, filled: false },
    { key: "Post", label: "Post", count: posts.length, colour: COL.ShotOnPost, filled: false },
    { key: "Miss", label: "Missed", count: missedBlocked.length, colour: "rgba(150,150,160,0.5)", filled: true },
  ].filter((l) => l.count > 0);

  /* ─── Penalty area geometry ─── */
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

  const s = transform.scale; // shorthand for stroke/radius scaling
  const isZoomed = s > 1.001;
  const clipId = `player-shot-clip-${uid}`;
  const glowId = `goalGlow-${uid}`;
  const tintId = `shotGlassTint-${uid}`;

  return (
    <div>
      <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
        Shot Map
      </h2>
      <div
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4"
        style={{ background: "#0a0a0a" }}
      >
        {/* ── Header ── */}
        <div className="flex justify-between items-start mb-3">
          <div>
            <p className="text-[#e8e8e8] text-[15px] font-medium">
              {playerName}
            </p>
            <p className="text-white/20 text-xs mt-0.5">
              {subtitle}
            </p>
          </div>
          <div className="flex gap-4">
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">{matchFiltered.length}</p>
              <p className="text-white/25 text-[12px]">shots</p>
            </div>
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">{onTarget}</p>
              <p className="text-white/25 text-[12px]">on target</p>
            </div>
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">{totalXg.toFixed(1)}</p>
              <p className="text-white/25 text-[12px]">xG</p>
            </div>
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">{conversion}%</p>
              <p className="text-white/25 text-[12px]">conv.</p>
            </div>
          </div>
        </div>

        {/* ── Zoom indicator ── */}
        <div className="flex items-center justify-end mb-2">
          {isZoomed ? (
            <ResetButton transform={transform} onReset={() => {
              const next = IDENTITY;
              transformRef.current = next;
              setTransform(next);
              setSelectedShot(null);
            }} />
          ) : (
            <span className="font-mono text-[9px] font-medium text-white/25 tracking-wide">
              Pinch or Ctrl + scroll to zoom
            </span>
          )}
        </div>

        {/* ── Pitch container ── */}
        <div className="relative">
        <div
          className="relative w-full overflow-hidden rounded-lg"
          style={{
            aspectRatio: `${VB_W} / ${VB_H}`,
            background: "rgba(255,255,255,0.018)",
            border: "1px solid rgba(255,255,255,0.045)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.03), 0 0 30px rgba(0,0,0,0.3)",
          }}
        >
          <div
            className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
            style={{
              background: "linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)",
              borderRadius: "8px 0 0 0",
            }}
          />

          <ShotMapSvg
            svgRef={svgRef}
            transform={transform}
            transformRef={transformRef}
            setTransform={setTransform}
            gestureRef={gestureRef}
            lastTouchRef={lastTouchRef}
            mouseDragRef={mouseDragRef}
            isZoomed={isZoomed}
            s={s}
            colour={colour}
            clipId={clipId}
            glowId={glowId}
            tintId={tintId}
            missedBlocked={missedBlocked}
            saved={saved}
            posts={posts}
            goalShots={goalShots}
            ownGoalShots={ownGoalShots}
            filtered={filtered}
            selectedShot={selectedShot}
            setSelectedShot={setSelectedShot}
            goalLineX={goalLineX}
            paX={paX}
            paTop={paTop}
            paW={paW}
            paH={paH}
            syX={syX}
            syTop={syTop}
            syW={syW}
            syH={syH}
            penSpotX={penSpotX}
            penSpotY={penSpotY}
            arcR={arcR}
            goalPostTop={goalPostTop}
            goalPostBot={goalPostBot}
            goalNetRight={goalNetRight}
          />
        </div>

        {/* ── Click tooltip (positioned over the shot) ── */}
        {selectedShot && (() => {
          const sx = toSvgX(selectedShot.x);
          const sy = toSvgY(selectedShot.y);
          const screenX = transform.tx + transform.scale * sx;
          const screenY = transform.ty + transform.scale * sy;
          const pctX = (screenX / VB_W) * 100;
          const pctY = (screenY / VB_H) * 100;
          const showBelow = pctY < 35;
          const translateX = pctX > 75 ? '-90%' : pctX < 25 ? '-10%' : '-50%';
          const matchKey = `${selectedShot.home_team}|${selectedShot.away_team}|${selectedShot.match_date}`;
          const shotMatch = matchOptions.find((m) => m.key === matchKey);
          return (
            <div
              className="absolute pointer-events-none z-20"
              style={{
                left: `${pctX}%`,
                top: `${pctY}%`,
                transform: `translateX(${translateX}) ${showBelow ? 'translateY(14px)' : 'translateY(calc(-100% - 12px))'}`,
              }}
            >
              <div className="bg-[#141414]/95 backdrop-blur-sm border border-white/[0.08] rounded-lg px-3.5 py-2.5 w-[260px] shadow-xl">
                <p className="text-white/80 text-[12px] font-medium mb-1">
                  {isOwnGoal(selectedShot) ? "Own goal" : resultLabel(selectedShot.result)} · {selectedShot.minute}&apos;
                </p>
                <div className="flex items-center gap-1.5 mb-2">
                  {shotMatch?.badgeUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={shotMatch.badgeUrl} alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
                  )}
                  <span className="text-white/30 text-[10px]">
                    vs {shotMatch?.opponent ?? formatMatchLabel(selectedShot.home_team, selectedShot.away_team, selectedShot.match_date, teamName)}
                    {shotMatch && ` · ${shotMatch.dateLabel}`}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  <div className="flex justify-between">
                    <span className="text-white/25 text-[10px]">xG</span>
                    <span className="text-white/60 text-[10px] font-medium tabular-nums">{Number(selectedShot.xg).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/25 text-[10px]">Zone</span>
                    <span className="text-white/60 text-[10px] font-medium">{classifyZone(selectedShot.x, selectedShot.y)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/25 text-[10px]">Situation</span>
                    <span className="text-white/60 text-[10px] font-medium">{SITUATION_LABELS[selectedShot.situation] ?? selectedShot.situation}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/25 text-[10px]">Body part</span>
                    <span className="text-white/60 text-[10px] font-medium">{BODY_LABELS[selectedShot.shot_type] ?? selectedShot.shot_type}</span>
                  </div>
                  {selectedShot.last_action && (
                    <div className="flex justify-between col-span-2">
                      <span className="text-white/25 text-[10px]">Assist type</span>
                      <span className="text-white/60 text-[10px] font-medium">{selectedShot.last_action}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
        </div>

        {/* ── Legend ── */}
        <div className="flex items-center gap-3 mt-3 px-1 flex-wrap">
          {legend.map((l) => (
            <div key={l.key} className="flex items-center gap-1.5">
              <svg width="12" height="12" viewBox="0 0 12 12" className="shrink-0">
                {l.key === "Goal" ? (
                  <>
                    <circle cx="6" cy="6" r="5.5" fill={l.colour} opacity="0.12" />
                    <circle cx="6" cy="6" r="4" fill={l.colour} opacity="0.9" />
                  </>
                ) : l.key === "OwnGoal" ? (
                  <>
                    <circle cx="6" cy="6" r="5.5" fill={l.colour} opacity="0.14" />
                    <circle cx="6" cy="6" r="4" fill={l.colour} opacity="0.9" />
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
                {l.label}{" "}
                <span className="text-white/50 font-medium">{l.count}</span>
              </span>
            </div>
          ))}
        </div>

        {/* ── Filter pills ── */}
        <div className="flex gap-1.5 mt-3 overflow-x-auto hide-scrollbar pb-0.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => {
                setActiveFilter(f.key);
                setSelectedShot(null);
              }}
              className={`shrink-0 px-3 py-1 rounded-full text-[12px] border transition-all ${
                activeFilter === f.key
                  ? "bg-white/[0.07] border-white/20 text-white/70"
                  : "bg-transparent border-white/[0.08] text-white/25"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* ── Info bar (on tap) — commented out in favour of hover tooltip
        {selectedShot && (
          <div className="mt-3 bg-white/[0.03] border border-white/[0.06] rounded-[10px] px-3.5 py-2.5">
            <p className="text-white/80 text-[13px] font-medium mb-1.5">
              {isOwnGoal(selectedShot) ? "Own goal" : resultLabel(selectedShot.result)} · {selectedShot.minute}&apos;
              <span className="text-white/35 font-normal ml-1.5">
                {formatMatchLabel(selectedShot.home_team, selectedShot.away_team, selectedShot.match_date, teamName)}
              </span>
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">xG</span>
                <span className="text-white/60 text-xs font-medium tabular-nums">{Number(selectedShot.xg).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Zone</span>
                <span className="text-white/60 text-xs font-medium">{classifyZone(selectedShot.x, selectedShot.y)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Situation</span>
                <span className="text-white/60 text-xs font-medium">{SITUATION_LABELS[selectedShot.situation] ?? selectedShot.situation}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Body part</span>
                <span className="text-white/60 text-xs font-medium">{BODY_LABELS[selectedShot.shot_type] ?? selectedShot.shot_type}</span>
              </div>
              {selectedShot.last_action && (
                <div className="flex justify-between col-span-2">
                  <span className="text-white/25 text-xs">Assist type</span>
                  <span className="text-white/60 text-xs font-medium">{selectedShot.last_action}</span>
                </div>
              )}
            </div>
          </div>
        )}
        */}

        {/* ── Match filter ── */}
        <MatchFilterStrip
          matches={matchOptions}
          selected={matchSelection}
          neutralVenue={neutralVenue}
          onChange={(next) => { setMatchSelection(next); setSelectedShot(null); }}
        />

        {/* ── Zone summary ── */}
        <ZoneSummary shots={matchFiltered} />

        {/* ── Direction indicator ──
            mt-8 (32px) pushes the zones grid above up so its last row
            doesn't overlap the Shareable share button's vertical span
            (button is 32px tall at bottom-3, reaches 44px up from the
            card bottom). pr-14 reserves right edge space for the button
            on the same horizontal row as the indicator. */}
        <div className="flex items-center justify-end mt-8 gap-1.5 text-white/15 text-[12px] pr-14">
          <span>Attack</span>
          <div className="flex items-center gap-0.5">
            <div className="w-8 h-[1.5px] bg-white/15" />
            <div
              className="w-0 h-0"
              style={{
                borderTop: "4px solid transparent",
                borderBottom: "4px solid transparent",
                borderLeft: "6px solid rgba(255,255,255,0.15)",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Reset button (extracted so hooks aren't conditional) ─── */
function ResetButton({ transform, onReset }: { transform: Transform; onReset: () => void }) {
  return (
    <button
      onClick={onReset}
      className="font-mono text-[9px] font-bold uppercase tracking-wider text-white/55 hover:text-white/85 px-2 py-0.5 rounded border border-white/10 hover:border-white/25 transition-colors"
    >
      Reset · {transform.scale.toFixed(1)}×
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════
   SVG with pinch-to-zoom, pan, and wheel zoom
   ═══════════════════════════════════════════════════════════ */
interface ShotMapSvgProps {
  svgRef: React.RefObject<SVGSVGElement | null>;
  transform: Transform;
  transformRef: React.RefObject<Transform>;
  setTransform: React.Dispatch<React.SetStateAction<Transform>>;
  gestureRef: React.RefObject<Gesture>;
  lastTouchRef: React.RefObject<number>;
  mouseDragRef: React.RefObject<{
    startX: number;
    startY: number;
    startT: Transform;
    moving: boolean;
  } | null>;
  isZoomed: boolean;
  s: number;
  colour: string;
  clipId: string;
  glowId: string;
  tintId: string;
  missedBlocked: Shot[];
  saved: Shot[];
  posts: Shot[];
  goalShots: Shot[];
  ownGoalShots: Shot[];
  filtered: Shot[];
  selectedShot: Shot | null;
  setSelectedShot: (s: Shot | null) => void;
  goalLineX: number;
  paX: number;
  paTop: number;
  paW: number;
  paH: number;
  syX: number;
  syTop: number;
  syW: number;
  syH: number;
  penSpotX: number;
  penSpotY: number;
  arcR: number;
  goalPostTop: number;
  goalPostBot: number;
  goalNetRight: number;
}

function ShotMapSvg({
  svgRef,
  transform,
  transformRef,
  setTransform,
  gestureRef,
  lastTouchRef,
  mouseDragRef,
  isZoomed,
  s,
  colour,
  clipId,
  glowId,
  tintId,
  missedBlocked,
  saved,
  posts,
  goalShots,
  ownGoalShots,
  filtered,
  selectedShot,
  setSelectedShot,
  goalLineX,
  paX,
  paTop,
  paW,
  paH,
  syX,
  syTop,
  syW,
  syH,
  penSpotX,
  penSpotY,
  arcR,
  goalPostTop,
  goalPostBot,
  goalNetRight,
}: ShotMapSvgProps) {
  const setT = useCallback(
    (next: Transform) => {
      const c = clampTransform(next);
      (transformRef as React.MutableRefObject<Transform>).current = c;
      setTransform(c);
    },
    [setTransform, transformRef],
  );

  /** Convert client coords → SVG viewBox coords */
  const clientToViewBox = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * VB_W,
        y: ((clientY - rect.top) / rect.height) * VB_H,
      };
    },
    [svgRef],
  );

  /** Find nearest shot to a tap point (accounting for transform) */
  const findNearestShot = useCallback(
    (vx: number, vy: number): Shot | null => {
      const t = transformRef.current;
      let best: Shot | null = null;
      let bestDist = TAP_HIT_RADIUS;
      for (const shot of filtered) {
        const sx = toSvgX(shot.x);
        const sy = toSvgY(shot.y);
        const screenX = t.tx + t.scale * sx;
        const screenY = t.ty + t.scale * sy;
        const d = Math.hypot(screenX - vx, screenY - vy);
        if (d < bestDist) {
          bestDist = d;
          best = shot;
        }
      }
      return best;
    },
    [filtered, transformRef],
  );

  /* ── Native touch + wheel listeners ── */
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const a = clientToViewBox(e.touches[0].clientX, e.touches[0].clientY);
        const b = clientToViewBox(e.touches[1].clientX, e.touches[1].clientY);
        const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        const cur = transformRef.current;
        (gestureRef as React.MutableRefObject<Gesture>).current = {
          mode: "pinch",
          startDist: dist,
          startTransform: cur,
          startCenterWorld: {
            x: (cx - cur.tx) / cur.scale,
            y: (cy - cur.ty) / cur.scale,
          },
          totalMove: 0,
        };
      } else if (e.touches.length === 1) {
        const t = clientToViewBox(e.touches[0].clientX, e.touches[0].clientY);
        (gestureRef as React.MutableRefObject<Gesture>).current = {
          mode: "tap",
          startTouch: t,
          startTransform: transformRef.current,
          totalMove: 0,
        };
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (g.mode === "none") return;

      if (
        g.mode === "pinch" &&
        e.touches.length === 2 &&
        g.startTransform &&
        g.startDist &&
        g.startCenterWorld
      ) {
        // Two fingers → zoom/pan the map; suppress the browser default.
        e.preventDefault();
        const a = clientToViewBox(e.touches[0].clientX, e.touches[0].clientY);
        const b = clientToViewBox(e.touches[1].clientX, e.touches[1].clientY);
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        const newScale = g.startTransform.scale * (dist / g.startDist);
        const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, newScale));
        setT({
          scale: clamped,
          tx: cx - g.startCenterWorld.x * clamped,
          ty: cy - g.startCenterWorld.y * clamped,
        });
      } else if (g.mode === "tap" && e.touches.length === 1 && g.startTouch) {
        // Single finger → let the browser scroll the page (touch-action: pan-y).
        // Track movement so a scroll isn't mistaken for a tap-to-select.
        const t = clientToViewBox(e.touches[0].clientX, e.touches[0].clientY);
        const moved = Math.hypot(t.x - g.startTouch.x, t.y - g.startTouch.y);
        if (moved > g.totalMove) g.totalMove = moved;
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (
        g.mode === "tap" &&
        g.totalMove < TAP_MOVE_THRESHOLD &&
        g.startTouch &&
        e.touches.length === 0
      ) {
        const shot = findNearestShot(g.startTouch.x, g.startTouch.y);
        setSelectedShot(shot);
        (lastTouchRef as React.MutableRefObject<number>).current = Date.now();
      }
      if (e.touches.length === 0) {
        (gestureRef as React.MutableRefObject<Gesture>).current = { mode: "none", totalMove: 0 };
      }
    };

    const handleWheel = (e: WheelEvent) => {
      // Plain scroll (mouse wheel / two-finger trackpad) passes through so the
      // page scrolls. Zoom only on the pinch signal: a trackpad pinch fires a
      // wheel event with ctrlKey=true; on a mouse, hold Ctrl/Cmd to zoom.
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const v = clientToViewBox(e.clientX, e.clientY);
      const cur = transformRef.current;
      const worldX = (v.x - cur.tx) / cur.scale;
      const worldY = (v.y - cur.ty) / cur.scale;
      const newScale = cur.scale * (1 - e.deltaY * 0.0025);
      const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, newScale));
      setT({
        scale: clamped,
        tx: v.x - worldX * clamped,
        ty: v.y - worldY * clamped,
      });
    };

    svg.addEventListener("touchstart", handleTouchStart, { passive: false });
    svg.addEventListener("touchmove", handleTouchMove, { passive: false });
    svg.addEventListener("touchend", handleTouchEnd);
    svg.addEventListener("touchcancel", handleTouchEnd);
    svg.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      svg.removeEventListener("touchstart", handleTouchStart);
      svg.removeEventListener("touchmove", handleTouchMove);
      svg.removeEventListener("touchend", handleTouchEnd);
      svg.removeEventListener("touchcancel", handleTouchEnd);
      svg.removeEventListener("wheel", handleWheel);
    };
  }, [clientToViewBox, findNearestShot, setT, svgRef, gestureRef, transformRef, lastTouchRef, setSelectedShot]);

  /* ── Desktop mouse-drag pan ── */
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (transformRef.current.scale <= 1) return;
      const v = clientToViewBox(e.clientX, e.clientY);
      (mouseDragRef as React.MutableRefObject<typeof mouseDragRef.current>).current = {
        startX: v.x,
        startY: v.y,
        startT: transformRef.current,
        moving: false,
      };
    },
    [clientToViewBox, transformRef, mouseDragRef],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const drag = mouseDragRef.current;
      if (!drag) return;
      const v = clientToViewBox(e.clientX, e.clientY);
      const dx = v.x - drag.startX;
      const dy = v.y - drag.startY;
      if (Math.hypot(dx, dy) > 3) drag.moving = true;
      if (drag.moving) {
        setT({
          scale: drag.startT.scale,
          tx: drag.startT.tx + dx,
          ty: drag.startT.ty + dy,
        });
      }
    },
    [clientToViewBox, setT, mouseDragRef],
  );

  const handleMouseUp = useCallback(() => {
    (mouseDragRef as React.MutableRefObject<typeof mouseDragRef.current>).current = null;
  }, [mouseDragRef]);

  const handleBackgroundClick = useCallback((e: React.MouseEvent) => {
    if (Date.now() - lastTouchRef.current < 400) return;
    if (mouseDragRef.current?.moving) return;
    // Try to find a shot near the click point
    const svg = svgRef.current;
    if (svg) {
      const rect = svg.getBoundingClientRect();
      const vx = ((e.clientX - rect.left) / rect.width) * VB_W;
      const vy = ((e.clientY - rect.top) / rect.height) * VB_H;
      const shot = findNearestShot(vx, vy);
      setSelectedShot(shot); // null if no shot nearby → clears selection
    } else {
      setSelectedShot(null);
    }
  }, [setSelectedShot, mouseDragRef, lastTouchRef, svgRef, findNearestShot]);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full"
      style={{
        touchAction: "pan-y",
        cursor: isZoomed ? (mouseDragRef.current?.moving ? "grabbing" : "grab") : "default",
      }}
      onClick={handleBackgroundClick}
      onMouseLeave={() => {
        if (Date.now() - lastTouchRef.current < 400) return;
        // Intentionally does NOT clear selectedShot — the shareable button
        // sits outside the SVG, so clearing on mouse-leave would dismiss
        // the tooltip before the screenshot capture runs. Selection now
        // persists until the user clicks a different shot, clicks empty
        // space, or changes the filter/match, matching touch behaviour.
        (mouseDragRef as React.MutableRefObject<typeof mouseDragRef.current>).current = null;
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={0} y={0} width={VB_W} height={VB_H} />
        </clipPath>
        <linearGradient id={tintId} x1="0.3" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor={colour} stopOpacity="0.04" />
          <stop offset="100%" stopColor={colour} stopOpacity="0.008" />
        </linearGradient>
        <filter id={glowId} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <g transform={`translate(${transform.tx} ${transform.ty}) scale(${transform.scale})`}>
          <rect x="0" y="0" width={VB_W} height={VB_H} fill={`url(#${tintId})`} />

          {/* Pitch markings — strokes scale inversely */}
          <rect x={PAD_X} y={PAD_Y} width={PITCH_W} height={PITCH_H} rx="2" fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth={1.2 / s} />
          <rect x={paX} y={paTop} width={paW} height={paH} fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth={0.8 / s} />
          <rect x={syX} y={syTop} width={syW} height={syH} fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth={0.8 / s} />
          <circle cx={penSpotX} cy={penSpotY} r={2 / s} fill="rgba(255,255,255,0.06)" />
          <path d={`M ${paX} ${paTop + 12} A ${arcR} ${arcR} 0 0 0 ${paX} ${paTop + paH - 12}`} fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth={0.8 / s} />

          {/* Half-way arc */}
          {(() => {
            const hR = PITCH_H * 0.12;
            const cx = PAD_X;
            const cy = PAD_Y + PITCH_H / 2;
            return (
              <path d={`M ${cx} ${cy - hR} A ${hR} ${hR} 0 0 1 ${cx} ${cy + hR}`} fill="none" stroke="rgba(255,255,255,0.025)" strokeWidth={0.8 / s} />
            );
          })()}

          {/* Goal net */}
          <rect x={goalLineX} y={goalPostTop} width={GOAL_NET_W} height={GOAL_H_SVG} rx="1.5" fill="rgba(255,255,255,0.012)" />
          {[1, 2, 3, 4, 5].map((i) => (
            <line key={`nv-${i}`} x1={goalLineX + (i * GOAL_NET_W) / 6} y1={goalPostTop} x2={goalLineX + (i * GOAL_NET_W) / 6} y2={goalPostBot} stroke="rgba(255,255,255,0.035)" strokeWidth={0.25 / s} />
          ))}
          {[1, 2].map((i) => (
            <line key={`nh-${i}`} x1={goalLineX} y1={goalPostTop + (i * GOAL_H_SVG) / 3} x2={goalNetRight} y2={goalPostTop + (i * GOAL_H_SVG) / 3} stroke="rgba(255,255,255,0.025)" strokeWidth={0.25 / s} />
          ))}
          <line x1={goalLineX} y1={goalPostTop} x2={goalLineX + 0.5} y2={goalPostBot} stroke="rgba(255,255,255,0.18)" strokeWidth={1.4 / s} strokeLinecap="round" />
          <line x1={goalLineX} y1={goalPostTop} x2={goalNetRight + 0.3} y2={goalPostTop} stroke="rgba(255,255,255,0.18)" strokeWidth={1.4 / s} strokeLinecap="round" />
          <line x1={goalLineX} y1={goalPostBot} x2={goalNetRight + 0.3} y2={goalPostBot} stroke="rgba(255,255,255,0.18)" strokeWidth={1.4 / s} strokeLinecap="round" />

          {/* Layer 1: Missed + Blocked */}
          <g>
            {missedBlocked.map((shot, i) => (
              <circle key={`m-${i}`} cx={toSvgX(shot.x)} cy={toSvgY(shot.y)} r={3 / s} fill="rgba(150,150,160,0.30)" />
            ))}
          </g>

          {/* Layer 2: Saved */}
          <g>
            {saved.map((shot, i) => {
              const cx = toSvgX(shot.x);
              const cy = toSvgY(shot.y);
              return (
                <g key={`s-${i}`}>
                  <circle cx={cx} cy={cy} r={4.5 / s} fill="none" stroke={COL.SavedShot} strokeWidth={0.7 / s} opacity="0.30" />
                  <circle cx={cx} cy={cy} r={2.5 / s} fill={COL.SavedShot} opacity="0.45" />
                </g>
              );
            })}
          </g>

          {/* Layer 3: Post */}
          <g>
            {posts.map((shot, i) => {
              const cx = toSvgX(shot.x);
              const cy = toSvgY(shot.y);
              return (
                <g key={`p-${i}`}>
                  <circle cx={cx} cy={cy} r={4 / s} fill="none" stroke={COL.ShotOnPost} strokeWidth={0.8 / s} opacity="0.50" />
                  <circle cx={cx} cy={cy} r={2 / s} fill={COL.ShotOnPost} opacity="0.55" />
                </g>
              );
            })}
          </g>

          {/* Layer 4: Goals */}
          <g>
            {goalShots.map((shot, i) => {
              const cx = toSvgX(shot.x);
              const cy = toSvgY(shot.y);
              return (
                <g key={`g-${i}`}>
                  <circle cx={cx} cy={cy} r={8 / s} fill={colour} opacity="0.04" />
                  <circle cx={cx} cy={cy} r={5.5 / s} fill={colour} opacity="0.07" />
                  <circle cx={cx} cy={cy} r={4 / s} fill={colour} opacity="0.88" filter={`url(#${glowId})`} />
                </g>
              );
            })}
          </g>

          {/* Layer 5: Own goals — distinct red + "OG" so they never read as a
              goal the player scored (BSD goal_type='own'). */}
          <g>
            {ownGoalShots.map((shot, i) => {
              const cx = toSvgX(shot.x);
              const cy = toSvgY(shot.y);
              return (
                <g key={`og-${i}`}>
                  <circle cx={cx} cy={cy} r={8 / s} fill={OWN_GOAL_COL} opacity="0.05" />
                  <circle cx={cx} cy={cy} r={5.5 / s} fill={OWN_GOAL_COL} opacity="0.08" />
                  <circle cx={cx} cy={cy} r={4 / s} fill={OWN_GOAL_COL} opacity="0.9" filter={`url(#${glowId})`} />
                  <text
                    x={cx}
                    y={cy + 1.3 / s}
                    textAnchor="middle"
                    fontSize={3.4 / s}
                    fontWeight="700"
                    fill="#fff"
                    style={{ pointerEvents: "none" }}
                  >
                    OG
                  </text>
                </g>
              );
            })}
          </g>

          {/* Selection highlight ring */}
          {selectedShot && (
            <circle
              cx={toSvgX(selectedShot.x)}
              cy={toSvgY(selectedShot.y)}
              r={7 / s}
              fill="none"
              stroke="rgba(255,255,255,0.7)"
              strokeWidth={1.5 / s}
              strokeDasharray={`${3 / s} ${2 / s}`}
            />
          )}
        </g>
      </g>
    </svg>
  );
}
