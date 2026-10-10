"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { lightenIfVisible } from "@/lib/utils/match-colors";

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

/**
 * Team pass network — the pitch, with a give-and-take ledger docked beside it.
 *
 *   - Team view: every link on the pitch, and the strongest pairs in the
 *     ledger, each bar split by who gives more.
 *   - Player view (pick a node or a row): only that player's links stay lit,
 *     and the ledger becomes a butterfly chart of received vs given per
 *     partner. Team colour is always GIVEN, ink is always RECEIVED.
 *
 * Everything is derived from `connections`, which are directional and only
 * cover passes between the players shown — so "given" and "received" here are
 * network totals, not a player's season totals, and the card says so.
 *
 * One component for every width: the ledger docks beside the pitch once the
 * CARD (not the viewport) is wide enough, via a container query, because the
 * team page gives it a full row and the WC tactical preview gives it half.
 */

type Direction = "both" | "rec" | "given";

/** Themed ink — SVG presentation attributes don't resolve var(), so anything
 *  built from this goes through `style`, never a bare attribute. */
const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;

/** Pitch in metres, plus a margin so touchline nodes keep their ring. */
const PITCH_L = 105;
const PITCH_W = 68;
const PAD = 3;
const VB_W = PITCH_L + PAD * 2;
const VB_H = PITCH_W + PAD * 2;

/** Pitch width assumed until it has been measured (server render, first paint). */
const DEFAULT_BOX_W = 640;
/** Below this the count chips on the pitch crowd each other out; the ledger
 *  carries the same numbers. */
const CHIPS_MIN_BOX_W = 420;
const MAX_PAIR_ROWS = 8;

interface Node {
  id: string;
  name: string;
  fullName: string;
  x: number;
  y: number;
  r: number;
  given: number;
  received: number;
  inv: number;
}

/** One pair of players. `a` is the deeper of the two, so a row reads from
 *  build-up towards goal. */
interface Pair {
  key: string;
  a: Node;
  b: Node;
  ab: number;
  ba: number;
  total: number;
}

/** A pair seen from the focused player's side. */
interface Link {
  other: Node;
  out: number;
  inn: number;
  total: number;
}

function buildNetwork(players: NetworkPlayer[], connections: Connection[]) {
  const sent = new Map<string, Map<string, number>>(players.map((p) => [p.player_id, new Map()]));
  for (const c of connections) {
    const row = sent.get(c.from_id);
    if (!row || !sent.has(c.to_id) || c.from_id === c.to_id || !(c.count > 0)) continue;
    row.set(c.to_id, (row.get(c.to_id) ?? 0) + c.count);
  }
  const count = (from: string, to: string) => sent.get(from)?.get(to) ?? 0;

  const tallies = players.map((p) => ({
    p,
    given: players.reduce((s, q) => s + count(p.player_id, q.player_id), 0),
    received: players.reduce((s, q) => s + count(q.player_id, p.player_id), 0),
  }));
  const total = tallies.reduce((s, t) => s + t.given, 0);

  // With no links at all (a nation's first match) fall back to pass volume,
  // so the nodes still say something.
  const basis = (t: (typeof tallies)[number]) => (total > 0 ? t.given + t.received : t.p.passes);
  const maxBasis = Math.max(1, ...tallies.map(basis));

  const nodes: Node[] = tallies.map((t) => ({
    id: t.p.player_id,
    name: t.p.short_name || t.p.name.split(" ").pop() || t.p.name,
    fullName: t.p.name,
    // WhoScored: x runs own goal → opposition goal, y runs right → left.
    x: (t.p.avg_x / 100) * PITCH_L,
    y: ((100 - t.p.avg_y) / 100) * PITCH_W,
    r: 1.2 + 2.2 * Math.sqrt(basis(t) / maxBasis),
    given: t.given,
    received: t.received,
    inv: t.given + t.received,
  }));

  const pairs: Pair[] = [];
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const [a, b] = nodes[i].x <= nodes[j].x ? [nodes[i], nodes[j]] : [nodes[j], nodes[i]];
      const ab = count(a.id, b.id);
      const ba = count(b.id, a.id);
      if (ab + ba > 0) pairs.push({ key: `${a.id}-${b.id}`, a, b, ab, ba, total: ab + ba });
    }
  }
  pairs.sort((p, q) => q.total - p.total);

  return { nodes, pairs, total };
}

/* ── "Min passes" steps ──
 *
 * Fixed cut-offs can't work: a club's strongest pair runs into the hundreds
 * by spring, a World Cup nation's might be twenty. So the steps are round
 * numbers taken from this network's own strongest pair, and a step that
 * would be empty or a repeat is dropped — a thin network gets no pills. */
const ROUND_STEPS = [10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 120, 150, 200, 250, 300, 400, 500, 750, 1000];

function thresholdSteps(maxPairTotal: number): number[] {
  const roundAtMost = (v: number) => ROUND_STEPS.filter((n) => n <= v).pop() ?? 0;
  const steps = [0];
  for (const share of [0.17, 0.4]) {
    const v = roundAtMost(maxPairTotal * share);
    if (v > steps[steps.length - 1]) steps.push(v);
  }
  return steps;
}

/* ── Label collision avoidance ──
 *
 * Same name-length-aware clustering + zigzag as
 * components/match/match-pass-network.tsx (ported from the backend's
 * mplsoccer export, wc/exports/viz.py _spread_labels) — see that file for the
 * full reasoning. Two differences here: labels are HTML at a fixed 11px, so
 * this works in CSS pixels of the measured pitch rather than viewBox units,
 * and a cluster's horizontal step comes from its widest name, so two labels
 * on the same zigzag row can't run into each other.
 */
const LABEL_CHAR_WIDTH = 6.7;
const LABEL_HEIGHT = 12;
const LABEL_GAP = 4;
const LABEL_BUFFER_X = 3;
const LABEL_BUFFER_Y = 2;
const LABEL_STEP_Y = 12;

interface LabelInput {
  id: string;
  cx: number;
  cy: number;
  r: number;
  name: string;
}
/** Label centre, in pixels of the pitch box. */
interface LabelResult {
  x: number;
  y: number;
  needsLeader: boolean;
}

function computeLabelPositions(inputs: LabelInput[], box: { w: number; h: number }): Map<string, LabelResult> {
  const halfW = (p: LabelInput) => (p.name.length * LABEL_CHAR_WIDTH) / 2;
  const clampX = (v: number, p: LabelInput) => Math.min(box.w - halfW(p) - 2, Math.max(halfW(p) + 2, v));
  const clampY = (v: number) => Math.min(box.h - LABEL_HEIGHT / 2 - 2, Math.max(LABEL_HEIGHT / 2 + 2, v));

  // Natural (unclustered) position each label would take on its own: under
  // its node, or above it when there is no room left below.
  const naturalOf = (p: LabelInput) => {
    const below = p.cy + p.r + LABEL_GAP + LABEL_HEIGHT < box.h - 2;
    const offset = p.r + LABEL_GAP + LABEL_HEIGHT / 2;
    return { x: clampX(p.cx, p), y: below ? p.cy + offset : p.cy - offset };
  };
  const natural = new Map(inputs.map((p) => [p.id, naturalOf(p)]));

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
      const overlapsX = Math.abs(na.x - nb.x) < halfW(a) + halfW(b) + LABEL_BUFFER_X;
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

  const result = new Map<string, LabelResult>();
  for (const members of clusters.values()) {
    if (members.length === 1) {
      const p = members[0];
      result.set(p.id, { ...natural.get(p.id)!, needsLeader: false });
      continue;
    }
    members.sort((a, b) => a.cx - b.cx);
    const cx = members.reduce((s, m) => s + m.cx, 0) / members.length;
    const cy = members.reduce((s, m) => s + m.cy, 0) / members.length;
    const k = members.length;
    // Labels two apart share a row, so two steps must clear the widest name.
    const stepX = Math.max(...members.map(halfW)) + LABEL_BUFFER_X / 2;
    members.forEach((p, i) => {
      const x = clampX(cx + (i - (k - 1) / 2) * stepX, p);
      const y = clampY(cy + (i % 2 === 0 ? -LABEL_STEP_Y : LABEL_STEP_Y));
      result.set(p.id, { x, y, needsLeader: true });
    });
  }
  return result;
}

const DIRECTIONS: { value: Direction; label: string }[] = [
  { value: "both", label: "Both" },
  { value: "rec", label: "Received" },
  { value: "given", label: "Given" },
];

const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30";

export function PassNetwork({
  players,
  connections,
  teamName,
  teamColour,
  competitionLabel = "2025/26 · Premier League",
}: Props) {
  // Marks take the team colour, held inside the band that reads on both the
  // dark and the light card. Text needs more contrast than a bar does, so
  // counts lean the same hue towards the theme's ink.
  const colour = lightenIfVisible(teamColour ?? "#DA291C");
  const givenText = `color-mix(in srgb, ${colour} 65%, rgb(var(--fs-ink-rgb)))`;

  const [focusId, setFocusId] = useState<string | null>(null);
  const [dir, setDir] = useState<Direction>("both");
  const [thrIdx, setThrIdx] = useState(0);

  const boxRef = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(DEFAULT_BOX_W);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    // The team page keeps inactive tabs mounted but display:none, which
    // reports a width of 0 — keep the last real measurement instead.
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      if (w > 0) setBoxW(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const net = useMemo(() => buildNetwork(players, connections), [players, connections]);
  const maxTotal = net.pairs[0]?.total ?? 1;
  const steps = useMemo(() => thresholdSteps(net.pairs[0]?.total ?? 0), [net]);
  const thr = steps[Math.min(thrIdx, steps.length - 1)];

  // Resolved against the current players, so a season switch that drops the
  // focused player falls back to the team view instead of an empty ledger.
  const focus = net.nodes.find((n) => n.id === focusId) ?? null;
  const pick = (id: string) => setFocusId((prev) => (prev === id ? null : id));
  const clear = () => setFocusId(null);

  /* ─── The focused player's side of every pair they are in ─── */
  const links: Link[] = focus
    ? net.pairs
        .filter((p) => p.a.id === focus.id || p.b.id === focus.id)
        .map((p) => {
          const isA = p.a.id === focus.id;
          const out = isA ? p.ab : p.ba;
          return { other: isA ? p.b : p.a, out, inn: p.total - out, total: p.total };
        })
    : [];
  const dirValue = (l: Link) => (dir === "given" ? l.out : dir === "rec" ? l.inn : l.total);
  const linkByOther = new Map(links.map((l) => [l.other.id, l]));
  const maxDirValue = Math.max(1, ...links.map(dirValue));
  // A link is lit when it clears the threshold in the direction being read.
  const lit = (l: Link) => dirValue(l) > 0 && dirValue(l) >= thr;

  /* ─── Pitch: edges ─── */
  const edges = net.pairs
    .filter((p) => p.total >= thr)
    .map((p) => {
      const base = { key: p.key, x1: p.a.x, y1: p.a.y, x2: p.b.x, y2: p.b.y };
      if (!focus) {
        const strength = p.total / maxTotal;
        return { ...base, stroke: colour, w: 0.12 + 1.3 * Math.pow(strength, 1.3), op: 0.16 + 0.6 * strength };
      }
      const link = p.a.id === focus.id ? linkByOther.get(p.b.id) : p.b.id === focus.id ? linkByOther.get(p.a.id) : undefined;
      if (!link || !lit(link)) return { ...base, stroke: colour, w: 0.15, op: 0.03 };
      return {
        ...base,
        stroke: dir === "rec" ? ink(0.85) : colour,
        w: 0.25 + 1.9 * (dirValue(link) / maxDirValue),
        op: 0.9,
      };
    });

  /* ─── Pitch: labels, laid out in pixels of the measured box ─── */
  const k = boxW / VB_W;
  const boxH = (boxW * VB_H) / VB_W;
  const labels = useMemo(
    () =>
      computeLabelPositions(
        net.nodes.map((n) => ({ id: n.id, cx: (n.x + PAD) * k, cy: (n.y + PAD) * k, r: n.r * k, name: n.name })),
        { w: boxW, h: boxH },
      ),
    [net, k, boxW, boxH],
  );
  const pctX = (x: number) => `${((x + PAD) / VB_W) * 100}%`;
  const pctY = (y: number) => `${((y + PAD) / VB_H) * 100}%`;

  // Smallest last, so a small node is never buried under a big neighbour.
  const drawOrder = [...net.nodes].sort((a, b) => b.r - a.r);
  const isOn = (n: Node) => !focus || n.id === focus.id || linkByOther.has(n.id);

  const chips =
    focus && boxW >= CHIPS_MIN_BOX_W
      ? links.filter(lit).map((l) => ({
          key: l.other.id,
          left: pctX(focus.x + (l.other.x - focus.x) * 0.55),
          top: pctY(focus.y + (l.other.y - focus.y) * 0.55),
          v: dirValue(l),
        }))
      : [];

  /* ─── Ledger ─── */
  const pairRows = net.pairs.filter((p) => p.total >= thr).slice(0, MAX_PAIR_ROWS);
  const shown = links.filter((l) => l.total >= thr);
  const barMax = Math.max(1, ...shown.map((l) => Math.max(l.out, l.inn)));
  const partnerRows = shown.filter((l) => dirValue(l) > 0).sort((a, b) => dirValue(b) - dirValue(a));

  let read = "";
  if (focus && focus.inv > 0) {
    const top = partnerRows[0];
    const share = (n: number) => Math.round((n / focus.inv) * 100);
    if (dir === "rec") {
      read = `${focus.received} of ${focus.name}'s ${focus.inv} network passes were received (${share(focus.received)}%).`;
      if (top) read += ` Most often found by ${top.other.name} (${top.inn}).`;
    } else if (dir === "given") {
      read = `${focus.given} of ${focus.name}'s ${focus.inv} network passes were given (${share(focus.given)}%).`;
      if (top) read += ` Favourite target: ${top.other.name} (${top.out}).`;
    } else {
      read = `${focus.name} is involved in ${Math.round((focus.inv / net.total) * 100)}% of ${teamName}'s network passes: ${focus.given} given + ${focus.received} received = ${focus.inv}.`;
    }
  }

  const legend = !focus
    ? "Line width = passes between the pair"
    : dir === "rec"
      ? "Line width = passes received"
      : dir === "given"
        ? "Line width = passes given"
        : "Line width = passes given + received";

  return (
    <div
      className="@container relative overflow-hidden rounded-[var(--radius-card)] px-4 pt-4 pb-14 @2xl:px-5 @2xl:pt-5"
      style={{
        background: ink(0.018),
        border: `1px solid ${ink(0.05)}`,
        boxShadow: `inset 0 1px 0 ${ink(0.05)}`,
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && focus) clear();
      }}
    >
      {/* ── Title + threshold ── */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/40">
            Pass network · {competitionLabel}
          </p>
          <h2 className="mt-1.5 text-[22px] font-extrabold leading-tight tracking-tight text-text-primary/90 @2xl:text-[26px]">
            {teamName}
          </h2>
        </div>
        {steps.length > 1 && (
          <div role="group" aria-label="Minimum passes" className="flex items-center gap-1.5">
            <span className="mr-1 font-mono text-[11px] uppercase tracking-[1.5px] text-text-primary/40">Min passes</span>
            {steps.map((v, i) => {
              const on = v === thr;
              return (
                <button
                  key={v}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setThrIdx(i)}
                  className={`min-h-8 cursor-pointer rounded-full px-3 font-mono text-[12px] tabular-nums transition-colors duration-200 ${FOCUS_RING}`}
                  style={{
                    background: on ? ink(0.08) : ink(0.02),
                    border: `1px solid ${on ? colour : ink(0.06)}`,
                    color: on ? ink(0.95) : ink(0.55),
                  }}
                >
                  {v === 0 ? "All" : `${v}+`}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-4 @4xl:grid @4xl:grid-cols-[minmax(0,1fr)_400px] @4xl:items-start @4xl:gap-6">
        {/* ── Pitch + legend ── */}
        <div className="min-w-0">
          <div
            ref={boxRef}
            className="relative overflow-hidden rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.025] dark:bg-black/30"
            style={{ aspectRatio: `${VB_W} / ${VB_H}` }}
          >
            <svg
              viewBox={`${-PAD} ${-PAD} ${VB_W} ${VB_H}`}
              className="absolute inset-0 block h-full w-full select-none"
              role="group"
              aria-label={`${teamName} pass network. Pick a player to see who they pass to and receive from.`}
              // A tap on open grass lets go of the current player.
              onClick={clear}
            >
              <g pointerEvents="none" strokeWidth={0.25} style={{ fill: "none", stroke: ink(0.1) }}>
                <rect x={0} y={0} width={PITCH_L} height={PITCH_W} />
                <line x1={PITCH_L / 2} y1={0} x2={PITCH_L / 2} y2={PITCH_W} />
                <circle cx={PITCH_L / 2} cy={PITCH_W / 2} r={9.15} />
                <rect x={0} y={13.84} width={16.5} height={40.32} />
                <rect x={0} y={24.84} width={5.5} height={18.32} />
                <rect x={PITCH_L - 16.5} y={13.84} width={16.5} height={40.32} />
                <rect x={PITCH_L - 5.5} y={24.84} width={5.5} height={18.32} />
              </g>

              {edges.map((e) => (
                <line
                  key={e.key}
                  x1={e.x1}
                  y1={e.y1}
                  x2={e.x2}
                  y2={e.y2}
                  strokeLinecap="round"
                  pointerEvents="none"
                  className="transition-opacity duration-300 motion-reduce:transition-none"
                  style={{ stroke: e.stroke, strokeWidth: e.w, opacity: e.op }}
                />
              ))}

              {/* Leaders tie a label that was moved off its node back to it. */}
              {net.nodes.map((n) => {
                const label = labels.get(n.id);
                if (!label?.needsLeader) return null;
                const edgeY = label.y + (label.y < (n.y + PAD) * k ? LABEL_HEIGHT / 2 : -LABEL_HEIGHT / 2);
                return (
                  <line
                    key={n.id}
                    x1={n.x}
                    y1={n.y}
                    x2={label.x / k - PAD}
                    y2={edgeY / k - PAD}
                    strokeWidth={0.2}
                    strokeDasharray="0.6 0.6"
                    pointerEvents="none"
                    className="transition-opacity duration-300 motion-reduce:transition-none"
                    style={{ stroke: ink(0.5), opacity: isOn(n) ? 1 : 0.18 }}
                  />
                );
              })}

              {drawOrder.map((n) => {
                const selected = n.id === focus?.id;
                return (
                  <g
                    key={n.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={selected}
                    aria-label={`${n.fullName}: ${n.given} given, ${n.received} received`}
                    className="group/node cursor-pointer outline-none transition-opacity duration-300 motion-reduce:transition-none"
                    style={{ opacity: isOn(n) ? 1 : 0.18 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      pick(n.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      pick(n.id);
                    }}
                  >
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={n.r + 0.8}
                      strokeWidth={0.3}
                      className={selected ? "" : "opacity-0 group-focus-visible/node:opacity-60"}
                      style={{ fill: "none", stroke: ink(0.9) }}
                    />
                    <circle cx={n.x} cy={n.y} r={n.r} strokeWidth={0.35} style={{ fill: colour, stroke: "var(--fs-bg-primary)" }} />
                    {/* Invisible touch-friendly hit target */}
                    <circle cx={n.x} cy={n.y} r={Math.max(n.r + 1, 16 / k)} fill="transparent" />
                  </g>
                );
              })}
            </svg>

            {/* Names and counts are HTML over the pitch, so they hold a
                readable size however small the pitch is drawn. */}
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              {net.nodes.map((n) => {
                const label = labels.get(n.id);
                if (!label) return null;
                return (
                  <span
                    key={n.id}
                    className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-mono text-[11px] font-semibold leading-none transition-opacity duration-300 motion-reduce:transition-none"
                    style={{
                      left: `${(label.x / boxW) * 100}%`,
                      top: `${(label.y / boxH) * 100}%`,
                      color: ink(0.85),
                      opacity: isOn(n) ? 1 : 0.18,
                      textShadow: "0 0 4px var(--fs-bg-primary), 0 0 2px var(--fs-bg-primary)",
                    }}
                  >
                    {n.name}
                  </span>
                );
              })}
              {chips.map((c) => (
                <span
                  key={c.key}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-1.5 py-px font-mono text-[11px] font-bold leading-tight tabular-nums"
                  style={{
                    left: c.left,
                    top: c.top,
                    background: "var(--fs-bg-primary)",
                    border: `1px solid ${dir === "rec" ? ink(0.85) : colour}`,
                    color: ink(0.95),
                  }}
                >
                  {c.v}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-[1px] text-text-primary/45">
            <span className="flex items-center gap-2">
              <span className="h-1 w-[22px] rounded-sm" style={{ background: focus && dir === "rec" ? ink(0.85) : colour }} />
              {legend}
            </span>
            <span className="text-text-primary/35">Tap a player or a row</span>
          </div>
          <p className="mt-1.5 text-[12px] leading-snug text-text-primary/50">
            Average positions across all matches, attacking left to right. Counts cover passes between the{" "}
            {net.nodes.length} players shown.
          </p>
        </div>

        {/* ── Ledger: strongest pairs, or the picked player's give and take ── */}
        <div className="mt-5 min-w-0 @4xl:mt-0">
          {focus ? (
            <PlayerLedger
              focus={focus}
              partners={links.length}
              rows={partnerRows}
              barMax={barMax}
              dir={dir}
              setDir={setDir}
              colour={colour}
              givenText={givenText}
              read={read}
              onPick={pick}
              onClear={clear}
            />
          ) : (
            <PairsLedger pairs={pairRows} maxTotal={maxTotal} colour={colour} givenText={givenText} onPick={pick} />
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Team view: the strongest pairs, each split by who gives more ─── */
function PairsLedger({
  pairs,
  maxTotal,
  colour,
  givenText,
  onPick,
}: {
  pairs: Pair[];
  maxTotal: number;
  colour: string;
  givenText: string;
  onPick: (id: string) => void;
}) {
  const swatch = "mx-0.5 inline-block h-1.5 w-3.5 rounded-sm align-middle";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/45">
          Strongest pairs · who gives more
        </p>
        <p className="text-[13px] leading-snug text-text-primary/55">
          Bar length is the pair&apos;s total. <span className={swatch} style={{ background: colour }} /> left player to
          right player, <span className={swatch} style={{ background: ink(0.55) }} /> right to left.
        </p>
      </div>
      {pairs.length === 0 ? (
        <p className="text-[13px] text-text-primary/55">No pass links to show yet.</p>
      ) : (
        <div className="-mx-2 flex flex-col gap-0.5">
          {pairs.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => onPick(p.a.id)}
              aria-label={`${p.a.name} to ${p.b.name}: ${p.ab}. ${p.b.name} to ${p.a.name}: ${p.ba}. Show ${p.a.name}.`}
              className={`grid cursor-pointer grid-cols-[minmax(0,5.5rem)_minmax(0,1fr)_minmax(0,5.5rem)] items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors duration-150 hover:bg-text-primary/[0.04] ${FOCUS_RING}`}
            >
              <span className="truncate text-[13px] font-semibold text-text-primary/85">{p.a.name}</span>
              <span
                className="mx-auto flex min-w-[84px] flex-col gap-1"
                style={{ width: `${Math.max(38, (p.total / maxTotal) * 100)}%` }}
              >
                <span className="flex justify-between gap-2 whitespace-nowrap font-mono text-[12px] font-bold tabular-nums">
                  <span style={{ color: givenText }}>{p.ab} →</span>
                  <span style={{ color: ink(0.75) }}>← {p.ba}</span>
                </span>
                <span className="flex h-1.5 gap-0.5">
                  <span className="rounded-sm" style={{ background: colour, width: `${(p.ab / p.total) * 100}%` }} />
                  <span className="rounded-sm" style={{ background: ink(0.55), width: `${(p.ba / p.total) * 100}%` }} />
                </span>
              </span>
              <span className="truncate text-right text-[13px] font-semibold text-text-primary/85">{p.b.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── Player view: a butterfly of received (ink) against given (team colour) ─── */
function PlayerLedger({
  focus,
  partners,
  rows,
  barMax,
  dir,
  setDir,
  colour,
  givenText,
  read,
  onPick,
  onClear,
}: {
  focus: Node;
  partners: number;
  rows: Link[];
  barMax: number;
  dir: Direction;
  setDir: (d: Direction) => void;
  colour: string;
  givenText: string;
  read: string;
  onPick: (id: string) => void;
  onClear: () => void;
}) {
  // The centre column holds the partner's name; both halves share one grid so
  // the totals sit exactly over their bars.
  const cols = "grid grid-cols-[minmax(0,1fr)_84px_minmax(0,1fr)] @md:grid-cols-[minmax(0,1fr)_104px_minmax(0,1fr)]";
  const swatchFor = (d: Direction) =>
    d === "both" ? `linear-gradient(90deg, ${ink(0.8)} 50%, ${colour} 50%)` : d === "rec" ? ink(0.8) : colour;
  // Clicking a total isolates that direction; clicking it again restores both.
  const toggle = (d: Direction) => setDir(dir === d ? "both" : d);
  // Leaves room for the count that sits at the bar's outer end.
  const barWidth = (v: number) => `calc((100% - 2.25rem) * ${v / barMax})`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: colour }} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[20px] font-extrabold leading-tight text-text-primary/90">{focus.fullName}</p>
          <p className="text-[12px] text-text-primary/55">
            {partners} passing {partners === 1 ? "partner" : "partners"} in the network
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className={`flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 font-mono text-[11px] uppercase tracking-[1px] text-text-primary/60 transition-colors duration-150 hover:text-text-primary/90 ${FOCUS_RING}`}
          style={{ background: ink(0.03), border: `1px solid ${ink(0.08)}` }}
        >
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
          Clear
        </button>
      </div>

      <div
        role="group"
        aria-label="Pass direction"
        className="flex gap-[3px] rounded-full p-[3px]"
        style={{ background: ink(0.03), border: `1px solid ${ink(0.06)}` }}
      >
        {DIRECTIONS.map((d) => {
          const on = dir === d.value;
          return (
            <button
              key={d.value}
              type="button"
              aria-pressed={on}
              onClick={() => setDir(d.value)}
              className={`flex min-h-8 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-2.5 font-mono text-[11px] uppercase tracking-[1px] transition-colors duration-200 ${FOCUS_RING}`}
              style={{ background: on ? ink(0.09) : "transparent", color: on ? ink(0.95) : ink(0.5) }}
            >
              <span className="h-[3px] w-3.5 rounded-sm" style={{ background: swatchFor(d.value) }} />
              {d.label}
            </button>
          );
        })}
      </div>

      <div className={`${cols} items-end`}>
        <button
          type="button"
          aria-pressed={dir === "rec"}
          onClick={() => toggle("rec")}
          className={`flex cursor-pointer flex-col items-end gap-1 rounded-lg transition-opacity duration-200 ${FOCUS_RING}`}
          style={{ opacity: dir === "given" ? 0.35 : 1 }}
        >
          <span className="font-mono text-[26px] font-black leading-none tabular-nums text-text-primary">{focus.received}</span>
          <span className="font-mono text-[11px] uppercase tracking-[1.5px] text-text-primary/50">
            ← Received<span className="hidden @md:inline"> from</span>
          </span>
        </button>
        <span />
        <button
          type="button"
          aria-pressed={dir === "given"}
          onClick={() => toggle("given")}
          className={`flex cursor-pointer flex-col items-start gap-1 rounded-lg transition-opacity duration-200 ${FOCUS_RING}`}
          style={{ opacity: dir === "rec" ? 0.35 : 1 }}
        >
          <span className="font-mono text-[26px] font-black leading-none tabular-nums" style={{ color: givenText }}>
            {focus.given}
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[1.5px] text-text-primary/50">
            Given<span className="hidden @md:inline"> to</span> →
          </span>
        </button>
      </div>

      <div className="h-px" style={{ background: ink(0.05) }} />

      {rows.length === 0 ? (
        <p className="text-[13px] text-text-primary/55">No partners at this threshold.</p>
      ) : (
        <div className="flex flex-col gap-0.5">
          {rows.map((l) => (
            <button
              key={l.other.id}
              type="button"
              onClick={() => onPick(l.other.id)}
              aria-label={`${l.other.name}: received ${l.inn}, given ${l.out}. Show ${l.other.name}.`}
              className={`${cols} cursor-pointer items-center rounded-lg py-1.5 transition-colors duration-150 hover:bg-text-primary/[0.04] ${FOCUS_RING}`}
            >
              <span
                className="flex items-center justify-end gap-2 transition-opacity duration-200"
                style={{ opacity: dir === "given" ? 0.15 : 1 }}
              >
                <span className="font-mono text-[12px] font-bold tabular-nums" style={{ color: ink(0.75) }}>
                  {l.inn}
                </span>
                <span className="h-2.5 rounded-l-sm" style={{ background: ink(0.55), width: barWidth(l.inn) }} />
              </span>
              <span className="truncate px-1 text-center text-[13px] font-semibold text-text-primary/85">{l.other.name}</span>
              <span
                className="flex items-center gap-2 transition-opacity duration-200"
                style={{ opacity: dir === "rec" ? 0.15 : 1 }}
              >
                <span className="h-2.5 rounded-r-sm" style={{ background: colour, width: barWidth(l.out) }} />
                <span className="font-mono text-[12px] font-bold tabular-nums" style={{ color: givenText }}>
                  {l.out}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {read && <p className="text-[13px] leading-snug text-text-primary/60 text-pretty">{read}</p>}
    </div>
  );
}
