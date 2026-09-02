"use client";

import { useRef, useEffect } from "react";

interface ChancePoint {
  x: number;
  y: number;
  event_type: string;
}

interface Props {
  chances: ChancePoint[];
  teamName: string;
  teamColour: string | null;
  /** Season this panel is showing, e.g. "2026/27". */
  seasonLabel?: string;
}

export function ChanceHeatmap({ chances, teamName, teamColour, seasonLabel = "2025/26" }: Props) {
  const colour = teamColour ?? "#DA291C";
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const totalChances = chances.length;

  // Left-channel share. The pitch is drawn attacking right (y=0 plots at the
  // top), so when attacking right the LEFT flank is the top band — i.e. y < 50.
  // (Previously mislabelled as "right".)
  const leftPct = totalChances > 0 ? Math.round((chances.filter((c) => c.y < 50).length / totalChances) * 100) : 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 360, H = 240, P = 10;
    const fW = W - P * 2, fH = H - P * 2;
    canvas.width = W;
    canvas.height = H;

    ctx.clearRect(0, 0, W, H);

    // Pitch background
    ctx.fillStyle = `${colour}03`;
    ctx.fillRect(0, 0, W, H);

    // Pitch lines
    const L = "rgba(255,255,255,0.04)";
    ctx.strokeStyle = L;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.roundRect(P, P, fW, fH, 3);
    ctx.stroke();

    // Centre line
    ctx.beginPath();
    ctx.moveTo(P + fW / 2, P);
    ctx.lineTo(P + fW / 2, P + fH);
    ctx.stroke();

    // Centre circle
    ctx.beginPath();
    ctx.arc(P + fW / 2, P + fH / 2, fH * 0.12, 0, Math.PI * 2);
    ctx.stroke();

    // Right penalty box
    ctx.lineWidth = 0.4;
    ctx.strokeRect(P + fW - fW * 0.16, P + (fH - fH * 0.62) / 2, fW * 0.16, fH * 0.62);
    ctx.strokeRect(P + fW - fW * 0.055, P + (fH - fH * 0.28) / 2, fW * 0.055, fH * 0.28);

    // Goal
    ctx.strokeRect(P + fW, P + (fH - fH * 0.2) / 2, 7, fH * 0.2);

    // Grid-based density: 8x5 zones on attacking half
    const cols = 8, rows = 5;
    const grid: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));

    const mx = (wx: number) => P + (wx / 100) * fW;
    const my = (wy: number) => P + (wy / 100) * fH;

    chances.forEach((c) => {
      if (c.x < 50) return;
      const col = Math.min(cols - 1, Math.floor(((c.x - 50) / 50) * cols));
      const row = Math.min(rows - 1, Math.floor((c.y / 100) * rows));
      grid[row][col]++;
    });

    const maxDensity = Math.max(...grid.flat(), 1);
    const cellW = fW / 2 / cols;
    const cellH = fH / rows;

    // Heatmap cells
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const val = grid[r][c];
        if (val === 0) continue;
        const norm = val / maxDensity;
        const x = P + fW / 2 + c * cellW;
        const y = P + r * cellH;
        ctx.fillStyle = colour;
        ctx.globalAlpha = 0.06 + norm * 0.55;
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, cellW - 2, cellH - 2, 3);
        ctx.fill();
      }
    }

    // Scatter dots
    ctx.globalAlpha = 1;
    chances.forEach((c) => {
      if (c.x < 50) return;
      ctx.fillStyle = colour;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(mx(c.x), my(c.y), 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }, [chances, colour]);

  if (!chances || chances.length === 0) return null;

  return (
    <div className="bg-[#0a0a0f] rounded-2xl border border-white/[0.04] overflow-hidden relative">
      <div
        className="absolute -top-[50px] -right-[30px] w-[180px] h-[180px] rounded-full pointer-events-none"
        style={{ background: `radial-gradient(circle, ${colour}0A 0%, transparent 70%)` }}
      />
      <div
        className="absolute bottom-0 left-0 right-0 h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${colour}33, transparent)` }}
      />

      <div className="relative z-[1] px-5 pt-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35 mb-1.5">
          Chance Creation Heatmap · {seasonLabel}
        </p>
        <div className="flex justify-between items-start mb-3.5">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight leading-tight">
              {teamName.split(" ")[0]}
              {teamName.split(" ").slice(1).join(" ") && (
                <>
                  <br />
                  {teamName.split(" ").slice(1).join(" ")}
                </>
              )}
            </h3>
            <p className="text-[10px] text-white/[0.45] font-medium mt-0.5">
              Key passes + shot assists · Season total
            </p>
          </div>
          <div className="flex gap-3 pt-0.5">
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px]">{totalChances}</p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">Chances</p>
            </div>
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px]">{leftPct}%</p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">Left Ch.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="w-[45px] h-px ml-5 mb-3" style={{ background: `linear-gradient(90deg, ${colour}25, transparent)` }} />

      <div className="mx-2.5 rounded-[10px] overflow-hidden relative bg-white/[0.015] border border-white/[0.04]">
        <canvas ref={canvasRef} className="w-full block" style={{ aspectRatio: "360/240" }} />
        <p className="text-right pr-3.5 pb-1.5 font-mono font-semibold text-[8.5px] text-white/[0.28] tracking-wider">
          Attack →
        </p>
      </div>

      {/* Legend ── pb-12 reserves a 48px strip for Shareable share button + watermark. */}
      <div className="flex gap-3.5 px-5 pt-3 pb-12 font-mono font-semibold text-[9px] text-white/[0.4]">
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ background: colour, opacity: 0.2 }} />
          Low
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ background: colour, opacity: 0.5 }} />
          Medium
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-sm" style={{ background: colour, opacity: 0.85 }} />
          High
        </div>
      </div>
    </div>
  );
}
