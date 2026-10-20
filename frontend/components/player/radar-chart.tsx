"use client";

import { useState, useMemo } from "react";
import type { RadarData, RadarProfile, PositionCategory } from "@/types/player";
import { getRadarAxes, type RadarAxis } from "@/lib/utils/radar-axes";

/* ─── SVG geometry ─── */
const VB = 440;            // viewBox size — generous for labels
const CX = VB / 2;
const CY = VB / 2;
const R = 110;             // radar polygon max radius

const PROFILES: { key: RadarProfile; label: string }[] = [
  { key: "full", label: "Full" },
  { key: "offense", label: "Offense" },
  { key: "defense", label: "Defense" },
];

const RINGS = [0.25, 0.5, 0.75, 1.0];

/** Electric Coral, the brand accent (--color-accent). Reads as "reference
 *  line", never as team identity, against any club colour. */
const MEDIAN_COLOUR = "#FF4F38";

function px(angle: number, radius: number): number {
  return CX + radius * Math.cos(angle - Math.PI / 2);
}
function py(angle: number, radius: number): number {
  return CY + radius * Math.sin(angle - Math.PI / 2);
}

/**
 * Map percentile (0–100) to visual radius.
 *
 * Piecewise linear scaling that deliberately allocates more radius
 * to the upper percentile range so elite values are clearly distinct:
 *   0–50  → bottom 25% of radius   (compressed — less interesting)
 *   50–90 → middle 30% of radius   (normal)
 *   90–100→ top 45% of radius      (expanded — elite differentiation)
 *
 * This gives ~4.5 px between 99 and 100 (vs ~1 px with a power curve).
 */
const R_MIN = R * 0.08; // 0th percentile still has a small visible dot
function vToR(v: number): number {
  const t = Math.max(0, Math.min(v, 100)) / 100; // clamp 0–1
  let mapped: number;
  if (t <= 0.5) {
    mapped = t * 0.5;                                // 0–50%  → 0–0.25
  } else if (t <= 0.9) {
    mapped = 0.25 + ((t - 0.5) / 0.4) * 0.30;      // 50–90% → 0.25–0.55
  } else {
    mapped = 0.55 + ((t - 0.9) / 0.1) * 0.45;      // 90–100%→ 0.55–1.0
  }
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

/**
 * Clean label placement: position along the spoke at a fixed distance,
 * then use textAnchor + dominantBaseline to align text outward.
 *
 * Divides the circle into 4 zones:
 *   Top    (315°–45°)  → centered above
 *   Right  (45°–135°)  → left-aligned beside
 *   Bottom (135°–225°) → centered below
 *   Left   (225°–315°) → right-aligned beside
 *
 * Angles measured clockwise from 12 o'clock.
 */
const LABEL_PAD = 22; // fixed gap beyond outer ring for ALL axis counts

function getLabelPlacement(angle: number): {
  anchor: "start" | "middle" | "end";
  baseline: "auto" | "central" | "hanging";
} {
  // Convert to degrees clockwise from top (0 = top, 90 = right, etc.)
  const deg = ((angle * 180) / Math.PI) % 360;

  if (deg <= 20 || deg >= 340) {
    // Top zone — text centered above
    return { anchor: "middle", baseline: "auto" };
  } else if (deg > 20 && deg < 160) {
    // Right zone — text starts to the right
    return { anchor: "start", baseline: "central" };
  } else if (deg >= 160 && deg <= 200) {
    // Bottom zone — text centered below
    return { anchor: "middle", baseline: "hanging" };
  } else {
    // Left zone — text ends to the left
    return { anchor: "end", baseline: "central" };
  }
}

function valueColour(v: number): string {
  if (v >= 80) return "rgba(92,168,151,0.95)";
  if (v >= 50) return "rgba(255,255,255,0.55)";
  return "rgba(194,96,90,0.75)";
}

interface RadarChartProps {
  radarData: RadarData;
  playerName: string;
  positionCategory: PositionCategory;
  teamColour: string | null;
  /** Header season/tournament label (default EPL season). WC passes "World Cup 2026". */
  seasonLabel?: string;
  /** Footer competition label (default EPL). WC passes "World Cup 2026". */
  competitionLabel?: string;
  /** Per-profile axis override (default: EPL `getRadarAxes`). WC passes a set
   *  that substitutes the Understat-only xG Chain/Buildup axes. Plain arrays so
   *  it crosses the server→client boundary. */
  axesByProfile?: Record<RadarProfile, RadarAxis[]>;
}

export function RadarChart({
  radarData,
  playerName,
  positionCategory,
  teamColour,
  seasonLabel = "2025/26",
  competitionLabel = "Premier League 2025/26",
  axesByProfile,
}: RadarChartProps) {
  const isGoalkeeper = positionCategory === "Goalkeeper";

  // For outfield players, "Full" pulls precomputed percentiles vs every other
  // outfield player. Goalkeepers don't fit that population — their axes are
  // saves / claims / sweeper / etc., which the "full" data set doesn't track —
  // so we route GK Full to the position-peer percentiles (vs other GKs) and
  // make sure the Full pill is always available for them.
  const [profile, setProfile] = useState<RadarProfile>(
    radarData.full || isGoalkeeper ? "full" : "defense",
  );
  const colour = teamColour || "#ffffff";

  // Show Full pill if either: precomputed full data exists, or the player is a GK
  const availableProfiles = PROFILES.filter(
    (p) => p.key !== "full" || radarData.full || isGoalkeeper,
  );

  const axes = useMemo(
    () => axesByProfile?.[profile] ?? getRadarAxes(positionCategory, profile),
    [axesByProfile, positionCategory, profile],
  );

  // Outfield + Full → percentiles vs all outfield players (radarData.full)
  // GK + Full      → percentiles vs other GKs (radarData.percentiles)
  // Anyone + Offense/Defense → percentiles vs position peers
  const pctSource =
    profile === "full" && !isGoalkeeper ? radarData.full : radarData.percentiles;
  const compareCount =
    profile === "full" && !isGoalkeeper
      ? radarData.outfield_count
      : radarData.peer_count;
  const compareLabel =
    profile === "full" && !isGoalkeeper
      ? "all outfield"
      : isGoalkeeper
        ? "all goalkeepers"
        : `${positionCategory}s`;

  const values = useMemo(
    () => axes.map((a) => (pctSource?.[a.key]) ?? 0),
    [axes, pctSource],
  );

  // Reference overlay: the median player of this position, plotted on the
  // same all-outfield axis. Full profile only — in Offense/Defense the axis
  // is ALREADY position-relative, so its median is 50 everywhere and the
  // chart's own 50-ring is that line. Null for GKs and for the WC radar,
  // whose RPC doesn't ship the field.
  const medianSource =
    profile === "full" && !isGoalkeeper ? radarData.position_median : null;
  const medianValues = useMemo(
    () =>
      medianSource
        ? axes.map((a) => medianSource[a.key] ?? null)
        : null,
    [axes, medianSource],
  );
  // Every axis must resolve, or the shape would silently imply a median of 0
  // on the keys the payload didn't cover.
  const medianComplete =
    medianValues != null && medianValues.every((v) => v != null);

  const count = axes.length;
  const polygon = buildPolygon(values, count);
  const medianPolygon =
    medianComplete && medianValues
      ? buildPolygon(medianValues as number[], count)
      : null;

  return (
    <div className="lg:max-w-md">
      <h2 className="text-text-muted text-[12px] uppercase tracking-widest font-semibold mb-3">
        Player Radar
      </h2>
      <div
        // pb-12 reserves a 48px strip at the bottom for the Shareable share
        // button (right) and the capture-only watermark (left) so they
        // don't overlap the "Percentile Rank · Per 90" footer text.
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4 pb-12"
        style={{ background: "#0a0a0a" }}
      >
        {/* Header */}
        <div className="flex justify-between items-start mb-2">
          <div>
            <p className="text-[#e8e8e8] text-[15px] font-medium">{playerName}</p>
            <p className="text-white/20 text-xs mt-0.5">
              {seasonLabel} · vs {compareLabel} · {compareCount} players
            </p>
          </div>
        </div>

        {/* Profile pills */}
        <div className="flex gap-1.5 mb-3">
          {availableProfiles.map((p) => (
            <button
              key={p.key}
              onClick={() => setProfile(p.key)}
              className={`px-2.5 py-1 rounded-full text-[12px] font-mono font-semibold uppercase tracking-wide transition-all ${
                profile === p.key
                  ? "text-white/80"
                  : "bg-white/[0.03] text-white/25 hover:text-white/40"
              }`}
              style={
                profile === p.key
                  ? { background: `${colour}25`, color: colour }
                  : undefined
              }
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Radar SVG */}
        <div className="relative w-full" style={{ margin: "0 auto" }}>
          <svg viewBox={`0 0 ${VB} ${VB}`} className="w-full h-full">
            <defs>
              <radialGradient id="radarFill" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={colour} stopOpacity="0.25" />
                <stop offset="100%" stopColor={colour} stopOpacity="0.06" />
              </radialGradient>
              <filter id="radarGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="3" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="outerGlow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4" result="blur1" />
                <feGaussianBlur stdDeviation="8" result="blur2" />
                <feMerge>
                  <feMergeNode in="blur2" />
                  <feMergeNode in="blur1" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Concentric rings — inner rings white, outer ring team colour */}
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
                  stroke={isOuter ? colour : "rgba(255,255,255,0.12)"}
                  strokeWidth={isOuter ? "1.5" : "0.5"}
                  opacity={isOuter ? 0.5 : 1}
                  filter={isOuter ? "url(#outerGlow)" : undefined}
                />
              );
            })}

            {/* Spoke lines */}
            {axes.map((_, i) => {
              const a = (2 * Math.PI * i) / count;
              return (
                <line
                  key={i}
                  x1={CX} y1={CY}
                  x2={px(a, R)} y2={py(a, R)}
                  stroke="rgba(255,255,255,0.10)"
                  strokeWidth="0.5"
                />
              );
            })}

            {/* Ring labels — 50 and 75 */}
            {[0.5, 0.75].map((ring) => (
              <text
                key={ring}
                x={CX + 3}
                y={CY - vToR(ring * 100) + 3}
                fontSize="9"
                fontFamily="monospace"
                fill="rgba(255,255,255,0.08)"
              >
                {Math.round(ring * 100)}
              </text>
            ))}

            {/* Data polygon */}
            <polygon
              points={polygon}
              fill="url(#radarFill)"
              stroke={colour}
              strokeWidth="1.5"
              opacity="0.85"
              filter="url(#radarGlow)"
              style={{ transition: "all 0.5s cubic-bezier(0.4, 0, 0.2, 1)" }}
            />

            {/* Median reference line. Drawn AFTER the data polygon so it
                stays legible where it falls inside the player's shape (the
                fill is translucent, but a coral dash under it reads as a
                smudge rather than a line). */}
            {medianPolygon && (
              <polygon
                points={medianPolygon}
                fill="none"
                stroke={MEDIAN_COLOUR}
                strokeWidth="1.3"
                strokeDasharray="3 3.5"
                strokeLinejoin="round"
                opacity="0.75"
                style={{ transition: "all 0.5s cubic-bezier(0.4, 0, 0.2, 1)" }}
              />
            )}

            {/* Data points */}
            {values.map((v, i) => {
              const a = (2 * Math.PI * i) / count;
              const r = vToR(v);
              return (
                <circle
                  key={i}
                  cx={px(a, r)} cy={py(a, r)}
                  r="3.5"
                  fill={colour}
                  opacity="0.8"
                  style={{ transition: "all 0.5s cubic-bezier(0.4, 0, 0.2, 1)" }}
                />
              );
            })}

            {/*
              Combined label groups — each axis gets ONE text group
              positioned at LABEL_R, with value on line 1 and stat name on line 2.
              This prevents overlap since they share the same anchor point.
            */}
            {axes.map((axis, i) => {
              const a = (2 * Math.PI * i) / count;
              const v = values[i];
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
                  fill={valueColour(v)}
                  style={{ transition: "all 0.4s ease" }}
                >
                  {axis.label}
                </text>
              );
            })}
          </svg>
        </div>

        {/* What the dotted line is. Only shown while it's on screen — the
            overlay is Full-profile-only, so a permanent legend would explain
            a line the reader can't see. */}
        {medianPolygon && (
          <div className="flex items-center justify-center gap-2 mt-3">
            <svg width="18" height="2" aria-hidden className="shrink-0">
              <line
                x1="0" y1="1" x2="18" y2="1"
                stroke={MEDIAN_COLOUR}
                strokeWidth="1.6"
                strokeDasharray="3 3.5"
                opacity="0.85"
              />
            </svg>
            <p className="text-[12px] leading-snug text-white/40 text-pretty">
              The median {positionCategory.toLowerCase()}, on this same
              all-outfield scale
            </p>
          </div>
        )}

        {/* Percentile legend */}
        <p className="text-center text-[10px] font-mono text-white/45 uppercase tracking-widest mt-2">
          Percentile Rank · Per 90 · {competitionLabel}
        </p>
      </div>
    </div>
  );
}
