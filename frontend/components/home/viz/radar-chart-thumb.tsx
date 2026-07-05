import { useId } from "react";
import type { RadarData, PositionCategory, RadarProfile } from "@/types/player";
import { getRadarAxes } from "@/lib/utils/radar-axes";

/**
 * Compact radar chart for the landing-page stat card.
 *
 * Strips the full <RadarChart> down to its core shape:
 *   - Concentric rings + spokes
 *   - Data polygon with radial gradient fill + glow
 *   - Data points + compact axis labels (abbreviated)
 *
 * No profile pills, no ring numbers — the card's stat trio already
 * tells the numeric story, so the radar here is a shape-with-context
 * read. The short labels (e.g. "Tkl", "KP") let viewers identify axes
 * without cluttering the thumbnail.
 *
 * Parent picks which profile to show (we default to "full" for the
 * Most Complete card; "offense" for outfield, "defense" for GKs).
 */

/* ─── SVG geometry ─── */
const VB = 240;
const CX = VB / 2;
const CY = VB / 2;
const R = 80; // outer ring radius (slightly smaller to leave room for labels)
const LABEL_R = R + 16; // label distance from centre

const RINGS = [0.25, 0.5, 0.75, 1.0];

/** Short labels for the compact thumb — keeps text from overflowing. */
const SHORT: Record<string, string> = {
  goals: "Goals",
  assists: "Ast",
  key_passes: "KP",
  prog_passes: "Prog",
  shots: "Shots",
  tackles: "Tkl",
  interceptions: "Int",
  recoveries: "Rec",
  npxg: "npxG",
  xa: "xA",
  take_ons: "T-On",
  xg_chain: "xGC",
  xg_buildup: "xGB",
  aerials: "Aer",
  clearances: "Clr",
  passes: "Pass",
  saves: "Saves",
  claims: "Clm",
  sweeper: "Swp",
};

function px(angle: number, radius: number): number {
  return CX + radius * Math.cos(angle - Math.PI / 2);
}
function py(angle: number, radius: number): number {
  return CY + radius * Math.sin(angle - Math.PI / 2);
}

/** Same piecewise-linear percentile→radius curve as the full radar. */
const R_MIN = R * 0.08;
function vToR(v: number): number {
  const t = Math.max(0, Math.min(v, 100)) / 100;
  let mapped: number;
  if (t <= 0.5) {
    mapped = t * 0.5;
  } else if (t <= 0.9) {
    mapped = 0.25 + ((t - 0.5) / 0.4) * 0.3;
  } else {
    mapped = 0.55 + ((t - 0.9) / 0.1) * 0.45;
  }
  return R_MIN + mapped * (R - R_MIN);
}

interface Props {
  radarData: RadarData;
  colour: string;
  /** Optional override — defaults to "offense" (or "defense" for GKs). */
  profile?: RadarProfile;
}

export function RadarChartThumb({ radarData, colour, profile }: Props) {
  const pos: PositionCategory = radarData.position_category;
  const chosen: RadarProfile =
    profile ?? (pos === "Goalkeeper" ? "defense" : "offense");

  const axes = getRadarAxes(pos, chosen);
  const count = axes.length;
  const values = axes.map((a) => radarData.percentiles?.[a.key] ?? 0);

  const polygon = values
    .map((v, i) => {
      const a = (2 * Math.PI * i) / count;
      const r = vToR(v);
      return `${px(a, r)},${py(a, r)}`;
    })
    .join(" ");

  // Instance-unique IDs so multiple radar thumbs on a page don't share
  // filter/gradient definitions (browsers resolve `url(#id)` against the
  // first match in the document).
  const uid = useId();
  const fillId = `rt-${uid}-fill`;
  const glowId = `rt-${uid}-glow`;
  const outerGlowId = `rt-${uid}-outer`;

  return (
    <div
      className="relative w-full h-full overflow-hidden rounded-lg"
      style={{
        background: "rgba(var(--fs-ink-rgb),0.018)",
        border: "1px solid rgba(var(--fs-ink-rgb),0.045)",
        boxShadow:
          "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.03), 0 0 20px rgba(0,0,0,0.25)",
      }}
    >
      {/* Glass sheen */}
      <div
        className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
        style={{
          background:
            "linear-gradient(135deg, rgba(var(--fs-ink-rgb),0.025) 0%, transparent 60%)",
          borderRadius: "8px 0 0 0",
        }}
      />

      <svg
        viewBox={`0 0 ${VB} ${VB}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 w-full h-full"
      >
        <defs>
          <radialGradient id={fillId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={colour} stopOpacity="0.35" />
            <stop offset="100%" stopColor={colour} stopOpacity="0.06" />
          </radialGradient>
          <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter
            id={outerGlowId}
            x="-30%"
            y="-30%"
            width="160%"
            height="160%"
          >
            <feGaussianBlur stdDeviation="3" result="blur1" />
            <feGaussianBlur stdDeviation="6" result="blur2" />
            <feMerge>
              <feMergeNode in="blur2" />
              <feMergeNode in="blur1" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Concentric rings */}
        {RINGS.map((ring) => {
          const isOuter = ring === 1.0;
          const pts = Array.from({ length: count }, (_, i) => {
            const a = (2 * Math.PI * i) / count;
            const rr = vToR(ring * 100);
            return `${px(a, rr)},${py(a, rr)}`;
          }).join(" ");
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke={isOuter ? colour : "rgba(var(--fs-ink-rgb),0.10)"}
              strokeWidth={isOuter ? "1.2" : "0.4"}
              opacity={isOuter ? 0.45 : 1}
              filter={isOuter ? `url(#${outerGlowId})` : undefined}
            />
          );
        })}

        {/* Spoke lines */}
        {axes.map((_, i) => {
          const a = (2 * Math.PI * i) / count;
          return (
            <line
              key={i}
              x1={CX}
              y1={CY}
              x2={px(a, R)}
              y2={py(a, R)}
              stroke="rgba(var(--fs-ink-rgb),0.08)"
              strokeWidth="0.4"
            />
          );
        })}

        {/* Data polygon */}
        <polygon
          points={polygon}
          fill={`url(#${fillId})`}
          stroke={colour}
          strokeWidth="1.3"
          opacity="0.9"
          filter={`url(#${glowId})`}
        />

        {/* Data points */}
        {values.map((v, i) => {
          const a = (2 * Math.PI * i) / count;
          const r = vToR(v);
          return (
            <circle
              key={i}
              cx={px(a, r)}
              cy={py(a, r)}
              r="2.4"
              fill={colour}
              opacity="0.85"
            />
          );
        })}

        {/* Axis labels */}
        {axes.map((axis, i) => {
          const a = (2 * Math.PI * i) / count;
          const lx = px(a, LABEL_R);
          const ly = py(a, LABEL_R);
          // Shift text anchor based on which side of the chart the label sits
          const anchor =
            Math.abs(lx - CX) < 4 ? "middle" : lx > CX ? "start" : "end";
          return (
            <text
              key={`lbl-${i}`}
              x={lx}
              y={ly}
              textAnchor={anchor}
              dominantBaseline="central"
              fill="rgba(var(--fs-ink-rgb),0.35)"
              fontSize="7.5"
              fontFamily="ui-monospace, monospace"
              fontWeight="600"
            >
              {SHORT[axis.key] ?? axis.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
