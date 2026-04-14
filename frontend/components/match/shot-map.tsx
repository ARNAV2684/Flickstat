"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import type { MatchShot } from "@/types/match";

interface Props {
  shots: MatchShot[];
  homeTeam: string;
  awayTeam: string;
  homeColour: string;
  awayColour: string;
}

/* ── Layout constants ── */
const PAD = 12;
const W = 340;
const H = 240;
const PITCH_X = W - PAD * 2;
const PITCH_Y = H - PAD * 2;

/** Uniform shot marker radius — xG no longer encoded by size to avoid
 *  large circles obscuring smaller ones in cluttered six-yard areas. */
const SHOT_R = 4.75;

/* ── Zoom constants ── */
const MIN_SCALE = 1;
const MAX_SCALE = 4;
const TAP_MOVE_THRESHOLD = 6; // viewBox units; below this a touch counts as a tap
const TAP_HIT_RADIUS = 14; // viewBox units around a tap to find the nearest shot

/**
 * Understat coords: x 0→1, y 0→1. Both teams' shots already face the same
 * goal (x > 0.5 = attacking half). No mirroring needed.
 * We show the attacking half only (x 0.5–1.0).
 * Clamp x to 0.5 min so rare long-range shots stay on the pitch.
 */
function toPixel(shot: MatchShot): { px: number; py: number } {
  const clampedX = Math.max(0.5, Math.min(1, shot.x));
  const clampedY = Math.max(0, Math.min(1, shot.y));
  const px = PAD + ((clampedX - 0.5) / 0.5) * PITCH_X;
  const py = PAD + clampedY * PITCH_Y;
  return { px, py };
}

interface Transform {
  scale: number;
  tx: number;
  ty: number;
}

const IDENTITY: Transform = { scale: 1, tx: 0, ty: 0 };

/** Clamp transform so the pitch always fills the viewBox.
 *  At scale 1 the pan is forced to (0,0). When zoomed, the visible window
 *  may not show area outside [0..W, 0..H], so shot positions stay anchored. */
function clampTransform(t: Transform): Transform {
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, t.scale));
  const minTx = W * (1 - scale);
  const minTy = H * (1 - scale);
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

export function ShotMap({
  shots,
  homeTeam,
  awayTeam,
  homeColour,
  awayColour,
}: Props) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [pinned, setPinned] = useState(false); // click-to-stick on desktop
  const [transform, setTransform] = useState<Transform>(IDENTITY);
  const transformRef = useRef<Transform>(IDENTITY);
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<Gesture>({ mode: "none", totalMove: 0 });
  const lastTouchRef = useRef(0); // suppress synthetic mouse events after touch
  const mouseDragRef = useRef<{
    startX: number;
    startY: number;
    startT: Transform;
    moving: boolean;
  } | null>(null);

  const isGoal = (s: MatchShot) => s.result === "Goal";

  // Sorted shots: non-goals first, goals on top
  const sortedShots = [...shots].sort((a, b) => {
    if (isGoal(a) && !isGoal(b)) return 1;
    if (!isGoal(a) && isGoal(b)) return -1;
    return 0;
  });

  const setT = useCallback((next: Transform) => {
    const c = clampTransform(next);
    transformRef.current = c;
    setTransform(c);
  }, []);

  const resetTransform = useCallback(() => {
    setT(IDENTITY);
    setActiveIdx(null);
    setPinned(false);
  }, [setT]);

  /** Convert client (browser) coords → SVG viewBox coords. */
  const clientToViewBox = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  }, []);

  /** Find nearest shot to a tap point in viewBox coords (post-transform). */
  const findNearestShot = useCallback(
    (vx: number, vy: number): number | null => {
      const t = transformRef.current;
      let best = -1;
      let bestDist = TAP_HIT_RADIUS;
      sortedShots.forEach((shot, i) => {
        const { px, py } = toPixel(shot);
        const screenX = t.tx + t.scale * px;
        const screenY = t.ty + t.scale * py;
        const d = Math.hypot(screenX - vx, screenY - vy);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      });
      return best === -1 ? null : best;
    },
    [sortedShots]
  );

  /* ── Native touch + wheel listeners (passive: false so we can preventDefault) ── */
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
      e.preventDefault();

      if (
        g.mode === "pinch" &&
        e.touches.length === 2 &&
        g.startTransform &&
        g.startDist &&
        g.startCenterWorld
      ) {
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
      } else if (
        (g.mode === "tap" || g.mode === "pan") &&
        e.touches.length === 1 &&
        g.startTouch &&
        g.startTransform
      ) {
        const t = clientToViewBox(e.touches[0].clientX, e.touches[0].clientY);
        const dx = t.x - g.startTouch.x;
        const dy = t.y - g.startTouch.y;
        const moved = Math.hypot(dx, dy);
        if (moved > g.totalMove) g.totalMove = moved;
        // Promote tap → pan once finger has moved enough AND we're zoomed in
        if (g.mode === "tap" && moved > TAP_MOVE_THRESHOLD && g.startTransform.scale > 1) {
          g.mode = "pan";
        }
        if (g.mode === "pan") {
          setT({
            scale: g.startTransform.scale,
            tx: g.startTransform.tx + dx,
            ty: g.startTransform.ty + dy,
          });
        }
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const g = gestureRef.current;
      // Tap that never became a pan/pinch → select nearest shot
      if (
        g.mode === "tap" &&
        g.totalMove < TAP_MOVE_THRESHOLD &&
        g.startTouch &&
        e.touches.length === 0
      ) {
        const idx = findNearestShot(g.startTouch.x, g.startTouch.y);
        setActiveIdx(idx);
        setPinned(idx !== null);
        lastTouchRef.current = Date.now();
      }
      if (e.touches.length === 0) {
        gestureRef.current = { mode: "none", totalMove: 0 };
      }
    };

    const handleWheel = (e: WheelEvent) => {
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
  }, [clientToViewBox, findNearestShot, setT]);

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
    [clientToViewBox]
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
    [clientToViewBox, setT]
  );

  const handleMouseUp = useCallback(() => {
    mouseDragRef.current = null;
  }, []);

  // Dismiss tooltip when clicking the SVG background (desktop only)
  const handleBackgroundClick = useCallback(() => {
    if (Date.now() - lastTouchRef.current < 400) return;
    if (mouseDragRef.current?.moving) return;
    setActiveIdx(null);
    setPinned(false);
  }, []);

  // Dismiss on scroll
  useEffect(() => {
    if (activeIdx === null) return;
    const dismiss = () => { setActiveIdx(null); setPinned(false); };
    window.addEventListener("scroll", dismiss, { passive: true });
    return () => window.removeEventListener("scroll", dismiss);
  }, [activeIdx]);

  const activeShot = activeIdx !== null ? sortedShots[activeIdx] : null;
  const activePixel = activeShot ? toPixel(activeShot) : null;
  // Tooltip anchor follows the transformed shot position
  const tooltipScreen = activePixel
    ? {
        x: transform.tx + transform.scale * activePixel.px,
        y: transform.ty + transform.scale * activePixel.py,
      }
    : null;

  const isZoomed = transform.scale > 1.001;

  return (
    <div
      ref={containerRef}
      className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] p-4 relative overflow-hidden"
    >
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-white/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      <div className="flex items-center justify-between mb-3 relative">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35">
          Shot Map
        </p>
        {isZoomed ? (
          <button
            onClick={resetTransform}
            className="font-mono text-[9px] font-bold uppercase tracking-wider text-white/55 hover:text-white/85 px-2 py-0.5 rounded border border-white/10 hover:border-white/25 transition-colors"
          >
            Reset · {transform.scale.toFixed(1)}×
          </button>
        ) : (
          <span className="font-mono text-[9px] font-medium text-white/25 tracking-wide">
            Pinch to zoom
          </span>
        )}
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto"
          style={{
            touchAction: "none",
            cursor: isZoomed ? (mouseDragRef.current?.moving ? "grabbing" : "grab") : "default",
          }}
          onClick={handleBackgroundClick}
          onMouseLeave={() => {
            if (Date.now() - lastTouchRef.current < 400) return;
            setActiveIdx(null);
            setPinned(false);
            mouseDragRef.current = null;
          }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          {/* Clip everything to the pitch rect so panned/zoomed content
              never spills into the card padding. */}
          <defs>
            <clipPath id="shotmap-clip">
              <rect x={0} y={0} width={W} height={H} />
            </clipPath>
          </defs>

          <g clipPath="url(#shotmap-clip)">
            <g
              transform={`translate(${transform.tx} ${transform.ty}) scale(${transform.scale})`}
            >
              {/* Pitch background */}
              <rect
                x={PAD}
                y={PAD}
                width={PITCH_X}
                height={PITCH_Y}
                rx={3}
                fill="rgba(255,255,255,0.015)"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth={1 / transform.scale}
              />

              {/* Halfway line (left edge = halfway of full pitch) */}
              <line
                x1={PAD}
                y1={PAD}
                x2={PAD}
                y2={PAD + PITCH_Y}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth={1 / transform.scale}
              />

              {/* 18-yard box */}
              {(() => {
                const boxW = PITCH_X * 0.36;
                const boxH = PITCH_Y * 0.52;
                const boxX = PAD + PITCH_X - boxW;
                const boxY = PAD + (PITCH_Y - boxH) / 2;
                return (
                  <>
                    <rect
                      x={boxX}
                      y={boxY}
                      width={boxW}
                      height={boxH}
                      fill="none"
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth={1 / transform.scale}
                    />
                    {/* 6-yard box */}
                    {(() => {
                      const sixW = boxW * 0.33;
                      const sixH = boxH * 0.46;
                      const sixX = PAD + PITCH_X - sixW;
                      const sixY = PAD + (PITCH_Y - sixH) / 2;
                      return (
                        <rect
                          x={sixX}
                          y={sixY}
                          width={sixW}
                          height={sixH}
                          fill="none"
                          stroke="rgba(255,255,255,0.06)"
                          strokeWidth={1 / transform.scale}
                        />
                      );
                    })()}
                  </>
                );
              })()}

              {/* Goal line (right edge) */}
              <line
                x1={PAD + PITCH_X}
                y1={PAD + PITCH_Y * 0.37}
                x2={PAD + PITCH_X}
                y2={PAD + PITCH_Y * 0.63}
                stroke="rgba(255,255,255,0.15)"
                strokeWidth={2.5 / transform.scale}
              />

              {/* Penalty spot */}
              <circle
                cx={PAD + PITCH_X * 0.78}
                cy={PAD + PITCH_Y / 2}
                r={2 / transform.scale}
                fill="rgba(255,255,255,0.1)"
              />

              {/* Shot markers — uniform size in screen space (divide by scale).
                  Hollow ring = shot, solid filled disc = goal. */}
              {sortedShots.map((shot, i) => {
                const { px, py } = toPixel(shot);
                const colour = shot.side === "h" ? homeColour : awayColour;
                const goal = isGoal(shot);
                const isActive = activeIdx === i;
                const r = SHOT_R / transform.scale;
                const sw = (isActive ? 2 : 1.4) / transform.scale;

                return (
                  <circle
                    key={i}
                    cx={px}
                    cy={py}
                    r={r}
                    fill={goal ? colour : `${colour}1F`}
                    stroke={isActive ? "#ffffffCC" : colour}
                    strokeWidth={sw}
                    className="cursor-pointer transition-[fill,stroke] duration-150"
                    onMouseEnter={() => {
                      if (Date.now() - lastTouchRef.current < 400) return;
                      if (mouseDragRef.current?.moving) return;
                      if (pinned) return;
                      setActiveIdx(i);
                    }}
                    onMouseLeave={() => {
                      if (Date.now() - lastTouchRef.current < 400) return;
                      if (mouseDragRef.current) return;
                      if (pinned) return;
                      setActiveIdx(null);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (Date.now() - lastTouchRef.current < 400) return;
                      if (mouseDragRef.current?.moving) return;
                      if (activeIdx === i && pinned) {
                        setActiveIdx(null);
                        setPinned(false);
                      } else {
                        setActiveIdx(i);
                        setPinned(true);
                      }
                    }}
                  />
                );
              })}
            </g>
          </g>
        </svg>

        {/* Tooltip */}
        {activeShot && tooltipScreen && (
          <div
            className="absolute pointer-events-none z-20 rounded-lg border border-white/[0.08] bg-[#111118]/95 backdrop-blur-sm px-2.5 py-1.5 text-[10px] shadow-lg"
            style={{
              left: `${(tooltipScreen.x / W) * 100}%`,
              top: `${(tooltipScreen.y / H) * 100}%`,
              transform:
                tooltipScreen.x > W * 0.65
                  ? "translate(-105%, -110%)"
                  : "translate(5%, -110%)",
            }}
          >
            <p className="text-white/70 font-medium">
              xG{" "}
              <span className="text-white/90 font-bold">
                {(activeShot.xg ?? 0).toFixed(2)}
              </span>
            </p>
            <p className="text-white/40 mt-0.5">
              {activeShot.result} · {activeShot.situation}
            </p>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center flex-wrap gap-x-4 gap-y-1.5 mt-3">
        <div className="flex items-center gap-1.5">
          <svg width="12" height="12" viewBox="0 0 12 12">
            <circle cx="6" cy="6" r="4.5" fill={`${homeColour}1F`} stroke={homeColour} strokeWidth="1.4" />
          </svg>
          <span className="text-[10px] text-white/45 font-medium">{homeTeam}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <svg width="12" height="12" viewBox="0 0 12 12">
            <circle cx="6" cy="6" r="4.5" fill={`${awayColour}1F`} stroke={awayColour} strokeWidth="1.4" />
          </svg>
          <span className="text-[10px] text-white/45 font-medium">{awayTeam}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <svg width="12" height="12" viewBox="0 0 12 12">
            <circle cx="6" cy="6" r="4.5" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.55)" strokeWidth="1.4" />
          </svg>
          <span className="text-[10px] text-white/45 font-medium">Shot</span>
        </div>
        <div className="flex items-center gap-1.5">
          <svg width="12" height="12" viewBox="0 0 12 12">
            <circle cx="6" cy="6" r="4.5" fill="rgba(255,255,255,0.85)" stroke="rgba(255,255,255,0.85)" strokeWidth="1.4" />
          </svg>
          <span className="text-[10px] text-white/45 font-medium">Goal</span>
        </div>
      </div>
    </div>
  );
}
