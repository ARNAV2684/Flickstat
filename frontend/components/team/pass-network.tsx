"use client";

import { useState } from "react";

interface NetworkPlayer {
  player_id: string;
  name: string;
  short_name: string;
  avg_x: number;
  avg_y: number;
  passes: number;
}

interface Connection {
  from_id: string;
  to_id: string;
  count: number;
}

interface Props {
  players: NetworkPlayer[];
  connections: Connection[];
  teamName: string;
  teamColour: string | null;
  /** Header competition + season line. Defaults to EPL; WC passes "World Cup 2026". */
  competitionLabel?: string;
}

export function PassNetwork({
  players,
  connections,
  teamName,
  teamColour,
  competitionLabel = "2025/26 · Premier League",
}: Props) {
  const colour = teamColour ?? "#DA291C";
  const [filter, setFilter] = useState<"all" | "top">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  const W = 360, H = 240, P = 10;
  const fW = W - P * 2, fH = H - P * 2;

  // Set of player ids connected to the selected player (for focus mode)
  const connectedIds = new Set<string>();
  if (selectedId) {
    for (const c of connections) {
      if (c.from_id === selectedId) connectedIds.add(c.to_id);
      if (c.to_id === selectedId) connectedIds.add(c.from_id);
    }
  }

  const handlePlayerTap = (id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
    if (!hasInteracted) setHasInteracted(true);
  };

  const handleBackgroundTap = () => {
    if (selectedId) setSelectedId(null);
  };

  // Map WhoScored coords to SVG landscape pitch
  // x: 0=own goal → 100=opp goal → maps to left→right
  // y: 0=right side → 100=left side → flip for display
  const mx = (wx: number) => P + (wx / 100) * fW;
  const my = (wy: number) => P + ((100 - wy) / 100) * fH;

  const maxPasses = Math.max(...players.map((p) => p.passes), 1);
  const maxConn = Math.max(...connections.map((c) => c.count), 1);

  // Filter connections: "top" = only top 50% by count
  const threshold = filter === "top" ? maxConn * 0.4 : 0;
  const visibleConns = connections.filter((c) => c.count > threshold);

  const totalPasses = players.reduce((s, p) => s + p.passes, 0);
  const accuracy = totalPasses > 0 ? Math.round((totalPasses / (totalPasses * 1.15)) * 100) : 0; // approximation

  const getPlayer = (id: string) => players.find((p) => p.player_id === id);

  const pills: { label: string; value: "all" | "top" }[] = [
    { label: "All passes", value: "all" },
    { label: "Top connections", value: "top" },
  ];

  // Pitch lines SVG
  const L = "rgba(255,255,255,0.04)";

  return (
    <div className="bg-[#0a0a0f] rounded-2xl border border-white/[0.04] overflow-hidden relative">
      <div
        className="absolute -top-[60px] -right-[40px] w-[200px] h-[200px] rounded-full pointer-events-none"
        style={{ background: `radial-gradient(circle, ${colour}0A 0%, transparent 70%)` }}
      />
      <div
        className="absolute bottom-0 left-0 right-0 h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${colour}33, transparent)` }}
      />

      <div className="relative z-[1] px-5 pt-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35 mb-3.5">
          Pass Network · {competitionLabel}
        </p>
        <div className="flex justify-between items-start mb-1">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight leading-tight">
              {teamName.split(" ")[0]}
              {teamName.split(" ").length > 1 && (
                <>
                  <br />
                  {teamName.split(" ").slice(1).join(" ")}
                </>
              )}
            </h2>
            <p className="text-[10px] text-white/45 font-medium mt-0.5">
              Season average positions · All matches
            </p>
          </div>
          <div className="flex gap-3.5 pt-0.5">
            <div className="text-center">
              <p className="font-mono font-extrabold text-base">{(totalPasses / 1000).toFixed(1)}k</p>
              <p className="text-[8px] text-white/40 font-semibold uppercase tracking-wider mt-0.5">Passes</p>
            </div>
          </div>
        </div>
      </div>

      <div className="w-[50px] h-px ml-5 mb-3.5" style={{ background: `linear-gradient(90deg, ${colour}30, transparent)` }} />

      <div className="mx-2.5 rounded-xl overflow-hidden relative bg-white/[0.015] border border-white/[0.04]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full block relative z-[2]"
          onClick={handleBackgroundTap}
        >
          <defs>
            <linearGradient id="passNetBg" x1="0" y1="0" x2="1" y2="0.3">
              <stop offset="0%" stopColor={colour} stopOpacity="0.012" />
              <stop offset="100%" stopColor={colour} stopOpacity="0.003" />
            </linearGradient>
            <filter id="nodeGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
            <filter id="lineGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.5" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <rect x="0" y="0" width={W} height={H} fill="url(#passNetBg)" />
          {/* Pitch boundary */}
          <rect x={P} y={P} width={fW} height={fH} rx="3" fill="none" stroke={L} strokeWidth="0.6" />
          {/* Centre line */}
          <line x1={P + fW / 2} y1={P} x2={P + fW / 2} y2={P + fH} stroke={L} strokeWidth="0.5" />
          {/* Centre circle */}
          <circle cx={P + fW / 2} cy={P + fH / 2} r={fH * 0.15} fill="none" stroke={L} strokeWidth="0.5" />
          <circle cx={P + fW / 2} cy={P + fH / 2} r="1.5" fill="rgba(255,255,255,0.03)" />
          {/* Left box */}
          <rect x={P} y={P + (fH - fH * 0.62) / 2} width={fW * 0.16} height={fH * 0.62} fill="none" stroke={L} strokeWidth="0.4" />
          <rect x={P} y={P + (fH - fH * 0.28) / 2} width={fW * 0.055} height={fH * 0.28} fill="none" stroke={L} strokeWidth="0.4" />
          {/* Right box */}
          <rect x={P + fW - fW * 0.16} y={P + (fH - fH * 0.62) / 2} width={fW * 0.16} height={fH * 0.62} fill="none" stroke={L} strokeWidth="0.4" />
          <rect x={P + fW - fW * 0.055} y={P + (fH - fH * 0.28) / 2} width={fW * 0.055} height={fH * 0.28} fill="none" stroke={L} strokeWidth="0.4" />

          {/* Connection lines */}
          {visibleConns.map((c) => {
            const from = getPlayer(c.from_id);
            const to = getPlayer(c.to_id);
            if (!from || !to) return null;
            const x1 = mx(from.avg_x), y1 = my(from.avg_y);
            const x2 = mx(to.avg_x), y2 = my(to.avg_y);
            const w = c.count / maxConn; // 0→1
            const sw = 0.5 + w * 3.5;
            const baseOp = 0.08 + w * 0.45;
            const isRelevant =
              !selectedId || c.from_id === selectedId || c.to_id === selectedId;
            const op = selectedId
              ? isRelevant
                ? Math.min(0.85, baseOp + 0.25)
                : 0
              : baseOp;
            return (
              <line
                key={`${c.from_id}-${c.to_id}`}
                x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={colour}
                strokeWidth={sw}
                opacity={op}
                strokeLinecap="round"
                filter={w > 0.7 ? "url(#lineGlow)" : undefined}
                style={{ transition: "opacity 0.25s ease" }}
              />
            );
          })}

          {/* Player nodes */}
          {players.map((p) => {
            const cx = mx(p.avg_x), cy = my(p.avg_y);
            const norm = p.passes / maxPasses;
            const r = 4 + norm * 5;
            const labelAbove = cy > P + 20;
            const labelY = labelAbove ? cy - r - 4 : cy + r + 9;

            const isSelected = selectedId === p.player_id;
            const isConnected = connectedIds.has(p.player_id);
            const isDimmed = selectedId !== null && !isSelected && !isConnected;

            const nodeOp = isDimmed ? 0.18 : isSelected ? 0.95 : 0.7;
            const labelOp = isDimmed ? 0.2 : isSelected ? 0.95 : 0.72;
            const glowR = isSelected ? r + 9 : r + 5;
            const glowOp = isSelected ? 0.22 : isDimmed ? 0.02 : 0.06;

            return (
              <g key={p.player_id} style={{ cursor: "pointer" }}>
                <circle
                  cx={cx} cy={cy} r={glowR}
                  fill={colour}
                  opacity={glowOp}
                  filter="url(#nodeGlow)"
                  style={{ transition: "opacity 0.25s ease, r 0.25s ease" }}
                />
                <circle
                  cx={cx} cy={cy} r={r}
                  fill={colour}
                  opacity={nodeOp}
                  style={{ transition: "opacity 0.25s ease" }}
                />
                <text
                  x={cx} y={labelY}
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="8.5"
                  fontWeight="700"
                  fill={`rgba(255,255,255,${labelOp})`}
                  letterSpacing="0.3"
                  style={{ transition: "fill 0.25s ease" }}
                >
                  {p.short_name || p.name.split(" ").pop()}
                </text>
                {/* Invisible touch-friendly hit target */}
                <circle
                  cx={cx} cy={cy} r="14"
                  fill="transparent"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePlayerTap(p.player_id);
                  }}
                />
              </g>
            );
          })}
        </svg>

        <p className="absolute bottom-1.5 right-3 z-[3] font-mono font-semibold text-[8.5px] text-white/[0.28] tracking-wider">
          Attack →
        </p>
      </div>

      <div className="flex items-center gap-1.5 px-3.5 pt-3 pb-1.5 flex-wrap relative z-[1]">
        {pills.map((p) => (
          <button
            key={p.value}
            onClick={() => setFilter(p.value)}
            className={`px-2.5 py-1.5 rounded-full text-[10px] font-semibold tracking-wider transition-all border ${
              filter === p.value
                ? "bg-white/5 border-white/[0.08] text-white/75"
                : "bg-transparent border-white/5 text-white/40 hover:border-white/[0.08] hover:text-white/55"
            }`}
          >
            {p.label}
          </button>
        ))}
        <span
          className="ml-auto font-mono text-[8.5px] font-semibold uppercase tracking-[1.5px] text-white/[0.4] transition-opacity duration-500"
          style={{ opacity: hasInteracted ? 0 : 1 }}
        >
          Tap a player to focus
        </span>
      </div>

      {/* Legend row ── pb-12 reserves a 48px strip for Shareable share button + watermark. */}
      <div className="flex gap-3.5 items-center px-5 pt-1.5 pb-12 font-mono font-semibold text-[9px] text-white/[0.4]">
        <div className="flex items-center gap-1.5">
          <svg width="20" height="6"><line x1="0" y1="3" x2="20" y2="3" stroke={colour} strokeWidth="2.5" opacity="0.7" /></svg>
          Frequent
        </div>
        <div className="flex items-center gap-1.5">
          <svg width="20" height="6"><line x1="0" y1="3" x2="20" y2="3" stroke={colour} strokeWidth="0.8" opacity="0.35" /></svg>
          Infrequent
        </div>
        <div className="flex items-center gap-1.5">
          <svg width="11" height="11"><circle cx="5.5" cy="5.5" r="4.5" fill={colour} opacity="0.45" /></svg>
          More passes
        </div>
        <div className="flex items-center gap-1.5">
          <svg width="11" height="11"><circle cx="5.5" cy="5.5" r="2.2" fill={colour} opacity="0.45" /></svg>
          Fewer
        </div>
      </div>
    </div>
  );
}
