"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import type { MatchPassNetwork, PassNetworkPlayer, PassNetworkConnection } from "@/types/match";
import { lightenIfVisible } from "@/lib/utils/match-colors";

interface Props {
  passNetwork: MatchPassNetwork;
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
  /** Optional — when both are present the eyebrow reads "Home 2–1 Away". */
  homeScore?: number | null;
  awayScore?: number | null;
}

/* ── Pitch geometry (SVG viewBox units) ──
 * Landscape pitch, own goal on the left, attacking right. The HTML overlay
 * (player labels) is positioned in percentages of the same box, so the
 * container keeps the viewBox aspect ratio exactly.
 */
const VB_W = 680;
const VB_H = 443;
const PX0 = 4;
const PY0 = 4;
const PW = 672;
const PH = 435.2;
const px = (wx: number) => PX0 + (wx / 100) * PW;
const py = (wy: number) => PY0 + ((100 - wy) / 100) * PH; // WhoScored y is flipped

/** Card width below which the layout switches to its phone variant. */
const NARROW_PX = 560;

/* ── Data shaping ──
 * The RPC returns DIRECTED connections (from_id → to_id). The card shows
 * undirected pairs, keeping both directions so the side panel can say who
 * gives more. `a` is always the bigger giver, so the team-colour half of the
 * split bar is the left player's share.
 */
interface Pair {
  key: string;
  a: string;
  b: string;
  ab: number; // passes a → b
  ba: number; // passes b → a
  w: number; // ab + ba
}

function buildPairs(connections: PassNetworkConnection[], ids: Set<string>): Pair[] {
  const map = new Map<string, Pair>();
  for (const c of connections) {
    if (!ids.has(c.from_id) || !ids.has(c.to_id) || c.from_id === c.to_id) continue;
    const [lo, hi] = c.from_id < c.to_id ? [c.from_id, c.to_id] : [c.to_id, c.from_id];
    const key = `${lo}|${hi}`;
    const p = map.get(key) ?? { key, a: lo, b: hi, ab: 0, ba: 0, w: 0 };
    if (c.from_id === lo) p.ab += c.count;
    else p.ba += c.count;
    p.w += c.count;
    map.set(key, p);
  }
  return [...map.values()].map((p) =>
    p.ba > p.ab ? { ...p, a: p.b, b: p.a, ab: p.ba, ba: p.ab } : p,
  );
}

/** "All" plus two thresholds scaled to this team's busiest pair. */
function minThresholds(maxPair: number): number[] {
  const t1 = Math.max(2, Math.round(maxPair * 0.25));
  const t2 = Math.max(t1 + 1, Math.round(maxPair * 0.5));
  return [0, t1, t2];
}

/**
 * True for white/grey/black team colours. After lightenIfVisible these land
 * on a mid grey, which would match the neutral "right → left" half of the
 * pair bars — so those teams get a dimmer neutral for that half.
 */
function isGreyish(hex: string): boolean {
  const h = hex.replace(/^#/, "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return Math.max(r, g, b) - Math.min(r, g, b) < 32;
}

const displayName = (p: PassNetworkPlayer) => p.short_name || p.name.split(" ").pop() || p.name;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/* ── Label collision avoidance ──
 *
 * Greedy candidate placement. Busiest players are placed first (their
 * labels matter most). Each label tries the four slots touching its node
 * (below, above, right, left), then rings of positions further out, and
 * takes the first spot that overlaps neither an already-placed label nor
 * another player's node. Ring positions get a dashed leader line back to the
 * true (data-accurate) node, same idea as the backend's mplsoccer export
 * (wc/exports/viz.py _spread_labels).
 *
 * Labels are HTML (fixed pixel size), so box sizes are converted into
 * viewBox units using the pitch's rendered width.
 */
interface LabelInput {
  id: string;
  cx: number;
  cy: number;
  r: number;
  name: string;
  weight: number;
}
interface LabelResult {
  x: number; // centre x
  y: number; // top y
  w: number;
  h: number;
  needsLeader: boolean;
}
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function computeLabelPositions(
  inputs: LabelInput[],
  charW: number,
  lineH: number,
): Map<string, LabelResult> {
  const gap = lineH * 0.2;
  const pad = charW * 0.4;
  const placed: Box[] = [];
  const result = new Map<string, LabelResult>();

  const toBox = (x: number, y: number, w: number): Box => ({ x0: x - w / 2, y0: y, x1: x + w / 2, y1: y + lineH });
  const hitsBox = (b: Box) =>
    placed.some((o) => b.x0 < o.x1 + pad && b.x1 > o.x0 - pad && b.y0 < o.y1 && b.y1 > o.y0);
  const hitsNode = (b: Box, selfId: string) =>
    inputs.some((n) => {
      if (n.id === selfId) return false;
      const nx = Math.min(Math.max(n.cx, b.x0), b.x1);
      const ny = Math.min(Math.max(n.cy, b.y0), b.y1);
      return (n.cx - nx) ** 2 + (n.cy - ny) ** 2 < (n.r + 1) ** 2;
    });
  const clamp = (x: number, y: number, w: number) => ({
    x: Math.min(PX0 + PW - w / 2, Math.max(PX0 + w / 2, x)),
    y: Math.min(PY0 + PH - lineH, Math.max(PY0, y)),
  });

  for (const p of [...inputs].sort((a, b) => b.weight - a.weight)) {
    const w = p.name.length * charW + pad;
    const adjacent = [
      { x: p.cx, y: p.cy + p.r + gap },
      { x: p.cx, y: p.cy - p.r - gap - lineH },
      { x: p.cx + p.r + gap + w / 2, y: p.cy - lineH / 2 },
      { x: p.cx - p.r - gap - w / 2, y: p.cy - lineH / 2 },
    ].map((c) => ({ ...clamp(c.x, c.y, w), leader: false }));
    const ring: { x: number; y: number; leader: boolean }[] = [];
    for (const d of [1.4, 2.2, 3.1]) {
      for (const deg of [90, 270, 45, 135, 315, 225, 0, 180]) {
        const a = (deg * Math.PI) / 180;
        const dist = p.r + gap + d * lineH;
        const cx = p.cx + Math.cos(a) * (dist + w / 4);
        const cy = p.cy + Math.sin(a) * dist;
        ring.push({ ...clamp(cx, cy - lineH / 2, w), leader: true });
      }
    }
    const candidates = [...adjacent, ...ring];
    const pick =
      candidates.find((c) => !hitsBox(toBox(c.x, c.y, w)) && !hitsNode(toBox(c.x, c.y, w), p.id)) ??
      candidates.find((c) => !hitsBox(toBox(c.x, c.y, w))) ??
      adjacent[0];
    placed.push(toBox(pick.x, pick.y, w));
    result.set(p.id, { x: pick.x, y: pick.y, w, h: lineH, needsLeader: pick.leader });
  }
  return result;
}

/* ── Width observer (card → narrow layout, pitch → label sizing) ── */
function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/* ── Pitch markings ── */
function PitchLines() {
  return (
    <g fill="none" stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth="1.2" pointerEvents="none">
      <rect x={PX0} y={PY0} width={PW} height={PH} rx="2" />
      <line x1={VB_W / 2} y1={PY0} x2={VB_W / 2} y2={PY0 + PH} />
      <circle cx={VB_W / 2} cy={PY0 + PH / 2} r="58.6" />
      <rect x={PX0} y="92.6" width="105.6" height="258" />
      <rect x={PX0} y="163" width="35.2" height="117.2" />
      <rect x="570.4" y="92.6" width="105.6" height="258" />
      <rect x="640.8" y="163" width="35.2" height="117.2" />
    </g>
  );
}

function TeamCrest({ badge, name, colour }: { badge: string | null; name: string; colour: string }) {
  return badge ? (
    <Image
      src={badge}
      alt={name}
      width={20}
      height={20}
      className="w-5 h-5 object-contain shrink-0"
      unoptimized
      crossOrigin="anonymous"
    />
  ) : (
    <span className="w-5 h-5 rounded-full shrink-0 ring-1 ring-text-primary/10" style={{ background: colour }} />
  );
}

/* ══════════════════════════════════════════════════════════════════════ */

export function MatchPassNetwork(props: Props) {
  const { passNetwork } = props;
  // Guard: future fixtures or incomplete data
  if (!passNetwork.home?.players?.length || !passNetwork.away?.players?.length) return null;
  return <PassNetworkCard {...props} />;
}

function PassNetworkCard({
  passNetwork,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
  homeScore,
  awayScore,
}: Props) {
  const [cardRef, cardWidth] = useElementWidth<HTMLDivElement>();
  const [pitchRef, pitchWidth] = useElementWidth<HTMLDivElement>();
  const narrow = cardWidth > 0 && cardWidth < NARROW_PX;

  const [side, setSide] = useState<"home" | "away">("home");
  const [minIdx, setMinIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [edgeKey, setEdgeKey] = useState<string | null>(null);

  const teams = {
    home: { name: homeTeam, badge: homeBadge, colour: lightenIfVisible(homeColour), data: passNetwork.home },
    away: { name: awayTeam, badge: awayBadge, colour: lightenIfVisible(awayColour), data: passNetwork.away },
  };
  const team = teams[side];
  const colour = team.colour;
  const reverseBar = isGreyish(colour) ? "bg-text-primary/20" : "bg-text-primary/55";

  /* ── Per-team derived data ── */
  const { players, byId, pairs, maxPasses, maxPair, totalPasses, received } = useMemo(() => {
    const players = team.data.players;
    const byId = new Map(players.map((p) => [p.player_id, p]));
    const pairs = buildPairs(team.data.connections, new Set(byId.keys()));
    const received = new Map<string, number>();
    for (const p of pairs) {
      received.set(p.b, (received.get(p.b) ?? 0) + p.ab);
      received.set(p.a, (received.get(p.a) ?? 0) + p.ba);
    }
    return {
      players,
      byId,
      pairs,
      maxPasses: Math.max(...players.map((p) => p.passes), 1),
      maxPair: Math.max(...pairs.map((p) => p.w), 1),
      totalPasses: players.reduce((s, p) => s + p.passes, 0),
      received,
    };
  }, [team.data]);

  const thresholds = minThresholds(maxPair);
  const minPasses = thresholds[minIdx];
  const shown = pairs.filter((p) => p.w >= minPasses);

  const focus = hovered ?? selected;
  const partnerIds = new Set<string>();
  if (focus) {
    for (const p of shown) {
      if (p.a === focus) partnerIds.add(p.b);
      if (p.b === focus) partnerIds.add(p.a);
    }
  }
  const activeEdge = edgeKey ? pairs.find((p) => p.key === edgeKey) ?? null : null;

  /* ── Node geometry + labels ── */
  const radiusScale = narrow ? 1.35 : 1;
  const nodeR = (p: PassNetworkPlayer) => (8 + (p.passes / maxPasses) * 10) * radiusScale;
  const labelPx = narrow ? 10 : 11;
  const vbPerPx = VB_W / (pitchWidth || 600);
  const labelPositions = useMemo(
    () =>
      computeLabelPositions(
        players.map((p) => ({
          id: p.player_id,
          cx: px(p.avg_x),
          cy: py(p.avg_y),
          r: (8 + (p.passes / maxPasses) * 10) * radiusScale,
          name: displayName(p),
          weight: p.passes,
        })),
        labelPx * 0.56 * vbPerPx,
        labelPx * 1.15 * vbPerPx,
      ),
    [players, maxPasses, radiusScale, labelPx, vbPerPx],
  );

  /* ── Interactions ── */
  const resetFocus = () => {
    setSelected(null);
    setHovered(null);
    setEdgeKey(null);
  };
  const pickTeam = (s: "home" | "away") => {
    setSide(s);
    resetFocus();
  };
  const pickPlayer = (id: string) => {
    setSelected((prev) => (prev === id ? null : id));
    setEdgeKey(null);
  };
  const pickPair = (key: string) => {
    setEdgeKey((prev) => (prev === key ? null : key));
    setSelected(null);
  };

  /* ── Side panel data ── */
  const topPairs = [...shown].sort((a, b) => b.w - a.w).slice(0, 8);
  const topMax = topPairs[0]?.w ?? 1;
  const selectedPlayer = selected ? byId.get(selected) ?? null : null;
  const partners = selectedPlayer
    ? pairs
        .filter((p) => p.a === selectedPlayer.player_id || p.b === selectedPlayer.player_id)
        .map((p) => {
          const isA = p.a === selectedPlayer.player_id;
          return { id: isA ? p.b : p.a, to: isA ? p.ab : p.ba, from: isA ? p.ba : p.ab, w: p.w };
        })
        .sort((a, b) => b.w - a.w)
        .slice(0, 5)
    : [];

  const hasScore = homeScore != null && awayScore != null;

  return (
    <div
      ref={cardRef}
      className="@container rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] shadow-[inset_0_1px_0_rgba(var(--fs-ink-rgb),0.05)] overflow-hidden"
    >
      {/* ── Header ── */}
      <div className="px-[18px] pt-[18px] pb-3.5 flex items-start gap-4 border-b border-text-primary/5">
        <div className="flex flex-col gap-[5px] min-w-0 flex-1">
          <span className="font-mono text-[11px] uppercase tracking-[2px] text-text-primary/35 truncate">
            {hasScore ? `${homeTeam} ${homeScore}–${awayScore} ${awayTeam}` : "Pass Networks · Match Analysis"}
          </span>
          <span className="text-[18px] font-extrabold leading-[1.1] text-text-primary/90">Passing Connections</span>
          <span className="text-[12px] leading-[1.3] text-text-primary/40">
            Average positions · lines show passes between each pair
          </span>
        </div>
        <div className="hidden @min-[560px]:flex gap-4 items-start">
          <HeaderStat value={totalPasses} label="Team passes" />
          <HeaderStat value={shown.length} label="Pairs shown" colour={colour} />
        </div>
      </div>

      {/* ── Controls ── */}
      <div className="px-[18px] py-3 flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-b border-text-primary/5">
        <div className="grid grid-cols-2 p-[3px] rounded-[10px] bg-text-primary/[0.04] dark:bg-black/30 border border-text-primary/[0.06] w-full @min-[560px]:w-auto">
          {(["home", "away"] as const).map((s) => {
            const t = teams[s];
            const on = side === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => pickTeam(s)}
                aria-pressed={on}
                className={`flex items-center justify-center gap-[7px] px-3.5 py-2 rounded-lg min-w-0 transition-colors duration-300 ${
                  on ? "bg-text-primary/[0.09] text-text-primary" : "text-text-primary/50 hover:text-text-primary/70"
                }`}
              >
                <TeamCrest badge={t.badge} name={t.name} colour={t.colour} />
                <span className="text-[12px] font-bold truncate">{t.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[1.5px] text-text-primary/35 whitespace-nowrap">
            Min passes
          </span>
          <div className="flex p-[3px] rounded-full bg-text-primary/[0.04] dark:bg-black/35 border border-text-primary/[0.08]">
            {thresholds.map((t, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setMinIdx(i);
                  setEdgeKey(null);
                }}
                aria-pressed={minIdx === i}
                className={`px-3 py-[7px] rounded-full text-[12px] font-semibold leading-none whitespace-nowrap transition-colors duration-300 ${
                  minIdx === i ? "bg-text-primary/10 text-text-primary" : "text-text-primary/45 hover:text-text-primary/65"
                }`}
              >
                {i === 0 ? "All" : `${t}+`}
              </button>
            ))}
          </div>
        </div>

        <span className="ml-auto font-mono text-[11px] uppercase tracking-[1.2px] text-text-primary/30 whitespace-nowrap">
          Tap a player or a pair
        </span>
      </div>

      {/* ── Body: pitch + side panel ── */}
      <div className="px-[18px] pt-3.5 pb-[18px] flex flex-wrap gap-4">
        <div className="flex-[1_1_460px] min-w-0 flex flex-col gap-2">
          <div
            ref={pitchRef}
            className="relative aspect-[680/443] rounded-[10px] overflow-hidden border border-text-primary/[0.06] [--pn-pitch:var(--fs-bg-card)] dark:[--pn-pitch:var(--color-greys-950)] bg-[var(--pn-pitch)]"
          >
            <svg
              viewBox={`0 0 ${VB_W} ${VB_H}`}
              className="absolute inset-0 w-full h-full block"
              onClick={() => {
                setSelected(null);
                setEdgeKey(null);
              }}
            >
              <PitchLines />

              {/* Pair lines */}
              {shown.map((p) => {
                const a = byId.get(p.a)!;
                const b = byId.get(p.b)!;
                let op = 0.18 + (0.55 * p.w) / maxPair;
                let stroke = colour;
                if (focus) op = p.a === focus || p.b === focus ? 0.95 : 0.04;
                else if (activeEdge) {
                  const on = p.key === activeEdge.key;
                  op = on ? 1 : 0.06;
                  if (on) stroke = "rgba(var(--fs-ink-rgb),1)";
                }
                return (
                  <line
                    key={p.key}
                    x1={px(a.avg_x)}
                    y1={py(a.avg_y)}
                    x2={px(b.avg_x)}
                    y2={py(b.avg_y)}
                    strokeWidth={1 + (p.w / maxPair) * 8}
                    strokeLinecap="round"
                    pointerEvents="none"
                    style={{ stroke, strokeOpacity: op, transition: "stroke-opacity 300ms ease" }}
                  />
                );
              })}

              {/* Leader lines for spread labels — neutral, dashed, so they read
                  as "label pointer" over a busy team-coloured network. */}
              {players.map((p) => {
                const l = labelPositions.get(p.player_id);
                if (!l?.needsLeader) return null;
                const dim = isDimmed(p.player_id);
                const cx = px(p.avg_x);
                const cy = py(p.avg_y);
                return (
                  <line
                    key={`ld-${p.player_id}`}
                    x1={cx}
                    y1={cy}
                    x2={Math.min(Math.max(cx, l.x - l.w / 2), l.x + l.w / 2)}
                    y2={Math.min(Math.max(cy, l.y), l.y + l.h)}
                    strokeWidth="1"
                    strokeDasharray="2.5 2.5"
                    pointerEvents="none"
                    style={{ stroke: "rgba(var(--fs-ink-rgb),0.45)", opacity: dim ? 0.2 : 1, transition: "opacity 300ms ease" }}
                  />
                );
              })}

              {/* Player nodes */}
              {players.map((p) => {
                const cx = px(p.avg_x);
                const cy = py(p.avg_y);
                const r = nodeR(p);
                const lit = isLit(p.player_id);
                return (
                  <g
                    key={p.player_id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${p.name}, ${p.passes} passes`}
                    aria-pressed={selected === p.player_id}
                    className="cursor-pointer outline-none"
                    style={{ opacity: isDimmed(p.player_id) ? 0.25 : 1, transition: "opacity 300ms ease" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      pickPlayer(p.player_id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        pickPlayer(p.player_id);
                      }
                    }}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(p.player_id)}
                    onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(null)}
                  >
                    <circle cx={cx} cy={cy} r={Math.max(r, 16)} fill="transparent" />
                    {/* Opaque base so lines don't show through the tinted fill */}
                    <circle cx={cx} cy={cy} r={r} style={{ fill: "var(--pn-pitch)" }} />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={colour}
                      fillOpacity={lit ? 1 : 0.5}
                      strokeWidth={lit ? 2 : 1.5}
                      style={{
                        stroke: lit ? "rgba(var(--fs-ink-rgb),1)" : "var(--pn-pitch)",
                        transition: "fill-opacity 300ms ease",
                      }}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Player name labels (HTML so they stay a fixed, legible size) */}
            {players.map((p) => {
              const l = labelPositions.get(p.player_id);
              if (!l) return null;
              const isFocus = focus === p.player_id;
              return (
                <span
                  key={`lb-${p.player_id}`}
                  className={`absolute -translate-x-1/2 font-semibold leading-[1.15] whitespace-nowrap pointer-events-none [text-shadow:0_0_3px_var(--pn-pitch),0_0_3px_var(--pn-pitch),0_0_2px_var(--pn-pitch)] transition-opacity duration-300 ${
                    isFocus ? "text-text-primary" : "text-text-primary/80"
                  }`}
                  style={{
                    left: `${(l.x / VB_W) * 100}%`,
                    top: `${(l.y / VB_H) * 100}%`,
                    fontSize: labelPx,
                    opacity: isDimmed(p.player_id) ? 0.25 : 1,
                  }}
                >
                  {displayName(p)}
                </span>
              );
            })}

            <span className="absolute right-2.5 bottom-2 font-mono text-[11px] uppercase tracking-[1.2px] text-text-primary/25 pointer-events-none whitespace-nowrap">
              Attack &#9656;
            </span>
          </div>

          <div className="flex items-center gap-x-3.5 gap-y-1.5 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="w-[18px] h-1 rounded-sm" style={{ background: colour }} />
              <span className="text-[12px] font-medium text-text-primary/50 whitespace-nowrap">Thicker = more passes</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full" style={{ background: colour }} />
              <span className="text-[12px] font-medium text-text-primary/50 whitespace-nowrap">
                Bigger = more passes made
              </span>
            </div>
          </div>
        </div>

        {/* ── Side panel ── */}
        <div className="flex-[1_1_280px] min-w-0 self-start rounded-[10px] bg-text-primary/[0.02] border border-text-primary/5 p-3.5 flex flex-col gap-3.5">
          {selectedPlayer ? (
            <div className="flex flex-col gap-3.5">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="flex items-center gap-1.5 self-start text-text-primary/40 hover:text-text-primary/65 transition-colors"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m15 18-6-6 6-6" />
                </svg>
                <span className="font-mono text-[11px] uppercase tracking-[2px]">All pairs</span>
              </button>

              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-[34px] h-[34px] rounded-full shrink-0 flex items-center justify-center font-mono font-black text-[12px] text-white"
                  style={{ background: colour }}
                >
                  {initials(selectedPlayer.name)}
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="text-[16px] font-extrabold leading-none text-text-primary truncate">
                    {selectedPlayer.name}
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-[1px] text-text-primary/40">
                    {Math.round((selectedPlayer.passes / Math.max(totalPasses, 1)) * 100)}% of team passes
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <PanelStat label="Passes" value={selectedPlayer.passes} />
                <PanelStat label="Received" value={received.get(selectedPlayer.player_id) ?? 0} />
              </div>

              <div className="flex flex-col gap-0.5">
                <div className="grid grid-cols-[minmax(0,1fr)_40px_40px] gap-2 px-2 pb-1.5 font-mono text-[11px] uppercase tracking-[1.2px] text-text-primary/30">
                  <span>Top partners</span>
                  <span className="text-right">To</span>
                  <span className="text-right">From</span>
                </div>
                {partners.length === 0 && (
                  <p className="px-2 text-[12px] text-text-primary/40">No regular passing partners.</p>
                )}
                {partners.map((q) => {
                  const partner = byId.get(q.id);
                  if (!partner) return null;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setSelected(q.id)}
                      className="grid grid-cols-[minmax(0,1fr)_40px_40px] gap-2 items-center p-2 rounded-md text-left hover:bg-text-primary/[0.04] transition-colors"
                    >
                      <span className="text-[12px] font-semibold text-text-primary/85 truncate">{displayName(partner)}</span>
                      <span className="font-mono text-[12px] font-extrabold text-text-primary text-right">{q.to}</span>
                      <span className="font-mono text-[12px] text-text-primary/50 text-right">{q.from}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[11px] uppercase tracking-[1.5px] text-text-primary/35">
                Strongest pairs · who gives more
              </span>
              <div className="flex items-center gap-2.5 pt-1 pb-2 text-[12px] text-text-primary/40">
                <span className="flex items-center gap-[5px] whitespace-nowrap">
                  <span className="w-3 h-1 rounded-sm" style={{ background: colour }} />
                  left → right
                </span>
                <span className="flex items-center gap-[5px] whitespace-nowrap">
                  <span className={`w-3 h-1 rounded-sm ${reverseBar}`} />
                  right → left
                </span>
              </div>
              {topPairs.length === 0 && (
                <p className="text-[12px] text-text-primary/40">No pairs at this threshold.</p>
              )}
              {topPairs.map((p) => {
                const on = edgeKey === p.key;
                const barW = `${45 + (55 * p.w) / topMax}%`;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => pickPair(p.key)}
                    aria-pressed={on}
                    className={`grid grid-cols-[minmax(0,5.5rem)_minmax(0,1fr)_minmax(0,5.5rem)] items-center gap-2.5 p-2 rounded-[7px] border text-left transition-colors duration-200 ${
                      on ? "bg-text-primary/5 border-text-primary/[0.14]" : "border-transparent hover:bg-text-primary/[0.04]"
                    }`}
                  >
                    <span className="text-[12px] font-semibold text-text-primary/90 truncate">
                      {displayName(byId.get(p.a)!)}
                    </span>
                    <span className="flex flex-col items-center gap-[5px]">
                      <span
                        className="flex justify-between gap-1.5 font-mono text-[12px] leading-none whitespace-nowrap"
                        style={{ width: barW, minWidth: "4.75rem" }}
                      >
                        <span style={{ color: colour }}>{p.ab}&nbsp;→</span>
                        <span className="text-text-primary/80">←&nbsp;{p.ba}</span>
                      </span>
                      <span className="flex gap-0.5 h-1" style={{ width: barW, minWidth: "4.75rem" }}>
                        <span className="rounded-sm" style={{ width: `${(p.ab / p.w) * 100}%`, background: colour }} />
                        <span className={`flex-1 rounded-sm ${reverseBar}`} />
                      </span>
                    </span>
                    <span className="text-[12px] font-semibold text-text-primary/90 text-right truncate">
                      {displayName(byId.get(p.b)!)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Footnote ── pb-12 reserves the strip for the Shareable share button
          (bottom-right) and the export watermark (bottom-left). */}
      <p className="px-[18px] pb-12 text-[12px] leading-[1.45] text-text-primary/40 text-pretty">
        Average positions of players with 5+ passes, attacking left to right. Pair counts are completed passes
        between teammates; only pairs with 2+ passes are included.
      </p>
    </div>
  );

  function isLit(id: string) {
    return focus === id || (!!activeEdge && !focus && (activeEdge.a === id || activeEdge.b === id));
  }
  function isDimmed(id: string) {
    if (focus) return focus !== id && !partnerIds.has(id);
    if (activeEdge) return activeEdge.a !== id && activeEdge.b !== id;
    return false;
  }
}

function HeaderStat({ value, label, colour }: { value: number; label: string; colour?: string }) {
  return (
    <div className="flex flex-col items-end gap-[5px]">
      <span
        className={`font-mono font-black text-[18px] leading-none ${colour ? "" : "text-text-primary"}`}
        style={colour ? { color: colour } : undefined}
      >
        {value}
      </span>
      <span className="font-mono text-[11px] uppercase tracking-[1px] text-text-primary/35 whitespace-nowrap">
        {label}
      </span>
    </div>
  );
}

function PanelStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1.5 p-2.5 rounded-lg bg-text-primary/[0.04] dark:bg-black/30">
      <span className="font-mono text-[11px] uppercase tracking-[1px] text-text-primary/35">{label}</span>
      <span className="font-mono font-black text-[20px] leading-none text-text-primary">{value}</span>
    </div>
  );
}
