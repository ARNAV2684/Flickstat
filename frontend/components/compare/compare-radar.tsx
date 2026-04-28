"use client";

import { useState, useMemo } from "react";
import type { RadarData, RadarProfile, PositionCategory } from "@/types/player";
import { getRadarAxes } from "@/lib/utils/radar-axes";

/**
 * Dual-overlay radar — both players' percentile polygons drawn on the
 * same chart. Uses the same axes + percentile-to-radius mapping as
 * components/player/radar-chart.tsx so the comparison is apples-to-
 * apples with the single-player view. Geometry helpers are inlined
 * here rather than refactored out of radar-chart.tsx to keep the
 * existing single-player component untouched and stable.
 *
 * Visual decisions:
 *
 *   - Both polygons rendered with translucent fills + solid strokes
 *     in each player's team colour. Where they overlap the colours
 *     blend so the per-axis comparison reads at a glance: whichever
 *     polygon's vertex sits further from the centre on a given axis,
 *     that player is the dominant one for that stat.
 *
 *   - Layering: the player with the LARGER polygon area renders
 *     UNDERNEATH the smaller one, so when one player completely
 *     envelops the other, both stay visible. Approximated by sum of
 *     percentile values (cheaper than computing actual polygon area
 *     and works fine for this purpose).
 *
 *   - Outer ring: in the single-player chart the outer ring is the
 *     player's team colour. With two players, no single team "owns"
 *     the chart — the outer ring is neutral white-tinted so it
 *     doesn't bias the visual reading.
 *
 *   - Same-team fallback: if both players' team colours are
 *     identical (e.g. comparing two Liverpool players), player B
 *     swaps to a contrasting accent (#f5b945 amber) so the polygons
 *     are still distinguishable. Rare but possible.
 *
 *   - Profile pills (Full / Offense / Defense): same options as the
 *     single-player radar. Both players re-render together when the
 *     profile changes.
 */

/* ─── SVG geometry constants — same values as radar-chart.tsx ─── */
const VB = 440;
const CX = VB / 2;
const CY = VB / 2;
const R = 110;
const RINGS = [0.25, 0.5, 0.75, 1.0];
const R_MIN = R * 0.08;
const LABEL_PAD = 22;

const PROFILES: { key: RadarProfile; label: string }[] = [
  { key: "full", label: "Full" },
  { key: "offense", label: "Offense" },
  { key: "defense", label: "Defense" },
];

function px(angle: number, radius: number): number {
  return CX + radius * Math.cos(angle - Math.PI / 2);
}
function py(angle: number, radius: number): number {
  return CY + radius * Math.sin(angle - Math.PI / 2);
}

/**
 * Same piecewise mapping as radar-chart.tsx — compresses 0–50, expands
 * 90–100 so elite percentiles are visually distinct.
 */
function vToR(v: number): number {
  const t = Math.max(0, Math.min(v, 100)) / 100;
  let mapped: number;
  if (t <= 0.5) mapped = t * 0.5;
  else if (t <= 0.9) mapped = 0.25 + ((t - 0.5) / 0.4) * 0.30;
  else mapped = 0.55 + ((t - 0.9) / 0.1) * 0.45;
  return R_MIN + mapped * (R - R_MIN);
}

function buildPolygon(values: number[], count: number): string {
  return values
    .map((v, i) => {
      const a = (2 * Math.PI * i) / count;
      return `${px(a, vToR(v))},${py(a, vToR(v))}`;
    })
    .join(" ");
}

function getLabelPlacement(angle: number): {
  anchor: "start" | "middle" | "end";
  baseline: "auto" | "central" | "hanging";
} {
  const deg = ((angle * 180) / Math.PI) % 360;
  if (deg <= 20 || deg >= 340) return { anchor: "middle", baseline: "auto" };
  if (deg > 20 && deg < 160) return { anchor: "start", baseline: "central" };
  if (deg >= 160 && deg <= 200) return { anchor: "middle", baseline: "hanging" };
  return { anchor: "end", baseline: "central" };
}

interface CompareRadarProps {
  radarA: RadarData;
  radarB: RadarData;
  nameA: string;
  nameB: string;
  colourA: string | null;
  colourB: string | null;
  positionCategory: PositionCategory;
}

export function CompareRadar({
  radarA,
  radarB,
  nameA,
  nameB,
  colourA,
  colourB,
  positionCategory,
}: CompareRadarProps) {
  const isGoalkeeper = positionCategory === "Goalkeeper";

  // Default profile mirrors radar-chart.tsx's logic: Full when the
  // outfield-vs-all percentiles exist (or when GK, which routes Full
  // through position-peer percentiles); fall back to Defense otherwise.
  const [profile, setProfile] = useState<RadarProfile>(
    radarA.full || isGoalkeeper ? "full" : "defense",
  );

  // Same-team fallback. Player A always uses their team colour. Player
  // B uses theirs UNLESS it matches A — then we swap to amber. White
  // fallback for the rare case both colours are null.
  const cA = colourA || "#5cd0e8";
  const cB =
    colourB && colourB.toLowerCase() !== cA.toLowerCase()
      ? colourB
      : "#f5b945";

  // Show the Full pill only when BOTH players have full data (or when
  // both are GKs, since GK Full uses position-peer percentiles always).
  const fullAvailable = (radarA.full && radarB.full) || isGoalkeeper;
  const availableProfiles = PROFILES.filter(
    (p) => p.key !== "full" || fullAvailable,
  );

  const axes = useMemo(
    () => getRadarAxes(positionCategory, profile),
    [positionCategory, profile],
  );

  const valuesA = useMemo(() => {
    const src =
      profile === "full" && !isGoalkeeper ? radarA.full : radarA.percentiles;
    return axes.map((a) => src?.[a.key] ?? 0);
  }, [axes, profile, radarA, isGoalkeeper]);

  const valuesB = useMemo(() => {
    const src =
      profile === "full" && !isGoalkeeper ? radarB.full : radarB.percentiles;
    return axes.map((a) => src?.[a.key] ?? 0);
  }, [axes, profile, radarB, isGoalkeeper]);

  const count = axes.length;
  const polygonA = buildPolygon(valuesA, count);
  const polygonB = buildPolygon(valuesB, count);

  // Render the player with the larger total polygon area UNDERNEATH so
  // the smaller one stays visible on top. Sum-of-percentiles is a good
  // enough proxy for area on a fixed-axis radar.
  const sumA = valuesA.reduce((s, v) => s + v, 0);
  const sumB = valuesB.reduce((s, v) => s + v, 0);
  const aOnTop = sumA <= sumB;

  // Footer description — same shape as the single-player radar.
  const compareLabel =
    profile === "full" && !isGoalkeeper
      ? "all outfield"
      : isGoalkeeper
        ? "all goalkeepers"
        : `${positionCategory}s`;
  const compareCount =
    profile === "full" && !isGoalkeeper
      ? radarA.outfield_count
      : radarA.peer_count;

  return (
    <div className="lg:max-w-2xl mx-auto w-full">
      <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold mb-3">
        Comparison Radar
      </h2>
      <div
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4 pb-12"
        style={{ background: "#0a0a0a" }}
      >
        {/* Profile pills */}
        <div className="flex gap-1.5 mb-3">
          {availableProfiles.map((p) => (
            <button
              key={p.key}
              onClick={() => setProfile(p.key)}
              className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wide transition-colors ${
                profile === p.key
                  ? "bg-white/10 text-white/90"
                  : "bg-white/[0.03] text-white/30 hover:text-white/50"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Radar SVG */}
        <div className="relative w-full">
          <svg viewBox={`0 0 ${VB} ${VB}`} className="w-full h-full">
            <defs>
              <radialGradient id="cmpFillA" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={cA} stopOpacity="0.32" />
                <stop offset="100%" stopColor={cA} stopOpacity="0.06" />
              </radialGradient>
              <radialGradient id="cmpFillB" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={cB} stopOpacity="0.32" />
                <stop offset="100%" stopColor={cB} stopOpacity="0.06" />
              </radialGradient>
              <filter id="cmpGlowA" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="cmpGlowB" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Concentric rings — neutral so neither player "owns" the chart */}
            {RINGS.map((ring) => {
              const isOuter = ring === 1.0;
              return (
                <polygon
                  key={ring}
                  points={Array.from({ length: count }, (_, i) => {
                    const a = (2 * Math.PI * i) / count;
                    const rr = vToR(ring * 100);
                    return `${px(a, rr)},${py(a, rr)}`;
                  }).join(" ")}
                  fill="none"
                  stroke={
                    isOuter ? "rgba(255,255,255,0.30)" : "rgba(255,255,255,0.10)"
                  }
                  strokeWidth={isOuter ? "1.2" : "0.5"}
                />
              );
            })}

            {/* Spokes */}
            {axes.map((_, i) => {
              const a = (2 * Math.PI * i) / count;
              return (
                <line
                  key={i}
                  x1={CX}
                  y1={CY}
                  x2={px(a, R)}
                  y2={py(a, R)}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="0.5"
                />
              );
            })}

            {/* Inner ring numeric labels */}
            {[0.5, 0.75].map((ring) => (
              <text
                key={ring}
                x={CX + 3}
                y={CY - vToR(ring * 100) + 3}
                fontSize="9"
                fontFamily="monospace"
                fill="rgba(255,255,255,0.10)"
              >
                {Math.round(ring * 100)}
              </text>
            ))}

            {/* Polygons — bigger underneath so smaller stays visible */}
            {aOnTop ? (
              <>
                <polygon
                  points={polygonB}
                  fill="url(#cmpFillB)"
                  stroke={cB}
                  strokeWidth="1.5"
                  opacity="0.85"
                  filter="url(#cmpGlowB)"
                />
                <polygon
                  points={polygonA}
                  fill="url(#cmpFillA)"
                  stroke={cA}
                  strokeWidth="1.5"
                  opacity="0.85"
                  filter="url(#cmpGlowA)"
                />
              </>
            ) : (
              <>
                <polygon
                  points={polygonA}
                  fill="url(#cmpFillA)"
                  stroke={cA}
                  strokeWidth="1.5"
                  opacity="0.85"
                  filter="url(#cmpGlowA)"
                />
                <polygon
                  points={polygonB}
                  fill="url(#cmpFillB)"
                  stroke={cB}
                  strokeWidth="1.5"
                  opacity="0.85"
                  filter="url(#cmpGlowB)"
                />
              </>
            )}

            {/* Data points — both players, same axis indices */}
            {valuesA.map((v, i) => {
              const a = (2 * Math.PI * i) / count;
              const r = vToR(v);
              return (
                <circle
                  key={`a-${i}`}
                  cx={px(a, r)}
                  cy={py(a, r)}
                  r="3"
                  fill={cA}
                  opacity="0.95"
                />
              );
            })}
            {valuesB.map((v, i) => {
              const a = (2 * Math.PI * i) / count;
              const r = vToR(v);
              return (
                <circle
                  key={`b-${i}`}
                  cx={px(a, r)}
                  cy={py(a, r)}
                  r="3"
                  fill={cB}
                  opacity="0.95"
                />
              );
            })}

            {/* Axis labels — neutral; they belong to both players */}
            {axes.map((axis, i) => {
              const a = (2 * Math.PI * i) / count;
              const lx = px(a, R + LABEL_PAD);
              const ly = py(a, R + LABEL_PAD);
              const { anchor, baseline } = getLabelPlacement(a);
              return (
                <text
                  key={axis.key}
                  x={lx}
                  y={ly}
                  textAnchor={anchor}
                  dominantBaseline={baseline}
                  fontSize="10.5"
                  fontFamily="monospace"
                  fill="rgba(255,255,255,0.55)"
                >
                  {axis.label}
                </text>
              );
            })}
          </svg>
        </div>

        {/* Legend */}
        <div className="flex items-center justify-center gap-5 mt-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block w-2.5 h-2.5 rounded-full"
              style={{ background: cA }}
            />
            <span className="text-[11px] text-white/70">{nameA}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block w-2.5 h-2.5 rounded-full"
              style={{ background: cB }}
            />
            <span className="text-[11px] text-white/70">{nameB}</span>
          </div>
        </div>

        <p className="text-center text-[10px] font-mono text-white/40 uppercase tracking-widest mt-2">
          Percentile Rank · Per 90 · vs {compareLabel} · {compareCount} players
        </p>
      </div>
    </div>
  );
}
