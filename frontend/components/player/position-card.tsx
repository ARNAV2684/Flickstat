import {
  resolvePositionSlots,
  POSITION_SLOT_LABEL,
  type PositionSlot,
} from "@/lib/utils/position";

/* ─── SVG dimensions — vertical (portrait) pitch, attack upward ─── */
const VB_W = 200;
const VB_H = 280;
const PAD = 7;
const PITCH_W = VB_W - PAD * 2;
const PITCH_H = VB_H - PAD * 2;

/**
 * Slot placement as a fraction of the pitch box.
 * y = 0 is the opponent goal line (top), y = 1 is the player's own (bottom).
 */
const SLOT_XY: Record<PositionSlot, { x: number; y: number }> = {
  ST: { x: 0.50, y: 0.110 },
  LW: { x: 0.16, y: 0.200 },
  RW: { x: 0.84, y: 0.200 },
  AM: { x: 0.50, y: 0.310 },
  LM: { x: 0.16, y: 0.460 },
  CM: { x: 0.50, y: 0.450 },
  RM: { x: 0.84, y: 0.460 },
  DM: { x: 0.50, y: 0.600 },
  LB: { x: 0.14, y: 0.755 },
  CB: { x: 0.50, y: 0.770 },
  RB: { x: 0.86, y: 0.755 },
  GK: { x: 0.50, y: 0.925 },
};

function toSvgX(fx: number): number {
  return PAD + fx * PITCH_W;
}
function toSvgY(fy: number): number {
  return PAD + fy * PITCH_H;
}

const BADGE_R = 14;

interface PositionCardProps {
  /** Transfermarkt `players.position` — drives the primary slot. */
  position: string | null;
  /** WhoScored `positions_ws` — drives the secondary slots. */
  positionsWs: string | null;
  teamColour?: string | null;
  /** Layout classes from the parent (e.g. the radar row's flex sizing). */
  className?: string;
}

/**
 * Position card — the player's primary role plus every other role they've
 * been used in, plotted on a vertical pitch.
 *
 * Sits beside the radar on lg+ and stacks under it on mobile. Note this shows
 * WHICH positions, not how often: WhoScored's per-position appearance
 * breakdown (`position_stats_ws`) isn't scraped, so there's no frequency to
 * weight the markers by.
 */
export function PositionCard({
  position,
  positionsWs,
  teamColour,
  className,
}: PositionCardProps) {
  const { primary, others } = resolvePositionSlots(position, positionsWs);

  // Nothing resolvable (a handful of fringe records hold junk in `position`
  // and have no WhoScored profile) — render nothing rather than an empty pitch.
  if (!primary && others.length === 0) return null;

  const colour = teamColour || "#ffffff";

  /* ─── Pitch geometry ─── */
  const L = "rgba(255,255,255,0.04)"; // pitch line colour
  const boxW = PITCH_W * 0.62;
  const boxH = PITCH_H * 0.16;
  const boxX = PAD + (PITCH_W - boxW) / 2;
  const sixW = PITCH_W * 0.28;
  const sixH = PITCH_H * 0.055;
  const sixX = PAD + (PITCH_W - sixW) / 2;
  const goalW = PITCH_W * 0.17;
  const goalH = 5;
  const goalX = PAD + (PITCH_W - goalW) / 2;
  const midX = PAD + PITCH_W / 2;
  const midY = PAD + PITCH_H / 2;
  const circleR = PITCH_W * 0.16;

  const markers: { slot: PositionSlot; isPrimary: boolean }[] = [
    ...(primary ? [{ slot: primary, isPrimary: true }] : []),
    ...others.map((slot) => ({ slot, isPrimary: false })),
  ];

  return (
    <div className={className}>
      <h2 className="text-text-muted text-[12px] uppercase tracking-widest font-semibold mb-3">
        Position
      </h2>
      <div
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4"
        style={{ background: "#0a0a0a" }}
      >
        <div className="flex items-start gap-4">
          {/* ── Text column ── */}
          <div className="flex-1 min-w-0">
            {primary && (
              <>
                <p className="text-white/30 text-[11px] font-mono uppercase tracking-wider font-semibold">
                  Primary
                </p>
                <p className="text-[#e8e8e8] text-[13px] font-medium mt-1">
                  {POSITION_SLOT_LABEL[primary]}
                </p>
              </>
            )}

            {others.length > 0 && (
              <>
                <p
                  className={`text-white/22 text-[11px] font-mono uppercase tracking-wider font-semibold ${
                    primary ? "mt-4" : ""
                  }`}
                >
                  Others
                </p>
                <p className="text-white/55 text-[13px] leading-relaxed mt-1">
                  {others.map((slot) => POSITION_SLOT_LABEL[slot]).join(", ")}
                </p>
              </>
            )}
          </div>

          {/* ── Pitch — glassmorphism, matching the shot/pass/defensive maps ── */}
          <div
            // min-w keeps the badge labels legible when the card is full-width
            // on mobile; max-w stops the pitch dominating the desktop column.
            className="relative w-[44%] min-w-[150px] max-w-[190px] shrink-0 overflow-hidden rounded-lg"
            style={{
              aspectRatio: `${VB_W} / ${VB_H}`,
              background: "rgba(255,255,255,0.018)",
              border: "1px solid rgba(255,255,255,0.045)",
              boxShadow:
                "inset 0 1px 0 rgba(255,255,255,0.03), 0 0 30px rgba(0,0,0,0.3)",
            }}
          >
            {/* Glass sheen */}
            <div
              className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
              style={{
                background:
                  "linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)",
                borderRadius: "8px 0 0 0",
              }}
            />

            <svg
              viewBox={`0 0 ${VB_W} ${VB_H}`}
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full"
            >
              {/* Team-colour tint */}
              <rect
                x="0"
                y="0"
                width={VB_W}
                height={VB_H}
                fill={colour}
                fillOpacity="0.02"
              />

              {/* ═══ PITCH MARKINGS ═══ */}
              <rect
                x={PAD}
                y={PAD}
                width={PITCH_W}
                height={PITCH_H}
                rx="3"
                fill="none"
                stroke={L}
                strokeWidth="0.6"
              />
              {/* Half-way line + centre circle */}
              <line x1={PAD} y1={midY} x2={PAD + PITCH_W} y2={midY} stroke={L} strokeWidth="0.5" />
              <circle cx={midX} cy={midY} r={circleR} fill="none" stroke={L} strokeWidth="0.5" />
              <circle cx={midX} cy={midY} r="1" fill="rgba(255,255,255,0.03)" />

              {/* Opponent end (top) */}
              <rect x={boxX} y={PAD} width={boxW} height={boxH} fill="none" stroke={L} strokeWidth="0.5" />
              <rect x={sixX} y={PAD} width={sixW} height={sixH} fill="none" stroke={L} strokeWidth="0.4" />
              <rect
                x={goalX}
                y={PAD - goalH}
                width={goalW}
                height={goalH}
                rx="1"
                fill="none"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="0.5"
              />

              {/* Own end (bottom) */}
              <rect
                x={boxX}
                y={PAD + PITCH_H - boxH}
                width={boxW}
                height={boxH}
                fill="none"
                stroke={L}
                strokeWidth="0.5"
              />
              <rect
                x={sixX}
                y={PAD + PITCH_H - sixH}
                width={sixW}
                height={sixH}
                fill="none"
                stroke={L}
                strokeWidth="0.4"
              />
              <rect
                x={goalX}
                y={PAD + PITCH_H}
                width={goalW}
                height={goalH}
                rx="1"
                fill="none"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="0.5"
              />

              {/* ═══ POSITION BADGES ═══ */}
              {markers.map(({ slot, isPrimary }) => {
                const cx = toSvgX(SLOT_XY[slot].x);
                const cy = toSvgY(SLOT_XY[slot].y);

                return (
                  <g key={slot}>
                    {/* Soft halo behind the primary badge (drawn rather than
                        filtered — avoids <defs> ids colliding when two of
                        these render on one page, e.g. the compare view). */}
                    {isPrimary && (
                      <circle cx={cx} cy={cy} r={BADGE_R + 5} fill={colour} fillOpacity="0.13" />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={BADGE_R}
                      fill={isPrimary ? colour : "rgba(255,255,255,0.13)"}
                      fillOpacity={isPrimary ? 0.92 : 1}
                      stroke={isPrimary ? colour : "rgba(255,255,255,0.2)"}
                      strokeWidth={isPrimary ? 1 : 0.8}
                    />
                    <text
                      x={cx}
                      y={cy}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="12"
                      fontWeight="700"
                      letterSpacing="0.3"
                      fill={isPrimary ? "#ffffff" : "rgba(255,255,255,0.68)"}
                    >
                      {slot}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
