"use client";

import Image from "next/image";
import type { MatchFlankStats, FlankZone } from "@/types/match";

interface Props {
  flankStats: MatchFlankStats;
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
}

/* ── SVG constants ── */
const W = 190;
const H = 280;
const P = 6;
const FW = W - P * 2; // field width
const FH = H - P * 2; // field height
const ZW = FW / 3; // zone width

function HalfPitch({
  zones,
  colour,
}: {
  zones: FlankZone[];
  colour: string;
}) {
  const maxXg = Math.max(...zones.map((z) => z.xg ?? 0), 0.01);

  // ── Zone fills ──
  // Brightness driven by xG (goal threat), not raw attack count.
  // Low xG = nearly invisible. High xG = bright glow.
  const zoneFills = zones.map((z, i) => {
    const norm = (z.xg ?? 0) / maxXg;
    const baseOp = 0.04 + norm * 0.22;   // team colour tint: subtle
    const whiteOp = 0.01 + norm * 0.32;  // white: 0.01 → 0.33 (drives brightness)
    const glowOp = norm * 0.40;          // ambient glow
    const x = P + i * ZW;
    return (
      <g key={z.flank}>
        {/* Blurred ambient glow */}
        <rect
          x={x} y={P} width={ZW} height={FH}
          fill={colour} opacity={glowOp}
          filter="url(#zBlur)"
        />
        {/* Team colour tint */}
        <rect
          x={x} y={P} width={ZW} height={FH}
          fill={colour} opacity={baseOp}
        />
        {/* Ink brightness — the main visual driver. Lightens toward white
            on dark theme, darkens toward ink on light theme. */}
        <rect
          x={x} y={P} width={ZW} height={FH}
          fill={`rgba(var(--fs-ink-rgb), ${whiteOp})`}
        />
      </g>
    );
  });

  // ── Pitch markings ──
  const pbW = FW * 0.65;
  const pbH = FH * 0.22;
  const pbX = P + (FW - pbW) / 2;
  const syW = FW * 0.38;
  const syH = FH * 0.08;
  const syX = P + (FW - syW) / 2;
  const gW = FW * 0.28;
  const gX = P + (FW - gW) / 2;
  const ccR = FW * 0.18;
  const arcR = FW * 0.13;

  return (
    <div className="flex-1 rounded-[10px] overflow-hidden relative border border-text-primary/[0.04]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full block">
        <defs>
          <filter id="zBlur">
            <feGaussianBlur stdDeviation="8" />
          </filter>
        </defs>

        {/* Zone fills */}
        {zoneFills}

        {/* Zone dividers */}
        <line x1={P + ZW} y1={P} x2={P + ZW} y2={P + FH} stroke="rgba(0,0,0,0.25)" strokeWidth={1} />
        <line x1={P + ZW * 2} y1={P} x2={P + ZW * 2} y2={P + FH} stroke="rgba(0,0,0,0.25)" strokeWidth={1} />

        {/* Outer boundary */}
        <rect x={P} y={P} width={FW} height={FH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth={0.8} />

        {/* Penalty box */}
        <rect x={pbX} y={P} width={pbW} height={pbH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.10)" strokeWidth={0.7} />

        {/* Six-yard box */}
        <rect x={syX} y={P} width={syW} height={syH} fill="none" stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth={0.6} />

        {/* Goal */}
        <rect x={gX} y={P - 5} width={gW} height={5} rx={1.5} fill="none" stroke="rgba(var(--fs-ink-rgb),0.10)" strokeWidth={0.8} />

        {/* Penalty spot */}
        <circle cx={W / 2} cy={P + pbH * 0.75} r={1.2} fill="rgba(var(--fs-ink-rgb),0.06)" />

        {/* Penalty arc */}
        <path
          d={`M ${pbX + 6},${P + pbH} A ${arcR} ${arcR} 0 0 0 ${pbX + pbW - 6},${P + pbH}`}
          fill="none" stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth={0.5}
        />

        {/* Halfway line at bottom */}
        <line x1={P} y1={P + FH} x2={P + FW} y2={P + FH} stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth={0.8} />

        {/* Centre circle half */}
        <path
          d={`M ${W / 2 - ccR},${P + FH} A ${ccR} ${ccR} 0 0 1 ${W / 2 + ccR},${P + FH}`}
          fill="none" stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth={0.5}
        />
        <circle cx={W / 2} cy={P + FH} r={1.2} fill="rgba(var(--fs-ink-rgb),0.04)" />
      </svg>

      {/* Zone stats overlay */}
      <div className="absolute bottom-3 left-0 right-0 flex pointer-events-none z-10">
        {zones.map((z) => {
          // When zone is bright (high xG), flip text to dark for readability
          const norm = (z.xg ?? 0) / maxXg;
          const bright = norm > 0.6;
          const textMain = bright ? "rgba(0,0,0,0.78)" : "rgba(var(--fs-ink-rgb),0.85)";
          const textSub = bright ? "rgba(0,0,0,0.55)" : "rgba(var(--fs-ink-rgb),0.5)";
          const textMid = bright ? "rgba(0,0,0,0.65)" : "rgba(var(--fs-ink-rgb),0.6)";
          const textDim = bright ? "rgba(0,0,0,0.5)" : "rgba(var(--fs-ink-rgb),0.45)";

          return (
            <div key={z.flank} className="flex-1 text-center flex flex-col items-center gap-0.5">
              <span className="font-mono text-[18px] font-extrabold leading-none" style={{ color: textMain }}>
                {z.attacks}
              </span>
              <span className="font-mono text-[8.5px] font-bold uppercase tracking-wide" style={{ color: textSub }}>
                entries
              </span>
              <span className="font-mono text-[10px] font-bold mt-0.5" style={{ color: textMid }}>
                {z.shots} shots
              </span>
              <span className="font-mono text-[9.5px] font-semibold" style={{ color: textDim }}>
                {(z.xg ?? 0).toFixed(2)} xG
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FlankAttack({
  flankStats,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
}: Props) {
  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      {/* Header */}
      <div className="px-5 pt-5 relative z-[1]">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35 mb-3">
          Attack By Flanks · Match Analysis
        </p>
        <p className="text-[18px] font-extrabold tracking-tight mb-1">
          Final-Third Entries
        </p>
        <p className="text-[10px] text-text-primary/55 font-medium mb-4">
          Where each team got the ball into the final third · Brighter = higher xG
        </p>
      </div>

      {/* Team labels */}
      <div className="flex justify-around px-3.5 pb-2 relative z-[1]">
        <div className="flex items-center gap-1.5">
          {homeBadge ? (
            <Image src={homeBadge} alt={homeTeam} width={20} height={20} className="object-contain" unoptimized crossOrigin="anonymous" />
          ) : (
            <div className="w-2 h-2 rounded-full opacity-90" style={{ background: homeColour }} />
          )}
          <span className="text-[12px] font-extrabold" style={{ color: `${homeColour}E6` }}>
            {homeTeam}
          </span>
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
        </div>
      </div>

      {/* Pitches side by side */}
      <div className="flex gap-2 mx-2.5 relative z-[1]">
        <HalfPitch zones={flankStats.home} colour={homeColour} />
        <HalfPitch zones={flankStats.away} colour={awayColour} />
      </div>

      {/* Zone labels */}
      <div className="flex px-2.5 pt-2 relative z-[1]">
        <div className="flex-1 flex justify-around">
          {["Left", "Center", "Right"].map((l) => (
            <span key={`h-${l}`} className="font-mono text-[9px] font-bold text-text-primary/45 tracking-wider uppercase flex-1 text-center">
              {l}
            </span>
          ))}
        </div>
        <div className="w-2" /> {/* gap spacer */}
        <div className="flex-1 flex justify-around">
          {["Left", "Center", "Right"].map((l) => (
            <span key={`a-${l}`} className="font-mono text-[9px] font-bold text-text-primary/45 tracking-wider uppercase flex-1 text-center">
              {l}
            </span>
          ))}
        </div>
      </div>

      {/* Info row ── pb-12 reserves a 48px strip below the info content for
          the Shareable share button (right) and capture-only watermark
          (left). Accent line sits below this, flush with card bottom. */}
      <div className="flex justify-between items-center gap-3 px-5 pt-3.5 pb-12 relative z-[1]">
        <p className="text-[9.5px] font-medium text-text-primary/55 max-w-[230px] leading-relaxed">
          Final-third entries grouped by left / center / right channel. Zone brightness reflects xG (goal threat), not raw volume.
        </p>
        <div className="flex gap-2 font-mono text-[9px] font-semibold text-text-primary/55 shrink-0">
          <span className="flex items-center gap-1">
            <span className="inline-block w-3 h-3 rounded-sm bg-text-primary/[0.15]" />
            Low xG
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-3 h-3 rounded-sm bg-text-primary/[0.55]" />
            High xG
          </span>
        </div>
      </div>

      {/* Bottom accent line */}
      <div className="h-[2px] bg-gradient-to-r from-transparent via-text-primary/[0.04] to-transparent" />
    </div>
  );
}
