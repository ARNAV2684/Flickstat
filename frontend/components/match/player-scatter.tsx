"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import type { MatchPlayerStat } from "@/types/match";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { useElementWidth } from "./use-element-width";

interface Props {
  players: MatchPlayerStat[];
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
  homeScore: number | null;
  awayScore: number | null;
}

/* ── Metrics + story presets ── */
type StatKey =
  | "passes"
  | "key_passes"
  | "shot_assists"
  | "goals"
  | "dribbles"
  | "progressive_passes"
  | "defensive"
  | "aerials_won"
  | "fouls_drawn";

const METRICS: { key: StatKey; label: string; short: string }[] = [
  { key: "passes", label: "Successful passes", short: "Passes" },
  { key: "key_passes", label: "Key passes", short: "Key passes" },
  { key: "shot_assists", label: "Shot assists", short: "Shot assists" },
  { key: "goals", label: "Goals", short: "Goals" },
  { key: "dribbles", label: "Dribbles won", short: "Dribbles" },
  { key: "progressive_passes", label: "Progressive passes", short: "Prog. passes" },
  { key: "defensive", label: "Defensive actions", short: "Def. actions" },
  { key: "aerials_won", label: "Aerials won", short: "Aerials" },
  { key: "fouls_drawn", label: "Fouls drawn", short: "Fouls drawn" },
];
const METRIC_LABEL = Object.fromEntries(METRICS.map((m) => [m.key, m.label])) as Record<StatKey, string>;
/** For tight slots (stat tiles, leaderboard headings) where the full label truncates. */
const METRIC_SHORT = Object.fromEntries(METRICS.map((m) => [m.key, m.short])) as Record<StatKey, string>;

interface Preset {
  label: string;
  x: StatKey;
  y: StatKey;
  question: string;
  quadrant: string;
}

const PRESETS: Preset[] = [
  { label: "Creativity", x: "key_passes", y: "passes", question: "Who made the play?", quadrant: "Playmakers" },
  { label: "Goal threat", x: "shot_assists", y: "goals", question: "Who carried the goal threat?", quadrant: "Danger zone" },
  { label: "Ball carrying", x: "dribbles", y: "progressive_passes", question: "Who drove the ball forward?", quadrant: "Ball carriers" },
  { label: "Defensive work", x: "defensive", y: "aerials_won", question: "Who did the defensive work?", quadrant: "Ball winners" },
  { label: "Passing range", x: "passes", y: "progressive_passes", question: "Who moved the ball on?", quadrant: "Distributors" },
];

type TeamFilter = "all" | "home" | "away";

/** Card width below which the layout switches to its phone variant. */
const NARROW_PX = 560;

/** One easing for every moving part, so dots, labels and guides travel together. */
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const MOVE_MS = 700;

/* ── Helpers ── */
function niceScale(max: number): { step: number; top: number } {
  if (max <= 1) return { step: 0.25, top: 1 };
  if (max <= 5) return { step: 1, top: Math.ceil(max) };
  const step = max <= 12 ? 2 : max <= 30 ? 5 : max <= 60 ? 10 : max <= 150 ? 25 : 50;
  return { step, top: Math.ceil(max / step) * step };
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const surname = (name: string) => (name.includes(" ") ? name.split(" ").slice(-1)[0] : name);

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/**
 * Player photo on a team-tinted disc (cutouts are transparent, so the tint
 * shows through), with a team-coloured ring. Falls back to initials when there
 * is no photo or it fails to load. Keyed by player at the call site so the
 * failed-load state resets when the card switches player.
 */
function PlayerAvatar({ name, photo, colour }: { name: string; photo: string | null; colour: string }) {
  const [failed, setFailed] = useState(false);
  if (!photo || failed) {
    return (
      <div
        className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-[12px] font-extrabold text-white"
        style={{ background: colour }}
      >
        {initials(name)}
      </div>
    );
  }
  return (
    <div
      className="relative w-10 h-10 shrink-0 rounded-full overflow-hidden"
      style={{ background: `${colour}33`, boxShadow: `inset 0 0 0 1.5px ${colour}` }}
    >
      <Image
        src={photo}
        alt={name}
        fill
        sizes="40px"
        className="object-cover object-top"
        unoptimized
        crossOrigin="anonymous"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════ */

export function PlayerScatter(props: Props) {
  if (!props.players.length) return null;
  return <ScatterCard {...props} />;
}

function ScatterCard({ players, homeTeam, awayTeam, homeColour, awayColour, homeScore, awayScore }: Props) {
  const [cardRef, cardWidth] = useElementWidth<HTMLDivElement>();
  const [chartRef, chartWidth] = useElementWidth<HTMLDivElement>();
  const narrow = cardWidth > 0 && cardWidth < NARROW_PX;

  const [xKey, setXKey] = useState<StatKey>(PRESETS[0].x);
  const [yKey, setYKey] = useState<StatKey>(PRESETS[0].y);
  const [team, setTeam] = useState<TeamFilter>("all");
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  const home = lightenIfVisible(homeColour);
  const away = lightenIfVisible(awayColour);
  const colourOf = (p: MatchPlayerStat) => (p.side === "home" ? home : away);

  const preset = PRESETS.find((p) => p.x === xKey && p.y === yKey) ?? null;
  const inPool = (p: MatchPlayerStat) => team === "all" || p.side === team;

  /* ── Geometry ── */
  const VW = narrow ? 340 : 620;
  const VH = narrow ? 336 : 416;
  const PL = narrow ? 34 : 42;
  const PR = VW - 12;
  const PT = 26;
  // Two rows under the plot: tick values, then the x-axis title, so the title
  // never sits on the last tick.
  const PB = VH - 46;
  // Axes are fixed to EVERY player, not the filtered pool, so the team toggle
  // only fades dots in and out instead of rescaling the whole chart. The 10%
  // headroom keeps the top performer off the plot edge (and off the
  // quadrant label in the top-right corner).
  const xs = niceScale(Math.max(...players.map((p) => p[xKey])) * 1.1);
  const ys = niceScale(Math.max(...players.map((p) => p[yKey])) * 1.1);
  const X = (v: number) => PL + (v / xs.top) * (PR - PL);
  const Y = (v: number) => PB - (v / ys.top) * (PB - PT);
  const avgX = players.reduce((s, p) => s + p[xKey], 0) / players.length;
  const avgY = players.reduce((s, p) => s + p[yKey], 0) / players.length;
  const ax = X(avgX);
  const ay = Y(avgY);

  const xTicks: number[] = [];
  for (let v = 0; v <= xs.top + 1e-9; v += xs.step) xTicks.push(v);
  const yTicks: number[] = [];
  for (let v = 0; v <= ys.top + 1e-9; v += ys.step) yTicks.push(v);

  const maxMin = Math.max(...players.map((p) => p.minutes_played), 1);
  const dotR = (p: MatchPlayerStat) => 3.5 + (p.minutes_played / maxMin) * (narrow ? 4 : 5);

  // Fan out dots that land on the same spot (a stack of zeros would otherwise
  // read as one dot). Spiral offsets, keyed on the rendered bucket.
  const positions = useMemo(() => {
    const seen = new Map<string, number>();
    return players.map((p) => {
      const bx = PL + (p[xKey] / xs.top) * (PR - PL);
      const by = PB - (p[yKey] / ys.top) * (PB - PT);
      const key = `${Math.round(bx / 8)}_${Math.round(by / 8)}`;
      const k = (seen.get(key) ?? 0) + 1;
      seen.set(key, k);
      const ang = k * 2.4;
      const rad = k === 1 ? 0 : 4 + k * 1.6;
      return { x: bx + Math.cos(ang) * rad, y: by + Math.sin(ang) * rad };
    });
  }, [players, xKey, yKey, xs.top, ys.top, PL, PR, PB, PT]);

  /* ── Focus + "best" player ── */
  const maxXv = Math.max(...players.map((p) => p[xKey]), 1);
  const maxYv = Math.max(...players.map((p) => p[yKey]), 1);
  const score = (p: MatchPlayerStat) => p[xKey] / maxXv + p[yKey] / maxYv;
  const poolIdx = players.map((_, i) => i).filter((i) => inPool(players[i]));
  const ranked = [...poolIdx].sort((a, b) => score(players[b]) - score(players[a]));
  const focus = hovered ?? selected;
  const cardIdx = selected ?? ranked[0] ?? null;

  /* ── Labels: top performers + focus, greedily de-collided ── */
  const labelPx = narrow ? 10 : 11;
  const vbPerPx = VW / (chartWidth || VW);
  const charW = labelPx * 0.56 * vbPerPx;
  const lineH = labelPx * 1.2 * vbPerPx;
  const labels = useMemo(() => {
    const want = ranked.slice(0, narrow ? 5 : 7);
    if (selected !== null && !want.includes(selected)) want.push(selected);
    if (focus !== null && !want.includes(focus)) want.unshift(focus);
    // Seed with the quadrant label's box so player names steer around it.
    const quadText = preset ? preset.quadrant : "Above average on both";
    const quadW = quadText.length * (11 * 0.62 + 1) * vbPerPx;
    const placed: { x0: number; x1: number; y0: number; y1: number }[] = [
      { x0: PR - 6 - quadW, x1: PR - 6, y0: PT + 12 - lineH / 2, y1: PT + 12 + lineH / 2 },
    ];
    const out = new Map<number, { x: number; y: number; right: boolean; show: boolean }>();
    // Every player gets a position (so labels glide with their dot); only the
    // chosen ones are shown.
    players.forEach((p, i) => {
      const { x, y } = positions[i];
      const right = x > PR - 70;
      out.set(i, { x: right ? x - 6 : x + 6, y: y - 9, right, show: false });
    });
    for (const i of want) {
      const l = out.get(i)!;
      const w = surname(players[i].name).length * charW;
      const box = l.right
        ? { x0: l.x - w, x1: l.x, y0: l.y - lineH / 2, y1: l.y + lineH / 2 }
        : { x0: l.x, x1: l.x + w, y0: l.y - lineH / 2, y1: l.y + lineH / 2 };
      const clash = placed.some((o) => box.x0 < o.x1 && box.x1 > o.x0 && box.y0 < o.y1 && box.y1 > o.y0);
      if (clash && i !== focus && i !== selected) continue;
      placed.push(box);
      out.set(i, { ...l, show: true });
    }
    return out;
    // ranked is derived from the same inputs listed here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positions, players, team, xKey, yKey, narrow, selected, focus, charW, lineH, vbPerPx, PR, PT]);

  /* ── Side panel data ── */
  const rankIn = (p: MatchPlayerStat, k: StatKey) => players.filter((q) => q[k] > p[k]).length + 1;
  const cardPlayer = cardIdx !== null ? players[cardIdx] : null;
  const boards = [xKey, yKey].map((k) => ({
    key: k,
    rows: [...poolIdx].sort((a, b) => players[b][k] - players[a][k]).slice(0, 3),
  }));

  const pickAxis = (axis: "x" | "y", k: StatKey) => {
    if (axis === "x") setXKey(k);
    else setYKey(k);
    setSelected(null);
  };

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div
      ref={cardRef}
      className="@container rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] shadow-[inset_0_1px_0_rgba(var(--fs-ink-rgb),0.05)] overflow-hidden"
    >
      {/* ── Header ── */}
      <div className="px-[18px] pt-[18px] pb-3.5 flex flex-col gap-[5px] border-b border-text-primary/5">
        <span className="font-mono text-[11px] uppercase tracking-[2px] text-text-primary/35 truncate">
          {homeScore != null && awayScore != null
            ? `${homeTeam} ${homeScore}–${awayScore} ${awayTeam}`
            : "Player Comparison · Match Analysis"}
        </span>
        <span className="text-[18px] font-extrabold leading-[1.1] text-text-primary/90">Player Comparison</span>
        <span className="text-[12px] leading-[1.3] text-text-primary/40">
          Every player who featured, plotted on two stats from this match
        </span>
      </div>

      {/* ── Controls ── */}
      <div className="px-3 py-3.5 @min-[560px]:px-[18px] flex flex-col gap-3 border-b border-text-primary/5">
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] @min-[560px]:flex-wrap">
          {PRESETS.map((p) => {
            const on = preset?.label === p.label;
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setXKey(p.x);
                  setYKey(p.y);
                  setSelected(null);
                }}
                className={`shrink-0 px-[13px] py-2 rounded-full border text-[12px] font-semibold leading-none whitespace-nowrap transition-colors duration-300 ${
                  on
                    ? "bg-text-primary/[0.08] border-text-primary/[0.16] text-text-primary"
                    : "border-text-primary/[0.06] text-text-primary/55 hover:text-text-primary/75"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 @min-[560px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 items-end">
          {(
            [
              ["x", "Across (X)", xKey],
              ["y", "Up (Y)", yKey],
            ] as const
          ).map(([axis, label, value]) => (
            <label key={axis} className="flex flex-col gap-1.5 min-w-0">
              <span className="font-mono text-[11px] uppercase tracking-[1.4px] text-text-primary/40">{label}</span>
              <span className="relative">
                <select
                  value={value}
                  onChange={(e) => pickAxis(axis, e.target.value as StatKey)}
                  className="w-full appearance-none pl-3 pr-8 py-[9px] rounded-lg bg-text-primary/[0.04] dark:bg-black/35 border border-text-primary/[0.08] text-[12px] font-semibold text-text-primary cursor-pointer outline-none focus-visible:border-text-primary/25"
                >
                  {METRICS.map((m) => (
                    <option key={m.key} value={m.key} className="bg-bg-elevated text-text-primary">
                      {m.label}
                    </option>
                  ))}
                </select>
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="absolute right-[11px] top-1/2 -mt-1.5 pointer-events-none text-text-primary/50"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </span>
            </label>
          ))}

          <div className="col-span-2 @min-[560px]:col-span-1 grid grid-cols-3 p-[3px] rounded-lg bg-text-primary/[0.04] dark:bg-black/35 border border-text-primary/[0.08]">
            {(
              [
                ["all", "Both", `linear-gradient(90deg, ${home} 50%, ${away} 50%)`],
                ["home", homeTeam, home],
                ["away", awayTeam, away],
              ] as const
            ).map(([id, label, dot]) => {
              const on = team === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setTeam(id);
                    setSelected(null);
                    setHovered(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-[7px] rounded-md min-w-0 transition-colors duration-300 ${
                    on ? "bg-text-primary/[0.09] text-text-primary" : "text-text-primary/50 hover:text-text-primary/70"
                  }`}
                >
                  <span className="w-[7px] h-[7px] rounded-full shrink-0" style={{ background: dot }} />
                  <span className="text-[12px] font-semibold leading-none truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="px-3 pt-3.5 pb-4 @min-[560px]:px-[18px] @min-[560px]:pt-4 flex flex-wrap gap-4">
        <div className="flex-[1_1_480px] min-w-0 flex flex-col gap-2.5">
          <span className="text-[14px] @min-[560px]:text-[16px] font-bold leading-[1.3] text-text-primary text-pretty">
            {preset ? preset.question : `${METRIC_LABEL[xKey]} vs ${METRIC_LABEL[yKey].toLowerCase()}`}
          </span>

          <div
            ref={chartRef}
            className="relative rounded-[10px] overflow-hidden border border-text-primary/[0.06] [--sc-bg:var(--fs-bg-card)] dark:[--sc-bg:var(--color-greys-950)] bg-[var(--sc-bg)]"
          >
            <svg
              viewBox={`0 0 ${VW} ${VH}`}
              className="block w-full h-auto"
              onClick={() => setSelected(null)}
            >
              {/* "Above average on both" quadrant */}
              <rect
                x={ax}
                y={PT}
                width={Math.max(0, PR - ax)}
                height={Math.max(0, ay - PT)}
                fill="rgba(var(--fs-ink-rgb),0.035)"
                style={{ transition: `all ${MOVE_MS}ms ${EASE}` }}
              />

              {xTicks.map((v) => (
                <line key={`gx-${v}`} x1={X(v)} y1={PT} x2={X(v)} y2={PB} stroke="rgba(var(--fs-ink-rgb),0.05)" />
              ))}
              {yTicks.map((v) => (
                <line key={`gy-${v}`} x1={PL} y1={Y(v)} x2={PR} y2={Y(v)} stroke="rgba(var(--fs-ink-rgb),0.05)" />
              ))}

              {/* Match-average guides glide with the data */}
              <g style={{ transform: `translateX(${ax}px)`, transition: `transform ${MOVE_MS}ms ${EASE}` }}>
                <line x1={0} y1={PT} x2={0} y2={PB} stroke="rgba(var(--fs-ink-rgb),0.22)" strokeDasharray="3 4" />
              </g>
              <g style={{ transform: `translateY(${ay}px)`, transition: `transform ${MOVE_MS}ms ${EASE}` }}>
                <line x1={PL} y1={0} x2={PR} y2={0} stroke="rgba(var(--fs-ink-rgb),0.22)" strokeDasharray="3 4" />
              </g>

              {/* Dots — every player stays mounted; the team filter fades them */}
              {players.map((p, i) => {
                const visible = inPool(p);
                const lit = focus === i;
                const dim = focus !== null && !lit;
                const { x, y } = positions[i];
                return (
                  <g
                    key={`${p.side}-${p.name}-${i}`}
                    role="button"
                    tabIndex={visible ? 0 : -1}
                    aria-label={`${p.name}: ${p[xKey]} ${METRIC_LABEL[xKey]}, ${p[yKey]} ${METRIC_LABEL[yKey]}`}
                    aria-pressed={selected === i}
                    aria-hidden={!visible}
                    className="cursor-pointer outline-none motion-reduce:!transition-none"
                    style={{
                      transform: `translate(${x}px, ${y}px)`,
                      opacity: !visible ? 0 : dim ? 0.35 : 1,
                      pointerEvents: visible ? "auto" : "none",
                      transition: `transform ${MOVE_MS}ms ${EASE}, opacity 300ms ease`,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelected((prev) => (prev === i ? null : i));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected((prev) => (prev === i ? null : i));
                      }
                    }}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(i)}
                    onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(null)}
                  >
                    <circle r={12} fill="transparent" />
                    <circle
                      r={dotR(p) + (lit ? 1.5 : 0)}
                      fill={colourOf(p)}
                      fillOpacity={lit ? 1 : 0.8}
                      strokeWidth={lit ? 2 : 1}
                      style={{
                        stroke: lit ? "rgba(var(--fs-ink-rgb),1)" : "var(--sc-bg)",
                        transition: "fill-opacity 250ms ease",
                      }}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Tick values */}
            {xTicks.map((v) => (
              <span
                key={`tx-${v}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[11px] leading-none text-text-primary/35 pointer-events-none"
                style={{ left: pct(X(v), VW), top: pct(PB + 12, VH) }}
              >
                {xs.step < 1 ? v.toFixed(2) : Math.round(v)}
              </span>
            ))}
            {yTicks.map((v) => (
              <span
                key={`ty-${v}`}
                className="absolute -translate-x-full -translate-y-1/2 font-mono text-[11px] leading-none text-text-primary/35 pointer-events-none"
                style={{ left: pct(PL - 6, VW), top: pct(Y(v), VH) }}
              >
                {ys.step < 1 ? v.toFixed(2) : Math.round(v)}
              </span>
            ))}

            {/* Quadrant + axis titles */}
            <span
              className="absolute -translate-x-full -translate-y-1/2 font-mono text-[11px] font-semibold uppercase tracking-[1px] leading-none text-text-primary/45 pointer-events-none whitespace-nowrap"
              style={{ left: pct(PR - 6, VW), top: pct(PT + 12, VH) }}
            >
              {preset ? preset.quadrant : "Above average on both"}
            </span>
            <span
              className="absolute -translate-x-full -translate-y-1/2 font-mono text-[11px] font-semibold uppercase tracking-[1px] leading-none text-text-primary/50 pointer-events-none whitespace-nowrap"
              style={{ left: pct(PR, VW), top: pct(VH - 11, VH) }}
            >
              {METRIC_LABEL[xKey]} →
            </span>
            <span
              className="absolute -translate-y-1/2 font-mono text-[11px] font-semibold uppercase tracking-[1px] leading-none text-text-primary/50 pointer-events-none whitespace-nowrap"
              style={{ left: pct(PL + 4, VW), top: pct(13, VH) }}
            >
              ↑ {METRIC_LABEL[yKey]}
            </span>

            {/* Player names — one per player, so they glide with their dot and
                fade in/out as the label set changes */}
            {players.map((p, i) => {
              const l = labels.get(i);
              if (!l) return null;
              const show = l.show && inPool(p);
              const lit = focus === i || selected === i;
              return (
                <span
                  key={`lb-${p.side}-${p.name}-${i}`}
                  className={`absolute -translate-y-1/2 font-semibold leading-none whitespace-nowrap pointer-events-none [text-shadow:0_0_3px_var(--sc-bg),0_0_3px_var(--sc-bg),0_0_3px_var(--sc-bg)] motion-reduce:!transition-none ${
                    l.right ? "-translate-x-full" : ""
                  } ${lit ? "text-text-primary" : "text-text-primary/75"}`}
                  style={{
                    left: pct(l.x, VW),
                    top: pct(l.y, VH),
                    fontSize: labelPx,
                    opacity: show ? 1 : 0,
                    transition: `left ${MOVE_MS}ms ${EASE}, top ${MOVE_MS}ms ${EASE}, opacity 300ms ease`,
                  }}
                >
                  {surname(p.name)}
                </span>
              );
            })}
          </div>

          <div className="flex items-center gap-x-3.5 gap-y-1.5 flex-wrap text-[12px] text-text-primary/45">
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-[9px] h-[9px] rounded-full" style={{ background: home }} />
              {homeTeam}
            </span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-[9px] h-[9px] rounded-full" style={{ background: away }} />
              {awayTeam}
            </span>
            <span className="flex items-center gap-[5px] whitespace-nowrap">
              <span className="w-[5px] h-[5px] rounded-full bg-text-primary/40" />
              <span className="w-2.5 h-2.5 rounded-full bg-text-primary/40" />
              Bigger = more minutes
            </span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-3.5 border-t border-dashed border-text-primary/40" />
              Match average
            </span>
          </div>
        </div>

        {/* ── Side panel ── */}
        <div className="flex-[1_1_260px] min-w-0 self-start flex flex-col gap-2.5">
          {cardPlayer && (
            <div className="flex flex-col gap-3 p-3.5 rounded-[10px] bg-text-primary/[0.02] border border-text-primary/[0.06]">
              <span className="font-mono text-[11px] uppercase tracking-[1.2px] text-text-primary/35">
                {selected === null ? "Top on these two stats" : "Selected player"}
              </span>
              <div className="flex items-center gap-2.5 min-w-0">
                <PlayerAvatar
                  key={`${cardPlayer.side}-${cardPlayer.name}`}
                  name={cardPlayer.name}
                  photo={cardPlayer.photo_url ?? null}
                  colour={colourOf(cardPlayer)}
                />
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="text-[15px] font-extrabold leading-[1.1] text-text-primary truncate">
                    {cardPlayer.name}
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-[1px] text-text-primary/40 truncate">
                    {cardPlayer.team} · {cardPlayer.minutes_played}&apos;
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[xKey, yKey].map((k, j) => {
                  const r = rankIn(cardPlayer, k);
                  return (
                    <div
                      key={`${k}-${j}`}
                      className="flex flex-col gap-1.5 p-2.5 rounded-lg bg-text-primary/[0.04] dark:bg-black/30 min-w-0"
                    >
                      <span className="font-mono text-[11px] uppercase tracking-[1px] text-text-primary/40 truncate">
                        {METRIC_SHORT[k]}
                      </span>
                      <span className="font-mono font-black text-[20px] leading-none text-text-primary">
                        {fmt(cardPlayer[k])}
                      </span>
                      <span
                        className={`text-[12px] leading-none ${r <= 3 ? "" : "text-text-primary/40"}`}
                        style={r <= 3 ? { color: colourOf(cardPlayer) } : undefined}
                      >
                        {ordinal(r)} of {players.length} in match
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {boards.map((b, j) => (
              <div
                key={`${b.key}-${j}`}
                className="flex flex-col gap-1 p-3 rounded-[10px] bg-text-primary/[0.02] border border-text-primary/5 min-w-0"
              >
                <span className="font-mono text-[11px] uppercase tracking-[1.2px] leading-[1.3] text-text-primary/40 pb-1">
                  Top {METRIC_SHORT[b.key]}
                </span>
                {b.rows.map((i) => {
                  const p = players[i];
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelected(i)}
                      className="flex items-center gap-[7px] px-1 py-[5px] rounded-[5px] text-left hover:bg-text-primary/[0.04] transition-colors"
                    >
                      <span className="w-[7px] h-[7px] shrink-0 rounded-full" style={{ background: colourOf(p) }} />
                      <span className="flex-1 min-w-0 text-[12px] font-semibold leading-none text-text-primary/85 truncate">
                        {surname(p.name)}
                      </span>
                      <span className="font-mono text-[12px] font-extrabold text-text-primary">{fmt(p[b.key])}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Footnote ── pb-12 reserves the strip for the Shareable share button
          (bottom-right) and the export watermark (bottom-left). */}
      <p className="px-3 @min-[560px]:px-[18px] pb-12 text-[12px] leading-[1.45] text-text-primary/40 text-pretty">
        Tap a dot to see that player&apos;s numbers. Ranks are out of every player who featured in the match.
      </p>
    </div>
  );
}
