"use client";

import { useState, useMemo, useCallback, useRef, useEffect, useId } from "react";
import type { PassEvent, PassFilter } from "@/types/player";
import { formatMatchLabel } from "@/lib/utils/match-label";
import { MatchFilterStrip, extractMatches, filterByMatch, type MatchSelection, type TeamBadge } from "./match-filter-strip";

/* ─── Filter config ───
 *
 * "all" / "progressive" / "key" → open-play only (corners excluded)
 * "corner" → corners only (pill only rendered when player has ≥ 5 corners)
 */
const BASE_FILTERS: { key: PassFilter; label: string }[] = [
  { key: "all", label: "All passes" },
  { key: "progressive", label: "Progressive" },
  { key: "key", label: "Key passes" },
];

/* ─── Corner detection — coordinate heuristic ───
 *
 * Corners are kicked from the exact attacking corner flag in WhoScored coords:
 *   x ≈ 100  AND  (y ≈ 0 OR y ≈ 100)
 *
 * Tolerance of 1 unit handles minor jitter. ~99%+ accurate and zero DB changes.
 * (Proper is_corner flag from WhoScored qualifiers is a future backend task.)
 */
function isCorner(p: PassEvent): boolean {
  return p.x >= 99 && (p.y <= 1 || p.y >= 99);
}

/* Visibility threshold — hide corner tab for non-takers (e.g. Haaland) */
const CORNER_TAB_THRESHOLD = 5;

/* ─── SVG coordinate system (horizontal pitch, 680×440 viewBox) ─── */
const VB_W = 680;
const VB_H = 440;
const PAD_X = 20;
const PAD_Y = 15;
const PITCH_W = 640;
const PITCH_H = 410;

/** WhoScored x (0=own goal, 100=opponent goal) → SVG x (left→right) */
function toSvgX(wsX: number) {
  return PAD_X + (wsX / 100) * PITCH_W;
}

/** WhoScored y (0=right side, 100=left side — INVERTED) → SVG y (top→bottom) */
function toSvgY(wsY: number) {
  return PAD_Y + ((100 - wsY) / 100) * PITCH_H;
}

/* ─── Zoom constants ─── */
const MIN_SCALE = 1;
const MAX_SCALE = 4;
const TAP_MOVE_THRESHOLD = 6;
const TAP_HIT_RADIUS_WS = 15; // WhoScored coordinate units

/* ─── Zone labels for info bar ─── */
function classifyZone(x: number, y: number): string {
  const flippedY = 100 - y;
  const isLeft = flippedY < 33;
  const isRight = flippedY > 67;

  if (x >= 83) {
    if (y >= 30 && y <= 70) return "Box";
    return isLeft ? "Left wing" : "Right wing";
  }
  if (x >= 66) {
    if (isLeft) return "Left half-space";
    if (isRight) return "Right half-space";
    return "AMC";
  }
  if (x >= 50) {
    if (isLeft) return "Left midfield";
    if (isRight) return "Right midfield";
    return "Central midfield";
  }
  if (x >= 33) {
    if (isLeft) return "Left deep";
    if (isRight) return "Right deep";
    return "Defensive midfield";
  }
  if (x >= 17) {
    if (isLeft) return "Left CB zone";
    if (isRight) return "Right CB zone";
    return "Centre-back";
  }
  return "Goalkeeper zone";
}

/* ─── Arrow style per pass type and active filter ─── */
function getArrowStyle(
  type: "regular" | "progressive" | "key",
  filter: PassFilter,
) {
  if (filter === "all") {
    switch (type) {
      case "regular":
        // Was 0.1/0.7 — too faint to read on dark pitch, arrows were invisible.
        return { opacity: 0.22, strokeWidth: 0.9, marker: "arrReg" };
      case "progressive":
        return { opacity: 0.45, strokeWidth: 1.1, marker: "arrProg" };
      case "key":
        return { opacity: 0.75, strokeWidth: 1.6, marker: "arrKey" };
    }
  }
  // Isolated filter — show at higher brightness
  switch (type) {
    case "progressive":
      return { opacity: 0.6, strokeWidth: 1.3, marker: "arrProg" };
    case "key":
      return { opacity: 0.82, strokeWidth: 1.8, marker: "arrKey" };
    default:
      return { opacity: 0.5, strokeWidth: 1, marker: "arrReg" };
  }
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

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */
interface PassMapProps {
  passes: PassEvent[];
  playerName: string;
  teamColour: string | null;
  teamName: string | null;
  teams?: TeamBadge[];
  /** No-match-selected subtitle (default EPL). WC passes "World Cup 2026". */
  competitionLabel?: string;
  /** Hide the (H)/(A) venue tag — WC fixtures are neutral single-legs. */
  neutralVenue?: boolean;
}

export function PassMap({ passes, playerName, teamColour, teamName, teams = [], competitionLabel = "2025/26 · Premier League", neutralVenue = false }: PassMapProps) {
  const uid = useId();
  const [activeFilter, setActiveFilter] = useState<PassFilter>("all");
  const [selectedPass, setSelectedPass] = useState<PassEvent | null>(null);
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
  const matchOptions = useMemo(() => extractMatches(passes, teamName, teams), [passes, teamName, teams]);

  /* ─── Apply match filter first ─── */
  const matchFiltered = useMemo(() => filterByMatch(passes, matchSelection), [passes, matchSelection]);

  /* ─── Partition corners from open play (memoised) ─── */
  const { corners, openPlay } = useMemo(() => {
    const c: PassEvent[] = [];
    const op: PassEvent[] = [];
    for (const p of matchFiltered) {
      if (isCorner(p)) c.push(p);
      else op.push(p);
    }
    return { corners: c, openPlay: op };
  }, [matchFiltered]);

  /* ─── Season-wide corner count — drives Corner-tab visibility ───
   * Using `passes` (unfiltered) here means the Corner tab stays visible
   * for season corner-takers even when they filter to a match with few
   * corners. Without this, switching to a match with 0–4 corners hid the
   * tab and stranded users whose activeFilter was "corner".
   */
  const seasonCornerCount = useMemo(
    () => passes.reduce((n, p) => (isCorner(p) ? n + 1 : n), 0),
    [passes],
  );

  /* ─── Corner tab visibility — only for real corner-takers ─── */
  const showCornerTab = seasonCornerCount >= CORNER_TAB_THRESHOLD;
  const FILTERS = showCornerTab
    ? [...BASE_FILTERS, { key: "corner" as PassFilter, label: "Corners" }]
    : BASE_FILTERS;

  /* ─── Guard: if Corner tab ever disappears, snap back to "all" ─── */
  useEffect(() => {
    if (!showCornerTab && activeFilter === "corner") {
      setActiveFilter("all");
    }
  }, [showCornerTab, activeFilter]);

  /* ─── Stats reflect the active view ─── */
  const isCornerView = activeFilter === "corner";
  const statsSource = isCornerView ? corners : openPlay;

  const totalPasses = statsSource.length;
  const successfulPasses = statsSource.filter((p) => p.outcome === "Successful").length;
  const accuracy = totalPasses > 0 ? Math.round((successfulPasses / totalPasses) * 100) : 0;
  const progressiveCount = openPlay.filter((p) => p.is_progressive).length;
  const keyPassCount = matchFiltered.filter((p) => p.is_key_pass).length;

  // Corners-only: "to box" = successful corners landing in the 18-yard box
  const toBoxCount = isCornerView
    ? corners.filter(
        (p) =>
          p.outcome === "Successful" &&
          p.end_x >= 83 &&
          p.end_y >= 30 &&
          p.end_y <= 70,
      ).length
    : 0;

  /* ─── Visible passes per filter ─── */
  const successful = statsSource.filter((p) => p.outcome === "Successful");

  /* ─── Key + progressive passes include UNSUCCESSFUL ones too ───
   * WhoScored flags shot-creating / line-breaking passes as is_key_pass or
   * is_progressive regardless of outcome. A deflected cross that still
   * creates a shot, or an over-hit line-breaker that's intercepted, is
   * still a chance-creating / progressive intent — dropping them on
   * "Unsuccessful" hides real attempts and creates a confusing mismatch
   * with the counts in the stat strip (which don't filter by outcome).
   * Regular passes stay successful-only to avoid visual clutter.
   */
  const allKeyPasses = statsSource.filter((p) => p.is_key_pass);
  const allProgPasses = statsSource.filter(
    (p) => p.is_progressive && !p.is_key_pass,
  );

  let keyPasses: PassEvent[] = [];
  let progressivePasses: PassEvent[] = [];
  let regularPasses: PassEvent[] = [];

  if (activeFilter === "all") {
    keyPasses = allKeyPasses;
    progressivePasses = allProgPasses;
    regularPasses = successful.filter((p) => !p.is_key_pass && !p.is_progressive);
  } else if (activeFilter === "progressive") {
    progressivePasses = statsSource.filter((p) => p.is_progressive);
  } else if (activeFilter === "key") {
    keyPasses = matchFiltered.filter((p) => p.is_key_pass);
  } else {
    // corner view — key corners highlighted on top of regular corners
    keyPasses = allKeyPasses;
    regularPasses = successful.filter((p) => !p.is_key_pass);
  }

  /* ─── All visible passes for hit detection ─── */
  const allVisible = useMemo(
    () => [...regularPasses, ...progressivePasses, ...keyPasses],
    [regularPasses, progressivePasses, keyPasses],
  );

  /* ─── Zoom helpers ─── */
  const setT = useCallback((next: Transform) => {
    const c = clampTransform(next);
    transformRef.current = c;
    setTransform(c);
  }, []);

  const clientToViewBox = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * VB_W,
      y: ((clientY - rect.top) / rect.height) * VB_H,
    };
  }, []);

  /** Squared distance from point (px,py) to line segment (ax,ay)→(bx,by) */
  const distToSegmentSq = useCallback(
    (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) return (px - ax) ** 2 + (py - ay) ** 2; // zero-length segment
      // Clamp projection parameter to [0,1] so we stay on the segment
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
      const projX = ax + t * dx;
      const projY = ay + t * dy;
      return (px - projX) ** 2 + (py - projY) ** 2;
    },
    [],
  );

  /** Find nearest pass LINE to a tap point in viewBox coords (accounting for transform).
   *  Searches regular → progressive → key so key passes win ties (rendered on top). */
  const findNearestPass = useCallback(
    (vx: number, vy: number): PassEvent | null => {
      const t = transformRef.current;
      // Convert viewBox tap → world SVG coords
      const worldX = (vx - t.tx) / t.scale;
      const worldY = (vy - t.ty) / t.scale;
      // Convert world SVG → WhoScored coords
      const wsX = ((worldX - PAD_X) / PITCH_W) * 100;
      const wsY = 100 - ((worldY - PAD_Y) / PITCH_H) * 100;

      let best: PassEvent | null = null;
      let bestDist = TAP_HIT_RADIUS_WS * TAP_HIT_RADIUS_WS;
      // Iterate regular → progressive → key so that key passes (on top visually)
      // win ties via <= (later entries overwrite at equal distance)
      for (const p of allVisible) {
        const d = distToSegmentSq(wsX, wsY, p.x, p.y, p.end_x, p.end_y);
        if (d <= bestDist) {
          bestDist = d;
          best = p;
        }
      }
      return best;
    },
    [allVisible, distToSegmentSq],
  );

  /* ── Native touch + wheel listeners (passive: false to preventDefault) ── */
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
        gestureRef.current = {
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
        gestureRef.current = {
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
        const pass = findNearestPass(g.startTouch.x, g.startTouch.y);
        setSelectedPass(pass);
        lastTouchRef.current = Date.now();
      }
      if (e.touches.length === 0) {
        gestureRef.current = { mode: "none", totalMove: 0 };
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
  }, [clientToViewBox, findNearestPass, setT]);

  /* ── Desktop mouse-drag pan (only when zoomed) ── */
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (transformRef.current.scale <= 1) return;
      const v = clientToViewBox(e.clientX, e.clientY);
      mouseDragRef.current = {
        startX: v.x,
        startY: v.y,
        startT: transformRef.current,
        moving: false,
      };
    },
    [clientToViewBox],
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
    [clientToViewBox, setT],
  );

  const handleMouseUp = useCallback(() => {
    mouseDragRef.current = null;
  }, []);

  /* ── Desktop click-to-select (suppressed after touch) ── */
  const handleSvgClick = useCallback(
    (e: React.MouseEvent) => {
      if (Date.now() - lastTouchRef.current < 400) return;
      if (mouseDragRef.current?.moving) return;
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const vx = ((e.clientX - rect.left) / rect.width) * VB_W;
      const vy = ((e.clientY - rect.top) / rect.height) * VB_H;
      const pass = findNearestPass(vx, vy);
      setSelectedPass(pass);
    },
    [findNearestPass],
  );

  const s = transform.scale;
  const isZoomed = s > 1.001;

  // Unique SVG IDs to avoid collisions
  const clipId = `passmap-clip-${uid}`;
  const tintId = `passGlassTint-${uid}`;
  const glowId = `kpGlow-${uid}`;
  const arrRegId = `arrReg-${uid}`;
  const arrProgId = `arrProg-${uid}`;
  const arrKeyId = `arrKey-${uid}`;

  // Map marker names to unique IDs
  const markerIds: Record<string, string> = {
    arrReg: arrRegId,
    arrProg: arrProgId,
    arrKey: arrKeyId,
  };

  if (passes.length === 0) return null;

  /* ─── Subtitle for selected match ─── */
  const selectedMatch = matchSelection !== "all" ? matchOptions.find((m) => m.key === matchSelection) : null;
  const subtitleText = selectedMatch
    ? `vs ${selectedMatch.opponent}${neutralVenue ? "" : ` (${selectedMatch.venue})`} · ${selectedMatch.dateLabel}`
    : competitionLabel;

  return (
    <div>
      <h2 className="text-text-muted text-[12px] uppercase tracking-widest font-semibold mb-3">
        Pass Map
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
              {subtitleText}
              {/* {!isCornerView && activeFilter !== "key" && showCornerTab && (
                <span className="text-white/15"> · excl. corners</span>
              )} */}
            </p>
          </div>
          <div className="flex gap-4">
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                {totalPasses}
              </p>
              <p className="text-white/25 text-[12px]">
                {isCornerView ? "corners" : "passes"}
              </p>
            </div>
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                {accuracy}%
              </p>
              <p className="text-white/25 text-[12px]">accuracy</p>
            </div>
            {isCornerView ? (
              <div className="text-center">
                <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                  {toBoxCount}
                </p>
                <p className="text-white/25 text-[12px]">to box</p>
              </div>
            ) : (
              <div className="text-center">
                <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                  {progressiveCount}
                </p>
                <p className="text-white/25 text-[12px]">prog.</p>
              </div>
            )}
            <div className="text-center">
              <p className="text-[#e8e8e8] text-lg font-medium tabular-nums">
                {keyPassCount}
              </p>
              <p className="text-white/25 text-[12px]">key</p>
            </div>
          </div>
        </div>

        {/* ── Zoom indicator ── */}
        <div className="flex items-center justify-end mb-2">
          {isZoomed ? (
            <button
              onClick={() => {
                setT(IDENTITY);
                setSelectedPass(null);
              }}
              className="font-mono text-[9px] font-bold uppercase tracking-wider text-white/55 hover:text-white/85 px-2 py-0.5 rounded border border-white/10 hover:border-white/25 transition-colors"
            >
              Reset · {transform.scale.toFixed(1)}×
            </button>
          ) : (
            <span className="font-mono text-[9px] font-medium text-white/25 tracking-wide">
              Pinch or Ctrl + scroll to zoom
            </span>
          )}
        </div>

        {/* ── Pitch container — glassmorphism ── */}
        <div
          className="relative w-full overflow-hidden rounded-lg"
          style={{
            aspectRatio: "105 / 68",
            background: "rgba(255,255,255,0.018)",
            border: "1px solid rgba(255,255,255,0.045)",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,0.03), 0 0 30px rgba(0,0,0,0.3)",
          }}
        >
          {/* Glass sheen — top-left highlight */}
          <div
            className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
            style={{
              background:
                "linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)",
              borderRadius: "8px 0 0 0",
            }}
          />

          {/* SVG — pitch lines + pass arrows */}
          <svg
            ref={svgRef}
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
            style={{
              touchAction: "pan-y",
              cursor: isZoomed ? (mouseDragRef.current?.moving ? "grabbing" : "grab") : "default",
            }}
            onClick={handleSvgClick}
            onMouseLeave={() => {
              if (Date.now() - lastTouchRef.current < 400) return;
              // No longer clears selectedPass on mouse-leave — if we
              // cleared here, moving the cursor toward the Shareable
              // share button (outside the SVG) would dismiss the info
              // box before the capture runs, so it could never appear
              // in the shared image. Selection now persists until the
              // user clicks a different pass, clicks empty space, or
              // changes the filter/match.
              mouseDragRef.current = null;
            }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={0} y={0} width={VB_W} height={VB_H} />
              </clipPath>

              {/* Team-colour glass tint */}
              <linearGradient id={tintId} x1="0.6" y1="0" x2="0.2" y2="1">
                <stop offset="0%" stopColor={colour} stopOpacity="0.035" />
                <stop offset="100%" stopColor={colour} stopOpacity="0.008" />
              </linearGradient>

              {/* Arrow markers — scaled inversely so arrowheads stay consistent */}
              <marker
                id={arrRegId}
                viewBox="0 0 8 6"
                refX="7"
                refY="3"
                markerWidth={3.5 / s}
                markerHeight={2.5 / s}
                orient="auto"
              >
                <path d="M0,0.5 L7,3 L0,5.5Z" fill={colour} opacity="0.3" />
              </marker>
              <marker
                id={arrProgId}
                viewBox="0 0 8 6"
                refX="7"
                refY="3"
                markerWidth={4 / s}
                markerHeight={3 / s}
                orient="auto"
              >
                <path d="M0,0.5 L7,3 L0,5.5Z" fill={colour} opacity="0.5" />
              </marker>
              <marker
                id={arrKeyId}
                viewBox="0 0 8 6"
                refX="7"
                refY="3"
                markerWidth={5.5 / s}
                markerHeight={4 / s}
                orient="auto"
              >
                <path
                  d="M0,0.3 L7.5,3 L0,5.7Z"
                  fill={colour}
                  opacity="0.85"
                />
              </marker>

              {/* Glow filter for key passes */}
              <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation={2.5 / s} result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <g clipPath={`url(#${clipId})`}>
              <g transform={`translate(${transform.tx} ${transform.ty}) scale(${transform.scale})`}>
                {/* Glass tint overlay */}
                <rect x="0" y="0" width={VB_W} height={VB_H} fill={`url(#${tintId})`} />

                {/* ═══ PITCH MARKINGS — strokes scale inversely ═══ */}
                {/* Outline */}
                <rect
                  x={PAD_X} y={PAD_Y} width={PITCH_W} height={PITCH_H}
                  rx="2" fill="none"
                  stroke="rgba(255,255,255,0.045)" strokeWidth={1.2 / s}
                />
                {/* Centre line */}
                <line
                  x1="340" y1="15" x2="340" y2="425"
                  stroke="rgba(255,255,255,0.035)" strokeWidth={1 / s}
                />
                {/* Centre circle */}
                <circle
                  cx="340" cy="220" r="56"
                  fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth={0.8 / s}
                />
                <circle cx="340" cy="220" r={2 / s} fill="rgba(255,255,255,0.05)" />

                {/* Left penalty area (defending) */}
                <rect
                  x="20" y="130" width="88" height="180"
                  fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth={0.8 / s}
                />
                {/* Left six-yard box */}
                <rect
                  x="20" y="173" width="40" height="94"
                  fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth={0.8 / s}
                />
                {/* Left penalty spot + arc */}
                <circle cx="108" cy="220" r={2 / s} fill="rgba(255,255,255,0.04)" />
                <path
                  d="M108 173 Q158 220 108 267"
                  fill="none" stroke="rgba(255,255,255,0.025)" strokeWidth={0.8 / s}
                />
                {/* Left goal */}
                <rect
                  x="4" y="193" width="16" height="54" rx="1"
                  fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={1.4 / s}
                />
                <line
                  x1="4" y1="193" x2="4" y2="247"
                  stroke="rgba(255,255,255,0.12)" strokeWidth={1.5 / s} strokeLinecap="round"
                />
                <line
                  x1="20" y1="193" x2="20" y2="247"
                  stroke="rgba(255,255,255,0.12)" strokeWidth={1.5 / s} strokeLinecap="round"
                />

                {/* Right penalty area (attacking) */}
                <rect
                  x="572" y="130" width="88" height="180"
                  fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth={0.8 / s}
                />
                {/* Right six-yard box */}
                <rect
                  x="620" y="173" width="40" height="94"
                  fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth={0.8 / s}
                />
                {/* Right penalty spot + arc */}
                <circle cx="572" cy="220" r={2 / s} fill="rgba(255,255,255,0.04)" />
                <path
                  d="M572 173 Q522 220 572 267"
                  fill="none" stroke="rgba(255,255,255,0.025)" strokeWidth={0.8 / s}
                />
                {/* Right goal */}
                <rect
                  x="660" y="193" width="16" height="54" rx="1"
                  fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={1.4 / s}
                />
                <line
                  x1="660" y1="193" x2="660" y2="247"
                  stroke="rgba(255,255,255,0.12)" strokeWidth={1.5 / s} strokeLinecap="round"
                />
                <line
                  x1="676" y1="193" x2="676" y2="247"
                  stroke="rgba(255,255,255,0.12)" strokeWidth={1.5 / s} strokeLinecap="round"
                />

                {/* ═══ PASS ARROWS — layered bottom-to-top, strokes scaled ═══ */}

                {/* Layer 1: Regular passes (faintest) */}
                <g>
                  {regularPasses.map((p, i) => {
                    const st = getArrowStyle("regular", activeFilter);
                    return (
                      <line
                        key={`r-${i}`}
                        x1={toSvgX(p.x)} y1={toSvgY(p.y)}
                        x2={toSvgX(p.end_x)} y2={toSvgY(p.end_y)}
                        stroke={colour}
                        strokeWidth={st.strokeWidth / s}
                        opacity={st.opacity}
                        markerEnd={`url(#${markerIds[st.marker]})`}
                      />
                    );
                  })}
                </g>

                {/* Layer 2: Progressive passes (medium) */}
                <g>
                  {progressivePasses.map((p, i) => {
                    const st = getArrowStyle("progressive", activeFilter);
                    return (
                      <line
                        key={`p-${i}`}
                        x1={toSvgX(p.x)} y1={toSvgY(p.y)}
                        x2={toSvgX(p.end_x)} y2={toSvgY(p.end_y)}
                        stroke={colour}
                        strokeWidth={st.strokeWidth / s}
                        opacity={st.opacity}
                        markerEnd={`url(#${markerIds[st.marker]})`}
                      />
                    );
                  })}
                </g>

                {/* Layer 3: Key passes (brightest + glow) */}
                <g filter={`url(#${glowId})`}>
                  {keyPasses.map((p, i) => {
                    const st = getArrowStyle("key", activeFilter);
                    return (
                      <line
                        key={`k-${i}`}
                        x1={toSvgX(p.x)} y1={toSvgY(p.y)}
                        x2={toSvgX(p.end_x)} y2={toSvgY(p.end_y)}
                        stroke={colour}
                        strokeWidth={st.strokeWidth / s}
                        opacity={st.opacity}
                        markerEnd={`url(#${markerIds[st.marker]})`}
                      />
                    );
                  })}
                </g>

                {/* Origin dots — only for progressive + key passes (not regular, too many) */}
                <g>
                  {[...progressivePasses, ...keyPasses].map((p, i) => (
                    <circle
                      key={`d-${i}`}
                      cx={toSvgX(p.x)}
                      cy={toSvgY(p.y)}
                      r={(p.is_key_pass ? 2.5 : 2) / s}
                      fill={colour}
                      opacity="0.35"
                    />
                  ))}
                </g>

                {/* Selection highlight — ring around selected pass origin */}
                {selectedPass && (
                  <circle
                    cx={toSvgX(selectedPass.x)}
                    cy={toSvgY(selectedPass.y)}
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
        </div>

        {/* ── Filter pills ── */}
        <div className="flex gap-1.5 mt-3 overflow-x-auto hide-scrollbar pb-0.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => {
                setActiveFilter(f.key);
                setSelectedPass(null);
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

        {/* ── Info bar (on tap) ── */}
        {selectedPass && (
          <div className="mt-3 bg-white/[0.03] border border-white/[0.06] rounded-[10px] px-3.5 py-2.5">
            <p className="text-white/80 text-[13px] font-medium mb-1.5">
              {isCorner(selectedPass) ? "Corner" : "Pass"} · {selectedPass.minute}&apos;
              <span className="text-white/35 font-normal ml-1.5">
                {formatMatchLabel(selectedPass.home_team, selectedPass.away_team, selectedPass.match_date, teamName)}
              </span>
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">From</span>
                <span className="text-white/60 text-xs font-medium">
                  {classifyZone(selectedPass.x, selectedPass.y)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">To</span>
                <span className="text-white/60 text-xs font-medium">
                  {classifyZone(selectedPass.end_x, selectedPass.end_y)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Outcome</span>
                <span className="text-white/60 text-xs font-medium">
                  {selectedPass.outcome}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/25 text-xs">Minute</span>
                <span className="text-white/60 text-xs font-medium">
                  {selectedPass.minute}&apos;
                </span>
              </div>
              {selectedPass.is_key_pass && activeFilter !== "key" && (
                <div className="flex justify-between col-span-2">
                  <span className="text-white/25 text-xs">Key pass</span>
                  <span
                    style={{ color: colour }}
                    className="text-xs font-medium"
                  >
                    Yes
                  </span>
                </div>
              )}
              {selectedPass.is_progressive && activeFilter !== "progressive" && (
                <div className="flex justify-between col-span-2">
                  <span className="text-white/25 text-xs">Progressive</span>
                  <span
                    style={{ color: colour }}
                    className="text-xs font-medium"
                  >
                    Yes
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Match filter ── */}
        <MatchFilterStrip
          matches={matchOptions}
          selected={matchSelection}
          neutralVenue={neutralVenue}
          onChange={(next) => { setMatchSelection(next); setSelectedPass(null); }}
        />

        {/* ── Direction indicator ──
            mt-8 (32px) pushes the match-filter strip above up so the
            last match chip doesn't overlap the Shareable share button's
            vertical span (button is 32px tall, reaches 44px up from the
            card bottom). pr-14 reserves right-edge space for the button
            on the same horizontal row as the indicator, with ~20px
            clearance between the arrow and the button. */}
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
