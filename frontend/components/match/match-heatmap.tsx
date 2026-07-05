"use client";

import Image from "next/image";
import type { TerritorialZone, MatchHeatmapData } from "@/types/match";

interface Props {
  heatmap: MatchHeatmapData;
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
}

/* ── SVG constants (landscape pitch) ── */
const W = 340;
const H = 220;
const P = 8;
const FW = W - P * 2; // field width
const FH = H - P * 2; // field height

/* ── Zone geometry: 3 cols (Def/Mid/Att) × 2 rows (Left/Right on screen) ── */
// WS y inverted: y>50 = left side of pitch, y<=50 = right side
// On screen: top = left (y>50), bottom = right (y<=50)
const ZONE_MAP: Record<string, { col: number; row: number }> = {
  def_left:  { col: 0, row: 0 }, // screen top-left
  def_right: { col: 0, row: 1 }, // screen bottom-left
  mid_left:  { col: 1, row: 0 },
  mid_right: { col: 1, row: 1 },
  att_left:  { col: 2, row: 0 },
  att_right: { col: 2, row: 1 },
};

const COL_W = FW / 3;
const ROW_H = FH / 2;

/* ── Pitch markings ── */
const L = "rgba(var(--fs-ink-rgb),0.08)";

function PitchMarkings() {
  const pbW = FW * 0.16;
  const pbH = FH * 0.62;
  const pbY = P + (FH - pbH) / 2;
  const syW = FW * 0.055;
  const syH = FH * 0.28;
  const syY = P + (FH - syH) / 2;

  return (
    <>
      {/* Outer boundary */}
      <rect x={P} y={P} width={FW} height={FH} fill="none" stroke={L} strokeWidth="0.7" />
      {/* Centre line */}
      <line x1={P + FW / 2} y1={P} x2={P + FW / 2} y2={P + FH} stroke={L} strokeWidth="0.5" />
      {/* Centre circle */}
      <circle cx={P + FW / 2} cy={P + FH / 2} r={FH * 0.14} fill="none" stroke="rgba(var(--fs-ink-rgb),0.05)" strokeWidth="0.5" />
      <circle cx={P + FW / 2} cy={P + FH / 2} r="1.2" fill="rgba(var(--fs-ink-rgb),0.04)" />
      {/* Left penalty box */}
      <rect x={P} y={pbY} width={pbW} height={pbH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth="0.5" />
      <rect x={P} y={syY} width={syW} height={syH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.05)" strokeWidth="0.4" />
      {/* Right penalty box */}
      <rect x={P + FW - pbW} y={pbY} width={pbW} height={pbH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth="0.5" />
      <rect x={P + FW - syW} y={syY} width={syW} height={syH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.05)" strokeWidth="0.4" />
    </>
  );
}

/* ── Single team territorial map ── */
function TeamTerritorial({ zones, colour }: { zones: TerritorialZone[]; colour: string }) {
  const maxPct = Math.max(...zones.map((z) => z.pct), 1);

  return (
    <div className="flex-1 rounded-[10px] overflow-hidden relative border border-text-primary/[0.04]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full block">
        <defs>
          <filter id="zGlow">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>

        {/* Zone fills */}
        {zones.map((z) => {
          const pos = ZONE_MAP[z.zone];
          if (!pos) return null;
          const x = P + pos.col * COL_W;
          const y = P + pos.row * ROW_H;
          const norm = z.pct / maxPct; // 0→1 relative to this team's max zone

          return (
            <g key={z.zone}>
              {/* Ambient glow */}
              <rect
                x={x} y={y} width={COL_W} height={ROW_H}
                fill={colour} opacity={norm * 0.35}
                filter="url(#zGlow)"
              />
              {/* Team colour fill */}
              <rect
                x={x} y={y} width={COL_W} height={ROW_H}
                fill={colour} opacity={0.03 + norm * 0.2}
              />
              {/* Ink brightness driver — lightens toward white on the dark
                  theme, darkens toward ink on the light theme, so the
                  gradient reads as "brighter = more territorial share" in
                  both instead of just washing out on a light card. */}
              <rect
                x={x} y={y} width={COL_W} height={ROW_H}
                fill={`rgba(var(--fs-ink-rgb), ${norm * 0.18})`}
              />
            </g>
          );
        })}

        {/* Zone dividers */}
        <line x1={P + COL_W} y1={P} x2={P + COL_W} y2={P + FH} stroke="rgba(0,0,0,0.2)" strokeWidth="0.5" />
        <line x1={P + COL_W * 2} y1={P} x2={P + COL_W * 2} y2={P + FH} stroke="rgba(0,0,0,0.2)" strokeWidth="0.5" />
        <line x1={P} y1={P + ROW_H} x2={P + FW} y2={P + ROW_H} stroke="rgba(0,0,0,0.15)" strokeWidth="0.5" />

        {/* Pitch markings on top */}
        <PitchMarkings />

        {/* Percentage labels */}
        {zones.map((z) => {
          const pos = ZONE_MAP[z.zone];
          if (!pos) return null;
          const cx = P + pos.col * COL_W + COL_W / 2;
          const cy = P + pos.row * ROW_H + ROW_H / 2;
          const norm = z.pct / maxPct;
          const bright = norm > 0.7;

          return (
            <g key={`label-${z.zone}`}>
              <text
                x={cx} y={cy - 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="monospace"
                fontSize="16"
                fontWeight="800"
                fill={bright ? "rgba(var(--fs-ink-rgb),0.85)" : "rgba(var(--fs-ink-rgb),0.45)"}
              >
                {z.pct}%
              </text>
              <text
                x={cx} y={cy + 14}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="monospace"
                fontSize="9"
                fontWeight="700"
                fill={bright ? "rgba(var(--fs-ink-rgb),0.7)" : "rgba(var(--fs-ink-rgb),0.45)"}
              >
                {z.touches}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Direction label */}
      <p className="absolute bottom-1 right-2 z-[3] font-mono font-bold text-[8.5px] text-text-primary/40 tracking-wider">
        Attack &rarr;
      </p>
    </div>
  );
}

/* ── Zone row labels (shared between both pitches) ── */
function ZoneLabels() {
  return (
    <div className="flex px-2.5 pt-2 relative z-[1]">
      <div className="flex-1 flex justify-around">
        {["Def", "Mid", "Att"].map((l) => (
          <span key={`h-${l}`} className="font-mono text-[9px] font-bold text-text-primary/45 tracking-wider uppercase flex-1 text-center">
            {l}
          </span>
        ))}
      </div>
      <div className="w-2" />
      <div className="flex-1 flex justify-around">
        {["Def", "Mid", "Att"].map((l) => (
          <span key={`a-${l}`} className="font-mono text-[9px] font-bold text-text-primary/45 tracking-wider uppercase flex-1 text-center">
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}

export function MatchHeatmap({
  heatmap,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
}: Props) {
  // Guard: future fixtures or incomplete data return null/empty arrays
  if (!heatmap.home?.length || !heatmap.away?.length) return null;

  return <MatchHeatmapInner
    heatmap={heatmap} homeTeam={homeTeam} awayTeam={awayTeam}
    homeBadge={homeBadge} awayBadge={awayBadge}
    homeColour={homeColour} awayColour={awayColour}
  />;
}

function MatchHeatmapInner({
  heatmap,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
}: Props) {
  const homeTouches = heatmap.home.reduce((s, z) => s + z.touches, 0);
  const awayTouches = heatmap.away.reduce((s, z) => s + z.touches, 0);

  // Attacking third % for headline stat
  const homeAttPct = heatmap.home
    .filter((z) => z.zone.startsWith("att_"))
    .reduce((s, z) => s + z.pct, 0);
  const awayAttPct = heatmap.away
    .filter((z) => z.zone.startsWith("att_"))
    .reduce((s, z) => s + z.pct, 0);

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      {/* Header */}
      <div className="px-5 pt-5 relative z-[1]">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35 mb-3">
          Territorial Control &middot; Match Analysis
        </p>
        <div className="flex justify-between items-start mb-1">
          <div>
            <p className="text-[18px] font-extrabold tracking-tight">
              Zone Dominance
            </p>
            <p className="text-[10px] text-text-primary/55 font-medium mt-0.5">
              On-ball actions per zone &middot; Brighter = higher share
            </p>
          </div>
          <div className="flex gap-4 pt-0.5">
            <div className="text-center">
              <p className="font-mono text-[14px] font-extrabold" style={{ color: homeColour }}>
                {homeAttPct.toFixed(0)}%
              </p>
              <p className="text-[9px] font-semibold uppercase tracking-wide text-text-primary/45 mt-0.5">att. third</p>
            </div>
            <div className="text-center">
              <p className="font-mono text-[14px] font-extrabold" style={{ color: awayColour }}>
                {awayAttPct.toFixed(0)}%
              </p>
              <p className="text-[9px] font-semibold uppercase tracking-wide text-text-primary/45 mt-0.5">att. third</p>
            </div>
          </div>
        </div>
      </div>

      {/* Team labels */}
      <div className="flex justify-around px-3.5 pt-3 pb-2 relative z-[1]">
        <div className="flex items-center gap-1.5">
          {homeBadge ? (
            <Image src={homeBadge} alt={homeTeam} width={20} height={20} className="object-contain" unoptimized crossOrigin="anonymous" />
          ) : (
            <div className="w-2 h-2 rounded-full opacity-90" style={{ background: homeColour }} />
          )}
          <span className="text-[12px] font-extrabold" style={{ color: `${homeColour}E6` }}>
            {homeTeam}
          </span>
          <span className="font-mono text-[10px] font-bold text-text-primary/55 ml-1">{homeTouches}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {awayBadge ? (
            <Image src={awayBadge} alt={awayTeam} width={20} height={20} className="object-contain" unoptimized crossOrigin="anonymous" />
          ) : (
            <div className="w-2 h-2 rounded-full opacity-90" style={{ background: awayColour }} />
          )}
          <span className="text-[12px] font-extrabold" style={{ color: `${awayColour}E6` }}>
            {awayTeam}
          </span>
          <span className="font-mono text-[10px] font-bold text-text-primary/55 ml-1">{awayTouches}</span>
        </div>
      </div>

      {/* Side-by-side territorial maps */}
      <div className="flex gap-2 mx-2.5 relative z-[1]">
        <TeamTerritorial zones={heatmap.home} colour={homeColour} />
        <TeamTerritorial zones={heatmap.away} colour={awayColour} />
      </div>

      {/* Zone column labels */}
      <ZoneLabels />

      {/* Side labels */}
      <div className="flex px-2.5 pt-0.5 relative z-[1]">
        <div className="flex-1 flex justify-between px-1">
          <span className="font-mono text-[8px] font-bold text-text-primary/35">L</span>
          <span className="font-mono text-[8px] font-bold text-text-primary/35">R</span>
        </div>
        <div className="w-2" />
        <div className="flex-1 flex justify-between px-1">
          <span className="font-mono text-[8px] font-bold text-text-primary/35">L</span>
          <span className="font-mono text-[8px] font-bold text-text-primary/35">R</span>
        </div>
      </div>

      {/* Info row ── pb-12 reserves a 48px strip for the Shareable share
          button / watermark, above the bottom accent line. */}
      <div className="flex justify-between items-center gap-3 px-5 pt-3 pb-12 relative z-[1]">
        <p className="text-[9.5px] font-medium text-text-primary/55 max-w-[220px] leading-relaxed">
          On-ball actions (passes, carries, dribbles, shots) across six pitch zones. Top row = left channel, bottom row = right channel.
        </p>
        <div className="flex gap-2 font-mono text-[9px] font-semibold text-text-primary/55 shrink-0">
          <span className="flex items-center gap-1">
            <span className="inline-block w-3 h-3 rounded-sm bg-text-primary/[0.12]" />
            Low
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-3 h-3 rounded-sm bg-text-primary/[0.55]" />
            High
          </span>
        </div>
      </div>

      {/* Bottom accent */}
      <div className="h-[2px] bg-gradient-to-r from-transparent via-text-primary/[0.04] to-transparent" />
    </div>
  );
}
