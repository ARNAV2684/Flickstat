"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import type { RadarData, RadarProfile, PositionCategory } from "@/types/player";
import { getRadarAxes, type RadarAxis } from "@/lib/utils/radar-axes";

/**
 * Dual-overlay radar — both players' percentile polygons drawn on the
 * same chart. Now supports a "Separate" mode to show them side-by-side.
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

interface PlayerRadarData {
  id: string;
  name: string;
  values: number[];
  color: string;
  sum: number;
}

interface RadarSVGProps {
  axes: { key: string; label: string }[];
  players: PlayerRadarData[];
  isCombined: boolean;
}

function RadarSVG({ axes, players, isCombined }: RadarSVGProps) {
  const count = axes.length;

  // Sorting for overlap: smaller sum on top
  const sortedPlayers = [...players].sort((a, b) => b.sum - a.sum);

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${VB} ${VB}`} className="w-full h-full">
        <defs>
          {players.map((p) => (
            <radialGradient key={`grad-${p.id}`} id={`cmpFill-${p.id}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={p.color} stopOpacity="0.32" />
              <stop offset="100%" stopColor={p.color} stopOpacity="0.06" />
            </radialGradient>
          ))}
          {players.map((p) => (
            <filter key={`glow-${p.id}`} id={`cmpGlow-${p.id}`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          ))}
        </defs>

        {/* Concentric rings */}
        {RINGS.map((ring) => {
          const isOuter = ring === 1.0;
          let ringColor = "rgba(255,255,255,0.10)";
          let strokeWidth = "0.5";

          if (isOuter) {
            if (isCombined || players.length > 1) {
              ringColor = "rgba(255,255,255,0.30)";
              strokeWidth = "1.2";
            } else {
              // Use player's color for outer ring if separate
              ringColor = players[0].color;
              strokeWidth = "1.5";
            }
          }

          return (
            <polygon
              key={ring}
              points={Array.from({ length: count }, (_, i) => {
                const a = (2 * Math.PI * i) / count;
                const rr = vToR(ring * 100);
                return `${px(a, rr)},${py(a, rr)}`;
              }).join(" ")}
              fill="none"
              stroke={ringColor}
              strokeWidth={strokeWidth}
              opacity={isOuter && !isCombined && players.length === 1 ? 0.4 : 1}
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

        {/* Inner ring labels */}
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

        {/* Polygons */}
        {sortedPlayers.map((p) => (
          <polygon
            key={`poly-${p.id}`}
            points={buildPolygon(p.values, count)}
            fill={`url(#cmpFill-${p.id})`}
            stroke={p.color}
            strokeWidth="1.5"
            opacity="0.85"
            filter={`url(#cmpGlow-${p.id})`}
          />
        ))}

        {/* Data points */}
        {players.map((p) =>
          p.values.map((v, i) => {
            const a = (2 * Math.PI * i) / count;
            const r = vToR(v);
            return (
              <circle
                key={`${p.id}-${i}`}
                cx={px(a, r)}
                cy={py(a, r)}
                r="3"
                fill={p.color}
                opacity="0.95"
              />
            );
          }),
        )}

        {/* Axis labels */}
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
              fontSize={isCombined ? "10.5" : "11.5"}
              fontFamily="monospace"
              fill="rgba(255,255,255,0.55)"
            >
              {axis.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

interface CompareRadarProps {
  radarA: RadarData;
  radarB: RadarData;
  nameA: string;
  nameB: string;
  colourA: string | null;
  colourB: string | null;
  positionCategory: PositionCategory;
  /** Per-profile axis override (default: EPL `getRadarAxes`). WC passes a set
   *  that substitutes the Understat-only xG Chain/Buildup axes. Plain arrays so
   *  it crosses the server→client boundary. */
  axesByProfile?: Record<RadarProfile, RadarAxis[]>;
}

export function CompareRadar({
  radarA,
  radarB,
  nameA,
  nameB,
  colourA,
  colourB,
  positionCategory,
  axesByProfile,
}: CompareRadarProps) {
  const isGoalkeeper = positionCategory === "Goalkeeper";
  const [profile, setProfile] = useState<RadarProfile>(
    radarA.full || isGoalkeeper ? "full" : "defense",
  );
  const [isSeparate, setIsSeparate] = useState(false);

  const [activeSlide, setActiveSlide] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Track which radar is visible on mobile
  useEffect(() => {
    if (!isSeparate || typeof window === "undefined") return;
    const el = scrollRef.current;
    if (!el) return;

    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const idx = Array.from(el.children).indexOf(e.target as HTMLElement);
            if (idx >= 0) setActiveSlide(idx);
          }
        });
      },
      { root: el, threshold: 0.6 },
    );

    Array.from(el.children).forEach((c) => obs.observe(c));
    return () => obs.disconnect();
  }, [isSeparate]);

  const scrollTo = (idx: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const card = el.children[idx] as HTMLElement | undefined;
    if (card) {
      el.scrollTo({ left: card.offsetLeft - 16, behavior: "smooth" });
    }
  };

  const cA = colourA || "#5cd0e8";
  const cB = colourB || "#f5b945";

  const fullAvailable = (radarA.full && radarB.full) || isGoalkeeper;
  const availableProfiles = PROFILES.filter(
    (p) => p.key !== "full" || fullAvailable,
  );

  const axes = useMemo(
    () => axesByProfile?.[profile] ?? getRadarAxes(positionCategory, profile),
    [axesByProfile, positionCategory, profile],
  );

  const valuesA = useMemo(() => {
    const src = profile === "full" && !isGoalkeeper ? radarA.full : radarA.percentiles;
    return axes.map((a) => src?.[a.key] ?? 0);
  }, [axes, profile, radarA, isGoalkeeper]);

  const valuesB = useMemo(() => {
    const src = profile === "full" && !isGoalkeeper ? radarB.full : radarB.percentiles;
    return axes.map((a) => src?.[a.key] ?? 0);
  }, [axes, profile, radarB, isGoalkeeper]);

  const sumA = valuesA.reduce((s, v) => s + v, 0);
  const sumB = valuesB.reduce((s, v) => s + v, 0);

  const pA: PlayerRadarData = { id: "a", name: nameA, values: valuesA, color: cA, sum: sumA };
  const pB: PlayerRadarData = { id: "b", name: nameB, values: valuesB, color: cB, sum: sumB };

  const compareLabel =
    profile === "full" && !isGoalkeeper
      ? "all outfield"
      : isGoalkeeper
        ? "all goalkeepers"
        : `${positionCategory}s`;
  // Pool size for each player, on whichever axis the active profile ranks
  // against. Both are needed because the two can differ — see isCrossLeague.
  const poolSize = (r: RadarData) =>
    profile === "full" && !isGoalkeeper ? r.outfield_count : r.peer_count;
  const compareCount = poolSize(radarA);

  // Percentiles are ranked within (competition, season, position). When the
  // two players come from different competitions there is no single pool to
  // count, and the footer used to state radarA's — quietly attributing
  // Player A's denominator to Player B as well (390 La Liga midfielders
  // reported as the pool a Premier League midfielder was ranked in).
  //
  // The footer names the baseline instead of a number; the exact per-player
  // pools are spelled out in the caption above the chart, which has the room
  // to attach each count to the player it belongs to.
  const isCrossLeague =
    !!radarA.competition_code &&
    !!radarB.competition_code &&
    radarA.competition_code !== radarB.competition_code;

  return (
    <div className={`mx-auto w-full transition-all duration-500 ${isSeparate ? "max-w-6xl" : "lg:max-w-2xl"}`}>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold">
          Comparison Radar
        </h2>

        {/* View Toggle */}
        <div className="flex bg-white/[0.03] border border-white/[0.06] rounded-full p-0.5">
          <button
            onClick={() => setIsSeparate(false)}
            className={`px-3 py-1 rounded-full text-[9px] font-mono uppercase tracking-wider transition-all ${
              !isSeparate
                ? "bg-white/10 text-white shadow-sm"
                : "text-white/30 hover:text-white/50"
            }`}
          >
            Overlay
          </button>
          <button
            onClick={() => setIsSeparate(true)}
            className={`px-3 py-1 rounded-full text-[9px] font-mono uppercase tracking-wider transition-all ${
              isSeparate
                ? "bg-white/10 text-white shadow-sm"
                : "text-white/30 hover:text-white/50"
            }`}
          >
            Separate
          </button>
        </div>
      </div>

      <div
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4 pb-10 min-h-[520px] sm:min-h-[600px] flex flex-col"
        style={{ background: "#0a0a0a" }}
      >
        {/* Profile pills */}
        <div className="flex gap-1.5 mb-6">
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

        {/* Radar Content */}
        <div className="flex-1 flex flex-col justify-center">
          {!isSeparate ? (
            <div className="max-w-xl mx-auto w-full aspect-square flex flex-col justify-center">
              <RadarSVG axes={axes} players={[pA, pB]} isCombined={true} />
              
              {/* Legend for Overlay */}
              <div className="flex items-center justify-center gap-5 mt-4 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full" style={{ background: cA }} />
                  <span className="text-[11px] text-white/70">{nameA}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full" style={{ background: cB }} />
                  <span className="text-[11px] text-white/70">{nameB}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative">
              <div
                ref={scrollRef}
                className="flex overflow-x-auto snap-x snap-mandatory hide-scrollbar sm:grid sm:grid-cols-2 gap-8 sm:gap-12 -mx-4 px-4 sm:mx-0 sm:px-0"
              >
                <div className="shrink-0 w-full snap-center sm:w-auto space-y-4 flex flex-col">
                  <div className="flex items-center justify-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: cA }} />
                    <span className="text-xs font-medium text-white/80">{nameA}</span>
                  </div>
                  <div className="flex-1 flex items-center justify-center aspect-square">
                    <RadarSVG axes={axes} players={[pA]} isCombined={false} />
                  </div>
                </div>
                <div className="shrink-0 w-full snap-center sm:w-auto space-y-4 flex flex-col">
                  <div className="flex items-center justify-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: cB }} />
                    <span className="text-xs font-medium text-white/80">{nameB}</span>
                  </div>
                  <div className="flex-1 flex items-center justify-center aspect-square">
                    <RadarSVG axes={axes} players={[pB]} isCombined={false} />
                  </div>
                </div>
              </div>

              {/* Pagination dots (mobile only) */}
              <div className="flex justify-center gap-1.5 mt-6 sm:hidden">
                {[0, 1].map((idx) => (
                  <button
                    key={idx}
                    onClick={() => scrollTo(idx)}
                    className="transition-all duration-300"
                    style={{
                      width: idx === activeSlide ? 18 : 6,
                      height: 6,
                      borderRadius: 3,
                      background: idx === activeSlide ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.08)",
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Shared Footer */}
        <p className="text-center text-[10px] font-mono text-white/30 uppercase tracking-widest mt-8">
          Percentile Rank · Per 90 · vs {compareLabel}
          {isCrossLeague
            ? ` · own league each · ${poolSize(radarA)} vs ${poolSize(radarB)} players`
            : ` · ${compareCount} players`}
        </p>
      </div>
    </div>

  );
}

