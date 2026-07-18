"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import type { MatchPassNetwork, PassNetworkPlayer, PassNetworkConnection } from "@/types/match";

interface Props {
  passNetwork: MatchPassNetwork;
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
}

/* ── SVG constants ── */
const W = 360;
const H = 240;
const P = 12;
const FW = W - P * 2;
const FH = H - P * 2;

/* ── WS coord → SVG (landscape pitch, x: left=own goal, right=opponent) ── */
const mx = (wx: number) => P + (wx / 100) * FW;
const my = (wy: number) => P + ((100 - wy) / 100) * FH; // flip y

/* ── Pitch markings ── */
const L = "rgba(var(--fs-ink-rgb),0.04)";

function PitchLines() {
  return (
    <>
      <rect x={P} y={P} width={FW} height={FH} rx="3" fill="none" stroke={L} strokeWidth="0.6" />
      <line x1={P + FW / 2} y1={P} x2={P + FW / 2} y2={P + FH} stroke={L} strokeWidth="0.5" />
      <circle cx={P + FW / 2} cy={P + FH / 2} r={FH * 0.15} fill="none" stroke={L} strokeWidth="0.5" />
      <circle cx={P + FW / 2} cy={P + FH / 2} r="1.5" fill="rgba(var(--fs-ink-rgb),0.03)" />
      {/* Left box */}
      <rect x={P} y={P + (FH - FH * 0.62) / 2} width={FW * 0.16} height={FH * 0.62} fill="none" stroke={L} strokeWidth="0.4" />
      <rect x={P} y={P + (FH - FH * 0.28) / 2} width={FW * 0.055} height={FH * 0.28} fill="none" stroke={L} strokeWidth="0.4" />
      {/* Right box */}
      <rect x={P + FW - FW * 0.16} y={P + (FH - FH * 0.62) / 2} width={FW * 0.16} height={FH * 0.62} fill="none" stroke={L} strokeWidth="0.4" />
      <rect x={P + FW - FW * 0.055} y={P + (FH - FH * 0.28) / 2} width={FW * 0.055} height={FH * 0.28} fill="none" stroke={L} strokeWidth="0.4" />
    </>
  );
}

/* ── Single team pass network (stateful) ──
 *
 * Mirrors the team-page PassNetwork UX: filter pills ("All passes" / "Top
 * connections") and tap-to-focus highlighting. Each team's network manages
 * its own state so home and away toggle independently.
 *
 * Top-connections threshold is higher than the season variant (0.55 vs 0.4)
 * because a single match has fewer total passes — at the same fractional
 * threshold, too many connections would still survive. 0.55 isolates the
 * genuinely dominant partnerships.
 */
const MATCH_TOP_THRESHOLD = 0.55;

/* ── Label collision avoidance ──
 *
 * Ported from the backend's mplsoccer export (wc/exports/viz.py
 * _spread_labels) — same name-length-aware clustering + zigzag layout, just
 * operating on this SVG's own pixel space (mx/my output) instead of opta
 * metres, since that's what actually determines whether two labels overlap
 * on screen here.
 *
 * Two players with close average positions (e.g. both full-backs) get
 * unreadable overlapping labels if left on their own node. The trigger for
 * clustering is NOT raw node-to-node distance — labels are wide, short
 * rectangles pinned to a fixed row above/below their node, not circles, so
 * two nodes offset mostly vertically can sit fairly close together and
 * still land their labels on clearly separate rows. What actually matters
 * is whether the two labels' PROJECTED positions (where they'd render if
 * left alone) overlap as boxes. So: compute each player's natural label
 * spot first, then cluster only pairs whose natural boxes actually
 * intersect. Clustered labels get laid out in a horizontal zigzag
 * (alternating above/below the cluster's mean node position) with a thin
 * leader line back to their true (data-accurate) node position, same as
 * the backend's mplsoccer export (wc/exports/viz.py _spread_labels).
 */
const LABEL_CHAR_WIDTH = 4.6; // svg units per monospace char at fontSize 8.5 + letterSpacing 0.3
const LABEL_HEIGHT = 9; // approx rendered text block height, for the vertical overlap test
const LABEL_BUFFER_X = 1.5;
const LABEL_BUFFER_Y = 1;
const LABEL_STEP_X = 15;
const LABEL_STEP_Y = 9;
const LABEL_ABOVE_OFFSET = 3.5;
const LABEL_BELOW_OFFSET = 8;
const LABEL_ABOVE_THRESHOLD = P + 18;

interface LabelInput {
  id: string;
  cx: number;
  cy: number;
  r: number;
  name: string;
}
interface LabelResult {
  x: number;
  y: number;
  needsLeader: boolean;
}

function naturalLabelPos(p: LabelInput): { x: number; y: number } {
  const above = p.cy > LABEL_ABOVE_THRESHOLD;
  return { x: p.cx, y: above ? p.cy - p.r - LABEL_ABOVE_OFFSET : p.cy + p.r + LABEL_BELOW_OFFSET };
}

function computeLabelPositions(inputs: LabelInput[]): Map<string, LabelResult> {
  const natural = new Map(inputs.map((p) => [p.id, naturalLabelPos(p)]));

  const parent = new Map(inputs.map((p) => [p.id, p.id]));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root)!;
    let cur = id;
    while (parent.get(cur) !== root) {
      const next = parent.get(cur)!;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  for (let i = 0; i < inputs.length; i++) {
    for (let j = i + 1; j < inputs.length; j++) {
      const a = inputs[i], b = inputs[j];
      const na = natural.get(a.id)!, nb = natural.get(b.id)!;
      const halfWA = (a.name.length * LABEL_CHAR_WIDTH) / 2;
      const halfWB = (b.name.length * LABEL_CHAR_WIDTH) / 2;
      const overlapsX = Math.abs(na.x - nb.x) < halfWA + halfWB + LABEL_BUFFER_X;
      const overlapsY = Math.abs(na.y - nb.y) < LABEL_HEIGHT + LABEL_BUFFER_Y;
      if (overlapsX && overlapsY) union(a.id, b.id);
    }
  }

  const clusters = new Map<string, LabelInput[]>();
  for (const p of inputs) {
    const root = find(p.id);
    const members = clusters.get(root);
    if (members) members.push(p);
    else clusters.set(root, [p]);
  }

  const clampX = (v: number) => Math.min(W - P - 2, Math.max(P + 2, v));
  const clampY = (v: number) => Math.min(H - P - 2, Math.max(P + 2, v));

  const result = new Map<string, LabelResult>();
  for (const members of clusters.values()) {
    if (members.length === 1) {
      const p = members[0];
      const { x, y } = natural.get(p.id)!;
      result.set(p.id, { x, y, needsLeader: false });
      continue;
    }
    members.sort((a, b) => a.cx - b.cx);
    const cx = members.reduce((s, m) => s + m.cx, 0) / members.length;
    const cy = members.reduce((s, m) => s + m.cy, 0) / members.length;
    const k = members.length;
    members.forEach((p, i) => {
      const x = clampX(cx + (i - (k - 1) / 2) * LABEL_STEP_X);
      const y = clampY(cy + (i % 2 === 0 ? -LABEL_STEP_Y : LABEL_STEP_Y));
      result.set(p.id, { x, y, needsLeader: true });
    });
  }
  return result;
}

function TeamNetwork({
  players,
  connections,
  colour,
}: {
  players: PassNetworkPlayer[];
  connections: PassNetworkConnection[];
  colour: string;
}) {
  const [filter, setFilter] = useState<"all" | "top">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  const maxPasses = Math.max(...players.map((p) => p.passes), 1);
  const maxConn = Math.max(...connections.map((c) => c.count), 1);
  const getPlayer = (id: string) => players.find((p) => p.player_id === id);

  const labelPositions = useMemo(
    () =>
      computeLabelPositions(
        players.map((p) => {
          const norm = p.passes / maxPasses;
          return {
            id: p.player_id,
            cx: mx(p.avg_x),
            cy: my(p.avg_y),
            r: 3.5 + norm * 4.5,
            name: p.short_name || p.name.split(" ").pop() || "",
          };
        }),
      ),
    [players, maxPasses],
  );

  // Set of players connected to the selected one — for focus-mode dimming
  const connectedIds = new Set<string>();
  if (selectedId) {
    for (const c of connections) {
      if (c.from_id === selectedId) connectedIds.add(c.to_id);
      if (c.to_id === selectedId) connectedIds.add(c.from_id);
    }
  }

  const threshold = filter === "top" ? maxConn * MATCH_TOP_THRESHOLD : 0;
  const visibleConns = connections.filter((c) => c.count > threshold);

  const handlePlayerTap = (id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
    if (!hasInteracted) setHasInteracted(true);
  };

  const handleBackgroundTap = () => {
    if (selectedId) setSelectedId(null);
  };

  const pills: { label: string; value: "all" | "top" }[] = [
    { label: "All passes", value: "all" },
    { label: "Top connections", value: "top" },
  ];

  return (
    <div className="flex-1">
      <div className="rounded-[10px] overflow-hidden relative border border-text-primary/[0.04] bg-text-primary/[0.01]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full block"
          onClick={handleBackgroundTap}
        >
          <defs>
            <linearGradient id={`pnBg-${colour}`} x1="0" y1="0" x2="1" y2="0.3">
              <stop offset="0%" stopColor={colour} stopOpacity="0.012" />
              <stop offset="100%" stopColor={colour} stopOpacity="0.003" />
            </linearGradient>
            <filter id={`nGlow-${colour}`} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
            <filter id={`lGlow-${colour}`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.5" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <rect x="0" y="0" width={W} height={H} fill={`url(#pnBg-${colour})`} />
          <PitchLines />

          {/* Connection lines — visibility + dimming based on selected player */}
          {visibleConns.map((c) => {
            const from = getPlayer(c.from_id);
            const to = getPlayer(c.to_id);
            if (!from || !to) return null;
            const x1 = mx(from.avg_x), y1 = my(from.avg_y);
            const x2 = mx(to.avg_x), y2 = my(to.avg_y);
            const w = c.count / maxConn;
            const sw = 0.5 + w * 3;
            const baseOp = 0.08 + w * 0.42;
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
                filter={w > 0.7 ? `url(#lGlow-${colour})` : undefined}
                style={{ transition: "opacity 0.25s ease" }}
              />
            );
          })}

          {/* Player nodes */}
          {players.map((p) => {
            const cx = mx(p.avg_x), cy = my(p.avg_y);
            const norm = p.passes / maxPasses;
            const r = 3.5 + norm * 4.5;
            const label = labelPositions.get(p.player_id) ?? { x: cx, y: cy - r - 3.5, needsLeader: false };

            const isSelected = selectedId === p.player_id;
            const isConnected = connectedIds.has(p.player_id);
            const isDimmed = selectedId !== null && !isSelected && !isConnected;

            const nodeOp = isDimmed ? 0.18 : isSelected ? 0.95 : 0.65;
            const labelOp = isDimmed ? 0.2 : isSelected ? 0.95 : 0.72;
            const glowR = isSelected ? r + 8 : r + 4;
            const glowOp = isSelected ? 0.22 : isDimmed ? 0.02 : 0.06;

            return (
              <g key={p.player_id} style={{ cursor: "pointer" }}>
                <circle
                  cx={cx} cy={cy} r={glowR}
                  fill={colour}
                  opacity={glowOp}
                  filter={`url(#nGlow-${colour})`}
                  style={{ transition: "opacity 0.25s ease, r 0.25s ease" }}
                />
                <circle
                  cx={cx} cy={cy} r={r}
                  fill={colour}
                  opacity={nodeOp}
                  style={{ transition: "opacity 0.25s ease" }}
                />
                {/* Leader line — deliberately NOT team-coloured, same reasoning
                    as the mplsoccer export: in a dense cluster the pitch is
                    already covered in team-coloured connection lines, so a
                    same-colour leader would be untraceable back to its node.
                    White + dashed reads as "label pointer" regardless of how
                    busy the network underneath it is. */}
                {label.needsLeader && (
                  <>
                    <line
                      x1={cx} y1={cy} x2={label.x} y2={label.y}
                      stroke="rgba(255,255,255,0.5)"
                      strokeWidth="0.6"
                      strokeDasharray="1.5,1.5"
                      opacity={isDimmed ? 0.15 : 1}
                      style={{ transition: "opacity 0.25s ease" }}
                    />
                    <circle
                      cx={cx} cy={cy} r="1.2"
                      fill="rgba(255,255,255,0.85)"
                      opacity={isDimmed ? 0.15 : 1}
                      style={{ transition: "opacity 0.25s ease" }}
                    />
                  </>
                )}
                <text
                  x={label.x} y={label.y}
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="8.5"
                  fontWeight="700"
                  fill={`rgba(var(--fs-ink-rgb),${labelOp})`}
                  letterSpacing="0.3"
                  style={{ transition: "fill 0.25s ease" }}
                >
                  {p.short_name || p.name.split(" ").pop()}
                </text>
                {/* Touch-friendly hit target */}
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

        <p className="absolute bottom-1 right-2.5 z-[3] font-mono font-bold text-[8.5px] text-text-primary/40 tracking-wider">
          Attack &rarr;
        </p>
      </div>

      {/* Filter pills + focus hint */}
      <div className="flex items-center gap-1.5 pt-2 flex-wrap">
        {pills.map((p) => (
          <button
            key={p.value}
            onClick={() => setFilter(p.value)}
            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wider transition-all border ${
              filter === p.value
                ? "bg-text-primary/5 border-text-primary/[0.08] text-text-primary/75"
                : "bg-transparent border-text-primary/5 text-text-primary/40 hover:border-text-primary/[0.08] hover:text-text-primary/55"
            }`}
          >
            {p.label}
          </button>
        ))}
        <span
          className="ml-auto font-mono text-[8.5px] font-semibold uppercase tracking-[1.5px] text-text-primary/[0.4] transition-opacity duration-500"
          style={{ opacity: hasInteracted ? 0 : 1 }}
        >
          Tap a player to focus
        </span>
      </div>
    </div>
  );
}

export function MatchPassNetwork({
  passNetwork,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
}: Props) {
  // Guard: future fixtures or incomplete data
  if (!passNetwork.home?.players?.length || !passNetwork.away?.players?.length) return null;

  const homePasses = passNetwork.home.players.reduce((s, p) => s + p.passes, 0);
  const awayPasses = passNetwork.away.players.reduce((s, p) => s + p.passes, 0);

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      {/* Header */}
      <div className="px-5 pt-5 relative z-[1]">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35 mb-3">
          Pass Networks &middot; Match Analysis
        </p>
        <p className="text-[18px] font-extrabold tracking-tight mb-1">
          Passing Connections
        </p>
        <p className="text-[10px] text-text-primary/55 font-medium mb-4">
          Average positions &middot; Node size = pass volume &middot; Line width = pair frequency
        </p>
      </div>

      {/* Stacked networks: home on top, away below */}
      <div className="space-y-3 mx-2.5 relative z-[1]">
        {/* Home team */}
        <div>
          <div className="flex items-center gap-1.5 mb-1.5 px-1">
            {homeBadge ? (
              <Image src={homeBadge} alt={homeTeam} width={20} height={20} className="object-contain" unoptimized crossOrigin="anonymous" />
            ) : (
              <div className="w-2 h-2 rounded-full opacity-90" style={{ background: homeColour }} />
            )}
            <span className="text-[12px] font-extrabold" style={{ color: `${homeColour}E6` }}>
              {homeTeam}
            </span>
            <span className="font-mono text-[10px] font-bold text-text-primary/55 ml-1">{homePasses} passes</span>
          </div>
          <TeamNetwork
            players={passNetwork.home.players}
            connections={passNetwork.home.connections}
            colour={homeColour}
          />
        </div>

        {/* Away team */}
        <div>
          <div className="flex items-center gap-1.5 mb-1.5 px-1">
            {awayBadge ? (
              <Image src={awayBadge} alt={awayTeam} width={20} height={20} className="object-contain" unoptimized crossOrigin="anonymous" />
            ) : (
              <div className="w-2 h-2 rounded-full opacity-90" style={{ background: awayColour }} />
            )}
            <span className="text-[12px] font-extrabold" style={{ color: `${awayColour}E6` }}>
              {awayTeam}
            </span>
            <span className="font-mono text-[10px] font-bold text-text-primary/55 ml-1">{awayPasses} passes</span>
          </div>
          <TeamNetwork
            players={passNetwork.away.players}
            connections={passNetwork.away.connections}
            colour={awayColour}
          />
        </div>
      </div>

      {/* Legend ── pb-12 reserves a 48px strip below the legend for the
          Shareable share button / watermark, above the bottom accent line. */}
      <div className="px-5 pt-3 pb-12 relative z-[1] space-y-2">
        <p className="text-[9.5px] font-medium text-text-primary/55 leading-relaxed">
          Player positions averaged across all successful passes. Node size = passes attempted; line width = pair frequency.
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[9px] font-semibold text-text-primary/55">
          <div className="flex items-center gap-1.5">
            <svg width="20" height="10"><circle cx="5" cy="5" r="2" fill="rgba(var(--fs-ink-rgb),0.5)" /><circle cx="15" cy="5" r="4" fill="rgba(var(--fs-ink-rgb),0.5)" /></svg>
            Node = passes
          </div>
          <div className="flex items-center gap-1.5">
            <svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke="rgba(var(--fs-ink-rgb),0.55)" strokeWidth="3" strokeLinecap="round" /></svg>
            Frequent pair
          </div>
          <div className="flex items-center gap-1.5">
            <svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke="rgba(var(--fs-ink-rgb),0.3)" strokeWidth="0.8" /></svg>
            Rare pair
          </div>
        </div>
      </div>

      {/* Bottom accent */}
      <div className="h-[2px] bg-gradient-to-r from-transparent via-text-primary/[0.04] to-transparent" />
    </div>
  );
}
