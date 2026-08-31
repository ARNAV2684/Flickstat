"use client";

import { useState } from "react";

interface PressingAction {
  x: number;
  y: number;
  event_type: string;
}

interface Props {
  actions: PressingAction[];
  teamName: string;
  teamColour: string | null;
  pressRank: number;
  /** Season this panel is showing, e.g. "2026/27". */
  seasonLabel?: string;
}

type Filter = "all" | "Tackle" | "Interception" | "BallRecovery";

const PILLS: { filter: Filter; label: string }[] = [
  { filter: "all", label: "All actions" },
  { filter: "Tackle", label: "Tackles" },
  { filter: "Interception", label: "Interceptions" },
  { filter: "BallRecovery", label: "Recoveries" },
];

export function PressingZoneHeatmap({ actions, teamName, teamColour, pressRank, seasonLabel = "2025/26" }: Props) {
  const colour = teamColour ?? "#DA291C";
  const [filter, setFilter] = useState<Filter>("all");

  const filtered = filter === "all" ? actions : actions.filter((a) => a.event_type === filter);
  const total = filtered.length;

  // Avg press height
  const avgX = total > 0 ? filtered.reduce((s, a) => s + a.x, 0) / total : 0;

  // Zone distribution
  const low = filtered.filter((a) => a.x < 33.3).length;
  const mid = filtered.filter((a) => a.x >= 33.3 && a.x < 66.6).length;
  const high = filtered.filter((a) => a.x >= 66.6).length;
  const lowPct = total > 0 ? Math.round((low / total) * 100) : 0;
  const midPct = total > 0 ? Math.round((mid / total) * 100) : 0;
  const highPct = total > 0 ? Math.round((high / total) * 100) : 0;

  // Pitch dimensions
  const W = 360, H = 240, P = 10;
  const fW = W - P * 2, fH = H - P * 2;
  const mx = (wx: number) => P + (wx / 100) * fW;
  const my = (wy: number) => P + (wy / 100) * fH;
  const L = "rgba(255,255,255,0.04)";

  // Grid density: 10 cols × 6 rows
  const cols = 10, rows = 6;
  const grid: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  filtered.forEach((a) => {
    const c = Math.min(cols - 1, Math.floor((a.x / 100) * cols));
    const r = Math.min(rows - 1, Math.floor((a.y / 100) * rows));
    grid[r][c]++;
  });
  const maxD = Math.max(1, ...grid.flat());
  const cellW = fW / cols;
  const cellH = fH / rows;

  // Press line position
  const plX = mx(avgX);

  // Rank suffix
  const rankSuffix = (n: number) => {
    if (n >= 11 && n <= 13) return "th";
    const last = n % 10;
    if (last === 1) return "st";
    if (last === 2) return "nd";
    if (last === 3) return "rd";
    return "th";
  };

  return (
    <div className="bg-[#0a0a0f] rounded-2xl border border-white/[0.04] overflow-hidden relative">
      {/* Decorative glow */}
      <div
        className="absolute -top-[50px] -right-[30px] w-[180px] h-[180px] rounded-full pointer-events-none"
        style={{ background: `radial-gradient(circle, ${colour}0A 0%, transparent 70%)` }}
      />
      <div
        className="absolute bottom-0 left-0 right-0 h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${colour}33, transparent)` }}
      />

      {/* Header */}
      <div className="relative z-[1] px-5 pt-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35 mb-1.5">
          Pressing Zone Heatmap · {seasonLabel}
        </p>
        <div className="flex justify-between items-start mb-1">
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
              Successful defensive actions · All matches
            </p>
          </div>
          <div className="flex gap-3 pt-0.5">
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px]">{total}</p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">Actions</p>
            </div>
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px]">{avgX.toFixed(1)}</p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">Press Ht.</p>
            </div>
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px]">
                {pressRank}{rankSuffix(pressRank)}
              </p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">League</p>
            </div>
          </div>
        </div>
      </div>

      <div className="w-[45px] h-px ml-5 mb-3" style={{ background: `linear-gradient(90deg, ${colour}25, transparent)` }} />

      {/* Zone distribution bar */}
      <div className="relative z-[1] px-5 pb-3.5">
        <p className="font-mono text-[8.5px] font-semibold uppercase tracking-[1.5px] text-white/35 mb-1.5">
          Defensive third distribution
        </p>
        <div className="flex h-2 rounded gap-[1px] overflow-hidden">
          <div className="rounded-sm transition-all duration-400" style={{ flex: low || 1, background: "rgba(255,255,255,0.06)" }} />
          <div className="rounded-sm transition-all duration-400" style={{ flex: mid || 1, background: colour, opacity: 0.25 }} />
          <div className="rounded-sm transition-all duration-400" style={{ flex: high || 1, background: colour, opacity: 0.5 }} />
        </div>
        <div className="flex justify-between mt-1.5">
          <span className="font-mono text-[9px] text-white/40">
            Own third <span className="text-white/65 font-bold">{lowPct}%</span>
          </span>
          <span className="font-mono text-[9px] text-white/40">
            Mid third <span className="text-white/65 font-bold">{midPct}%</span>
          </span>
          <span className="font-mono text-[9px] text-white/40">
            Opp. third <span className="text-white/65 font-bold">{highPct}%</span>
          </span>
        </div>
      </div>

      {/* Pitch heatmap */}
      <div className="mx-2.5 rounded-[10px] overflow-hidden relative bg-white/[0.015] border border-white/[0.04]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full block">
          <defs>
            <linearGradient id="pressTint" x1="0" y1="0" x2="1" y2="0.3">
              <stop offset="0%" stopColor={colour} stopOpacity="0.01" />
              <stop offset="100%" stopColor={colour} stopOpacity="0.003" />
            </linearGradient>
            <filter id="pressCellBlur">
              <feGaussianBlur stdDeviation="3" />
            </filter>
          </defs>

          <rect x="0" y="0" width={W} height={H} fill="url(#pressTint)" />

          {/* Pitch lines */}
          <rect x={P} y={P} width={fW} height={fH} rx="3" fill="none" stroke={L} strokeWidth="0.6" />
          <line x1={P + fW / 2} y1={P} x2={P + fW / 2} y2={P + fH} stroke={L} strokeWidth="0.5" />
          <circle cx={P + fW / 2} cy={P + fH / 2} r={fH * 0.12} fill="none" stroke={L} strokeWidth="0.4" />

          {/* Penalty areas */}
          <rect x={P} y={P + (fH - fH * 0.62) / 2} width={fW * 0.16} height={fH * 0.62} fill="none" stroke={L} strokeWidth="0.4" />
          <rect x={P + fW - fW * 0.16} y={P + (fH - fH * 0.62) / 2} width={fW * 0.16} height={fH * 0.62} fill="none" stroke={L} strokeWidth="0.4" />
          <rect x={P} y={P + (fH - fH * 0.28) / 2} width={fW * 0.055} height={fH * 0.28} fill="none" stroke={L} strokeWidth="0.3" />
          <rect x={P + fW - fW * 0.055} y={P + (fH - fH * 0.28) / 2} width={fW * 0.055} height={fH * 0.28} fill="none" stroke={L} strokeWidth="0.3" />

          {/* Goals */}
          <rect x={P - 7} y={P + (fH - fH * 0.2) / 2} width="7" height={fH * 0.2} rx="1" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.5" />
          <rect x={P + fW} y={P + (fH - fH * 0.2) / 2} width="7" height={fH * 0.2} rx="1" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="0.4" />

          {/* Third dividers */}
          <line x1={mx(33.3)} y1={P} x2={mx(33.3)} y2={P + fH} stroke="rgba(255,255,255,0.025)" strokeWidth="0.4" strokeDasharray="4 3" />
          <line x1={mx(66.6)} y1={P} x2={mx(66.6)} y2={P + fH} stroke="rgba(255,255,255,0.025)" strokeWidth="0.4" strokeDasharray="4 3" />

          {/* Zone labels */}
          <text x={mx(16.5)} y={P + 12} textAnchor="middle" fontFamily="monospace" fontSize="8" fontWeight="700" fill="rgba(255,255,255,0.22)" letterSpacing="1.5">
            OWN THIRD
          </text>
          <text x={mx(50)} y={P + 12} textAnchor="middle" fontFamily="monospace" fontSize="8" fontWeight="700" fill="rgba(255,255,255,0.22)" letterSpacing="1.5">
            MIDDLE
          </text>
          <text x={mx(83)} y={P + 12} textAnchor="middle" fontFamily="monospace" fontSize="8" fontWeight="700" fill="rgba(255,255,255,0.22)" letterSpacing="1.5">
            OPP. THIRD
          </text>

          {/* Heatmap cells — blurred layer */}
          {grid.map((row, r) =>
            row.map((val, c) => {
              if (val === 0) return null;
              const norm = val / maxD;
              const x = P + c * cellW;
              const y = P + r * cellH;
              const op = 0.04 + norm * 0.52;
              return (
                <rect
                  key={`blur-${r}-${c}`}
                  x={x}
                  y={y}
                  width={cellW}
                  height={cellH}
                  fill={colour}
                  opacity={op * 0.6}
                  filter="url(#pressCellBlur)"
                />
              );
            })
          )}

          {/* Heatmap cells — sharp overlay */}
          {grid.map((row, r) =>
            row.map((val, c) => {
              if (val === 0) return null;
              const norm = val / maxD;
              const x = P + c * cellW;
              const y = P + r * cellH;
              const op = 0.04 + norm * 0.52;
              return (
                <rect
                  key={`cell-${r}-${c}`}
                  x={x + 1.5}
                  y={y + 1.5}
                  width={cellW - 3}
                  height={cellH - 3}
                  rx="3"
                  fill={colour}
                  opacity={op}
                />
              );
            })
          )}

          {/* Average press line */}
          {total > 0 && (
            <>
              <line
                x1={plX} y1={P + 2} x2={plX} y2={P + fH - 2}
                stroke="rgba(255,255,255,0.35)" strokeWidth="1" strokeDasharray="3 2"
              />
              <rect x={plX - 19} y={P + fH - 17} width="38" height="15" rx="4" fill="rgba(0,0,0,0.7)" stroke="rgba(255,255,255,0.1)" strokeWidth="0.5" />
              <text x={plX} y={P + fH - 6.5} textAnchor="middle" fontFamily="monospace" fontSize="8.5" fontWeight="700" fill="rgba(255,255,255,0.75)">
                {avgX.toFixed(1)}
              </text>
            </>
          )}
        </svg>
        <p className="text-right pr-3.5 pb-1.5 font-mono font-semibold text-[8.5px] text-white/[0.28] tracking-wider">
          Attack →
        </p>
      </div>

      {/* Filter pills */}
      <div className="flex gap-1.5 px-4 pt-3 pb-1.5 flex-wrap">
        {PILLS.map((p) => (
          <button
            key={p.filter}
            onClick={() => setFilter(p.filter)}
            className={`inline-flex items-center gap-[5px] px-[11px] py-[5px] rounded-full text-[10px] font-semibold tracking-wider transition-all border ${
              filter === p.filter
                ? "bg-white/5 border-white/[0.08] text-white/75"
                : "bg-transparent border-white/5 text-white/40 hover:border-white/[0.08] hover:text-white/55"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Legend ── pb-12 reserves a 48px strip for Shareable share button + watermark. */}
      <div className="flex gap-2.5 items-center px-5 pt-2 pb-12 font-mono font-semibold text-[9px] text-white/[0.4]">
        <span>Cold</span>
        <div className="w-[60px] h-2 rounded-sm" style={{ background: `linear-gradient(90deg, ${colour}1A, ${colour})` }} />
        <span>Hot</span>
        <span className="ml-2 flex items-center gap-1.5">
          <svg width="14" height="2"><line x1="0" y1="1" x2="14" y2="1" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" strokeDasharray="2 1.5" /></svg>
          Avg press line
        </span>
      </div>
    </div>
  );
}
