import type { DefensiveAction } from "@/types/player";

/**
 * Compact defensive actions map for the landing-page stat card.
 *
 * Mirrors the colour palette, shape language, and WhoScored coord
 * system of the full <DefensiveActionsMap>, but renders a clean
 * silhouette with no filter pills, no info bar, no legend.
 *
 * Parent is responsible for passing pre-scoped actions (usually the
 * full season's defensive events for one player).
 */

/* ─── Colour palette — matches full defensive-actions-map ─── */
const COL: Record<string, string> = {
  Tackle: "#C2605A",
  Interception: "#7A8ABF",
  BallRecovery: "#5CA897",
  Aerial: "#B89E5C",
  Clearance: "#6A9EAF",
  BlockedPass: "#7A8ABF",
};

const VB_W = 360;
const VB_H = 220;
const PAD_X = 14;
const PAD_Y = 10;
const PITCH_W = VB_W - PAD_X * 2;
const PITCH_H = VB_H - PAD_Y * 2;

/** WhoScored x (0–100) → SVG x */
function toSvgX(wsX: number): number {
  return PAD_X + (wsX / 100) * PITCH_W;
}
/** WhoScored y (0=right, 100=left, INVERTED) → SVG y */
function toSvgY(wsY: number): number {
  return PAD_Y + ((100 - wsY) / 100) * PITCH_H;
}

function isWon(outcome: string | null | undefined): boolean {
  return outcome === "Successful" || outcome === "successful";
}

/* ─── Marker shape renderers — scaled down from full map ─── */
function TackleMarker({ cx, cy, won }: { cx: number; cy: number; won: boolean }) {
  const s = won ? 3 : 2.2;
  const sw = won ? 1.1 : 0.7;
  const col = COL.Tackle;
  return (
    <g opacity={won ? 0.8 : 0.3}>
      <line x1={cx - s} y1={cy - s} x2={cx + s} y2={cy + s} stroke={col} strokeWidth={sw} strokeLinecap="round" />
      <line x1={cx + s} y1={cy - s} x2={cx - s} y2={cy + s} stroke={col} strokeWidth={sw} strokeLinecap="round" />
    </g>
  );
}

function InterceptionMarker({ cx, cy, won }: { cx: number; cy: number; won: boolean }) {
  const s = won ? 3.2 : 2.5;
  const col = COL.Interception;
  const pts = `${cx},${cy - s} ${cx + s},${cy} ${cx},${cy + s} ${cx - s},${cy}`;
  return (
    <g opacity={won ? 0.8 : 0.3}>
      <polygon
        points={pts}
        fill={won ? col : "none"}
        fillOpacity={won ? 0.28 : 0}
        stroke={col}
        strokeWidth={won ? 0.9 : 0.6}
      />
    </g>
  );
}

function RecoveryMarker({ cx, cy, won }: { cx: number; cy: number; won: boolean }) {
  const r = won ? 2.8 : 2.2;
  const col = COL.BallRecovery;
  return (
    <g opacity={won ? 0.75 : 0.3}>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={won ? col : "none"}
        fillOpacity={won ? 0.25 : 0}
        stroke={col}
        strokeWidth={won ? 0.85 : 0.6}
      />
    </g>
  );
}

function AerialMarker({ cx, cy, won }: { cx: number; cy: number; won: boolean }) {
  const s = won ? 3 : 2.3;
  const h = won ? 3.6 : 2.8;
  const col = COL.Aerial;
  return (
    <g opacity={won ? 0.75 : 0.3}>
      <polyline
        points={`${cx - s},${cy + h * 0.4} ${cx},${cy - h * 0.5} ${cx + s},${cy + h * 0.4}`}
        fill="none"
        stroke={col}
        strokeWidth={won ? 1.1 : 0.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function ClearanceMarker({ cx, cy, won }: { cx: number; cy: number; won: boolean }) {
  const w = won ? 4 : 3;
  const h = won ? 1.8 : 1.4;
  const col = COL.Clearance;
  return (
    <g opacity={won ? 0.7 : 0.28}>
      <rect
        x={cx - w}
        y={cy - h}
        width={w * 2}
        height={h * 2}
        rx={h}
        fill={won ? col : "none"}
        fillOpacity={won ? 0.22 : 0}
        stroke={col}
        strokeWidth={won ? 0.85 : 0.55}
      />
    </g>
  );
}

const MARKER: Record<string, React.FC<{ cx: number; cy: number; won: boolean }>> = {
  Tackle: TackleMarker,
  Interception: InterceptionMarker,
  BallRecovery: RecoveryMarker,
  Aerial: AerialMarker,
  Clearance: ClearanceMarker,
  BlockedPass: InterceptionMarker,
};

interface Props {
  actions: DefensiveAction[];
  colour: string;
}

/** Cap markers for thumbnail perf — 400+ SVG groups cause visible jank. */
const MAX_MARKERS = 150;
function sampleActions(all: DefensiveAction[]): DefensiveAction[] {
  if (all.length <= MAX_MARKERS) return all;
  const stride = all.length / MAX_MARKERS;
  const sampled: DefensiveAction[] = [];
  for (let f = 0; f < all.length && sampled.length < MAX_MARKERS; f += stride) {
    sampled.push(all[Math.floor(f)]);
  }
  return sampled;
}

export function DefensiveActionsThumb({ actions, colour }: Props) {
  const displayed = sampleActions(actions);
  // Geometry
  const midX = PAD_X + PITCH_W / 2;
  const boxW = PITCH_W * (16.5 / 105);
  const boxH = PITCH_H * (40.32 / 68);
  const boxTop = PAD_Y + (PITCH_H - boxH) / 2;
  const sixW = PITCH_W * (5.5 / 105);
  const sixH = PITCH_H * (18.32 / 68);
  const sixTop = PAD_Y + (PITCH_H - sixH) / 2;
  const goalH = PITCH_H * (7.32 / 68);
  const goalTop = PAD_Y + (PITCH_H - goalH) / 2;
  const circleR = PITCH_H * 0.13;

  return (
    <div
      className="relative w-full h-full overflow-hidden rounded-lg"
      style={{
        background: "rgba(var(--fs-ink-rgb),0.018)",
        border: "1px solid rgba(var(--fs-ink-rgb),0.045)",
        boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.03), 0 0 20px rgba(0,0,0,0.25)",
      }}
    >
      {/* Glass sheen */}
      <div
        className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
        style={{
          background: "linear-gradient(135deg, rgba(var(--fs-ink-rgb),0.025) 0%, transparent 60%)",
          borderRadius: "8px 0 0 0",
        }}
      />

      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 w-full h-full"
      >
        <defs>
          <linearGradient id="defThumbTint" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={colour} stopOpacity="0.035" />
            <stop offset="100%" stopColor={colour} stopOpacity="0.006" />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#defThumbTint)" />

        {/* Pitch outline */}
        <rect
          x={PAD_X}
          y={PAD_Y}
          width={PITCH_W}
          height={PITCH_H}
          rx="2"
          fill="none"
          stroke="rgba(var(--fs-ink-rgb),0.06)"
          strokeWidth="0.8"
        />
        {/* Centre line + circle */}
        <line x1={midX} y1={PAD_Y} x2={midX} y2={PAD_Y + PITCH_H} stroke="rgba(var(--fs-ink-rgb),0.045)" strokeWidth="0.6" />
        <circle cx={midX} cy={PAD_Y + PITCH_H / 2} r={circleR} fill="none" stroke="rgba(var(--fs-ink-rgb),0.04)" strokeWidth="0.5" />
        <circle cx={midX} cy={PAD_Y + PITCH_H / 2} r="1.2" fill="rgba(var(--fs-ink-rgb),0.06)" />

        {/* Left box + goal */}
        <rect x={PAD_X} y={boxTop} width={boxW} height={boxH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.045)" strokeWidth="0.5" />
        <rect x={PAD_X} y={sixTop} width={sixW} height={sixH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.035)" strokeWidth="0.5" />
        <line x1={PAD_X} y1={goalTop} x2={PAD_X} y2={goalTop + goalH} stroke="rgba(var(--fs-ink-rgb),0.16)" strokeWidth="1.3" strokeLinecap="round" />

        {/* Right box + goal */}
        <rect x={PAD_X + PITCH_W - boxW} y={boxTop} width={boxW} height={boxH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.045)" strokeWidth="0.5" />
        <rect x={PAD_X + PITCH_W - sixW} y={sixTop} width={sixW} height={sixH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.035)" strokeWidth="0.5" />
        <line
          x1={PAD_X + PITCH_W}
          y1={goalTop}
          x2={PAD_X + PITCH_W}
          y2={goalTop + goalH}
          stroke="rgba(var(--fs-ink-rgb),0.16)"
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* Action markers (sampled for thumbnail perf) */}
        {displayed.map((a, i) => {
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
  );
}
