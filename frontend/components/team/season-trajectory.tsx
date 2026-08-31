"use client";

import { useMemo, useState, useId } from "react";
import Link from "next/link";
import type { TeamTrajectoryPoint } from "@/types/team";

interface Props {
  points: TeamTrajectoryPoint[];
  teamName: string;
  teamColour: string | null;
  /** Season this panel is showing, e.g. "2026/27". */
  seasonLabel?: string;
}

type Mode = "position" | "points" | "goals";

const MODES: { key: Mode; label: string; sub: string }[] = [
  { key: "position", label: "Position", sub: "League rank after each match" },
  { key: "points", label: "Points", sub: "Cumulative points pace" },
  { key: "goals", label: "Goal diff", sub: "Cumulative GF − GA" },
];

const RESULT_COLORS = {
  W: "#4ADE80", // Green
  D: "#FBBF24", // Yellow
  L: "#F87171", // Red
};

const VB_W = 820;
const VB_H = 300;
const PAD = { left: 44, right: 16, top: 18, bottom: 38 };
const CHART_W = VB_W - PAD.left - PAD.right;
const CHART_H = VB_H - PAD.top - PAD.bottom;

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]);
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function SeasonTrajectory({ points, teamName, teamColour, seasonLabel = "2025/26" }: Props) {
  const colour = teamColour ?? "#DA291C";
  const [mode, setMode] = useState<Mode>("position");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [focusIdx, setFocusIdx] = useState<number | null>(null);
  const tableId = useId();

  const activeIdx = focusIdx ?? hoverIdx;
  const n = points.length;

  const range = useMemo(() => {
    if (n === 0) return { min: 0, max: 1 };
    if (mode === "position") return { min: 1, max: 20 };
    if (mode === "points") {
      const max = points[n - 1].points;
      return { min: 0, max: Math.max(max, 1) };
    }
    const gds = points.map((p) => p.gd);
    const lo = Math.min(0, ...gds);
    const hi = Math.max(0, ...gds);
    return { min: lo, max: hi === lo ? lo + 1 : hi };
  }, [points, mode, n]);

  const x = (i: number): number =>
    n <= 1 ? PAD.left + CHART_W / 2 : PAD.left + (i / (n - 1)) * CHART_W;

  const y = (p: TeamTrajectoryPoint): number => {
    if (mode === "position") {
      return PAD.top + ((p.position - 1) / 19) * CHART_H;
    }
    const v = mode === "points" ? p.points : p.gd;
    const span = range.max - range.min || 1;
    return PAD.top + (1 - (v - range.min) / span) * CHART_H;
  };

  const linePath = useMemo(() => {
    if (n === 0) return "";
    return points
      .map((p, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(2)} ${y(p).toFixed(2)}`)
      .join(" ");
  }, [points, mode]);

  /* A streak = 3+ consecutive wins. Render a wider, glowing stroke
     over just those segments so they pop out when scanning the line. */
  const streakPaths = useMemo(() => {
    const segs: string[] = [];
    let start = -1;
    for (let i = 0; i <= n; i++) {
      const win = i < n && points[i].result === "W";
      if (win && start === -1) start = i;
      if (!win && start !== -1) {
        if (i - start >= 3) {
          const seg = points
            .slice(start, i)
            .map((p, k) => `${k === 0 ? "M" : "L"} ${x(start + k).toFixed(2)} ${y(p).toFixed(2)}`)
            .join(" ");
          segs.push(seg);
        }
        start = -1;
      }
    }
    return segs;
  }, [points, mode]);

  // Y-axis tick labels per mode
  const yTicks: { value: number; label: string }[] = useMemo(() => {
    if (mode === "position") {
      return [1, 4, 10, 17, 20].map((v) => ({ value: v, label: ordinal(v) }));
    }
    if (mode === "points") {
      const step = Math.max(1, Math.ceil(range.max / 4));
      return [0, step, step * 2, step * 3, range.max].map((v) => ({
        value: v,
        label: String(v),
      }));
    }
    const mid = Math.round((range.min + range.max) / 2);
    return [range.max, mid, range.min].map((v) => ({
      value: v,
      label: v > 0 ? `+${v}` : String(v),
    }));
  }, [mode, range]);

  // X-axis gameweek labels — show every ~5
  const xTickIndices = useMemo(() => {
    if (n === 0) return [];
    if (n <= 6) return points.map((_, i) => i);
    const step = Math.max(1, Math.floor(n / 6));
    const ticks: number[] = [];
    for (let i = 0; i < n; i += step) ticks.push(i);
    if (ticks[ticks.length - 1] !== n - 1) ticks.push(n - 1);
    return ticks;
  }, [n, points]);

  if (n === 0) {
    return (
      <div className="bg-[#0a0a0f] rounded-2xl border border-white/[0.04] px-5 py-10 text-center">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35 mb-2">
          Season Trajectory · {seasonLabel}
        </p>
        <p className="text-white/40 text-sm">No completed matches yet this season.</p>
      </div>
    );
  }

  const first = points[0];
  const last = points[n - 1];
  const positionDelta = first.position - last.position; // positive = climbed
  const peakPosition = Math.min(...points.map((p) => p.position));
  const lowPosition = Math.max(...points.map((p) => p.position));

  const active = activeIdx !== null ? points[activeIdx] : null;
  const activeX = active ? x(activeIdx!) : 0;
  const activeY = active ? y(active) : 0;

  return (
    <div className="bg-[#0a0a0f] rounded-2xl border border-white/[0.04] overflow-hidden relative">
      {/* Ambient glow — same idiom as goal-timing-chart */}
      <div
        className="absolute -top-[60px] -right-[40px] w-[220px] h-[220px] rounded-full pointer-events-none"
        style={{ background: `radial-gradient(circle, ${colour}12 0%, transparent 70%)` }}
      />
      <div
        className="absolute bottom-0 left-0 right-0 h-[2px] pointer-events-none"
        style={{ background: `linear-gradient(90deg, transparent, ${colour}33, transparent)` }}
      />

      {/* Header */}
      <div className="relative z-[1] px-5 pt-5">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35 mb-1.5">
          Season Trajectory · {seasonLabel}
        </p>
        <div className="flex justify-between items-start gap-4 mb-3.5">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight leading-tight">
              {teamName.split(" ")[0]}&apos;s
              <br />
              Season Story
            </h3>
            <p className="text-[10px] text-white/[0.45] font-medium mt-0.5">
              {MODES.find((m) => m.key === mode)?.sub} · {n} match{n === 1 ? "" : "es"} played
            </p>
          </div>
          <div className="flex gap-3 pt-0.5 shrink-0">
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px]" style={{ color: colour }}>
                {ordinal(last.position)}
              </p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">
                Now
              </p>
            </div>
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px] text-white/75">
                {positionDelta === 0
                  ? "—"
                  : positionDelta > 0
                    ? `▲${positionDelta}`
                    : `▼${Math.abs(positionDelta)}`}
              </p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">
                Since GW1
              </p>
            </div>
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px] text-white/75">
                {ordinal(peakPosition)}
              </p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">
                High
              </p>
            </div>
            <div className="text-center">
              <p className="font-mono font-extrabold text-[15px] text-white/75">
                {ordinal(lowPosition)}
              </p>
              <p className="text-[8px] text-white/[0.4] font-semibold uppercase tracking-wider mt-0.5">
                Low
              </p>
            </div>
          </div>
        </div>

        {/* Divider */}
        <div
          className="w-[45px] h-px mb-3"
          style={{ background: `linear-gradient(90deg, ${colour}25, transparent)` }}
        />

        {/* Mode chips */}
        <div
          role="tablist"
          aria-label="Trajectory metric"
          className="flex gap-1.5 mb-3"
        >
          {MODES.map((m) => {
            const active = m.key === mode;
            return (
              <button
                key={m.key}
                role="tab"
                aria-selected={active}
                onClick={() => setMode(m.key)}
                className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors duration-200 border ${
                  active
                    ? "text-white"
                    : "border-white/5 text-white/40 hover:text-white/65 hover:border-white/10"
                }`}
                style={
                  active
                    ? {
                        borderColor: `${colour}55`,
                        background: `${colour}14`,
                        boxShadow: `0 0 14px ${colour}1f`,
                      }
                    : undefined
                }
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart */}
      <div className="relative px-2 sm:px-3 pb-2">
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          preserveAspectRatio="none"
          className="w-full h-auto block motion-safe:[--anim-duration:600ms] motion-reduce:[--anim-duration:0ms]"
          role="img"
          aria-label={`${teamName} ${mode} trajectory across ${n} matches this season`}
        >
          {/* Champions League / Relegation bands (position mode only) */}
          {mode === "position" && (
            <>
              <rect
                x={PAD.left}
                y={PAD.top}
                width={CHART_W}
                height={(3.5 / 19) * CHART_H}
                fill={colour}
                opacity={0.05}
              />
              <text
                x={PAD.left + 6}
                y={PAD.top + 11}
                fill={colour}
                opacity={0.55}
                fontSize="9"
                fontFamily="ui-monospace, monospace"
                fontWeight={700}
                letterSpacing="1.5"
              >
                UCL
              </text>
              <rect
                x={PAD.left}
                y={PAD.top + (16.5 / 19) * CHART_H}
                width={CHART_W}
                height={(2.5 / 19) * CHART_H}
                fill="#ef4444"
                opacity={0.06}
              />
              <text
                x={PAD.left + 6}
                y={PAD.top + (16.5 / 19) * CHART_H + 11}
                fill="#fca5a5"
                opacity={0.55}
                fontSize="9"
                fontFamily="ui-monospace, monospace"
                fontWeight={700}
                letterSpacing="1.5"
              >
                REL
              </text>
            </>
          )}

          {/* Zero baseline for goal-diff mode */}
          {mode === "goals" && range.min < 0 && range.max > 0 && (
            <line
              x1={PAD.left}
              x2={VB_W - PAD.right}
              y1={PAD.top + (range.max / (range.max - range.min)) * CHART_H}
              y2={PAD.top + (range.max / (range.max - range.min)) * CHART_H}
              stroke="white"
              strokeOpacity={0.08}
              strokeDasharray="2 4"
            />
          )}

          {/* Y-axis ticks */}
          {yTicks.map((t) => {
            const yPos =
              mode === "position"
                ? PAD.top + ((t.value - 1) / 19) * CHART_H
                : PAD.top +
                  (1 - (t.value - range.min) / (range.max - range.min || 1)) * CHART_H;
            return (
              <g key={`yt-${t.value}`}>
                <line
                  x1={PAD.left}
                  x2={VB_W - PAD.right}
                  y1={yPos}
                  y2={yPos}
                  stroke="white"
                  strokeOpacity={0.04}
                />
                <text
                  x={PAD.left - 8}
                  y={yPos + 3}
                  fill="white"
                  fillOpacity={0.35}
                  fontSize="10"
                  fontFamily="ui-monospace, monospace"
                  fontWeight={600}
                  textAnchor="end"
                >
                  {t.label}
                </text>
              </g>
            );
          })}

          {/* Streak halo (sits under the main line) */}
          {streakPaths.map((d, i) => (
            <path
              key={`streak-${i}`}
              d={d}
              fill="none"
              stroke={colour}
              strokeOpacity={0.22}
              strokeWidth={10}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {/* Main line */}
          <path
            d={linePath}
            fill="none"
            stroke={colour}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />

          {/* Dots — filled W, D, L outcomes in standard green, yellow, and red */}
          {points.map((p, i) => {
            const cx = x(i);
            const cy = y(p);
            const isActive = i === activeIdx;
            const resColor =
              p.result === "W"
                ? RESULT_COLORS.W
                : p.result === "L"
                  ? RESULT_COLORS.L
                  : RESULT_COLORS.D;

            return (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={isActive ? 5 : 3.5}
                fill={resColor}
                stroke="#0a0a0f"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}

          {/* Active vertical guide */}
          {active && (
            <line
              x1={activeX}
              x2={activeX}
              y1={PAD.top}
              y2={VB_H - PAD.bottom}
              stroke={colour}
              strokeOpacity={0.4}
              strokeDasharray="2 3"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* X-axis gameweek labels */}
          {xTickIndices.map((i) => (
            <text
              key={`xt-${i}`}
              x={x(i)}
              y={VB_H - PAD.bottom + 18}
              fill="white"
              fillOpacity={0.35}
              fontSize="10"
              fontFamily="ui-monospace, monospace"
              fontWeight={600}
              textAnchor="middle"
            >
              GW{points[i].gameweek}
            </text>
          ))}
        </svg>

        {/* Hit-area links — invisible 44px-wide touch targets that
            navigate to the match page on click. Hover/focus still
            drives the tooltip preview. */}
        <div
          className="absolute inset-0 pointer-events-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {points.map((p, i) => {
            const leftPct = (x(i) / VB_W) * 100;
            return (
              <Link
                key={i}
                href={`/match/${p.match_slug}`}
                aria-label={`Open match page: Gameweek ${p.gameweek}, ${
                  p.is_home ? "home vs" : "away at"
                } ${p.opponent}, ${
                  p.result === "W" ? "won" : p.result === "L" ? "lost" : "drew"
                } ${p.goals_for}-${p.goals_against}. Position after match: ${ordinal(p.position)}`}
                onMouseEnter={() => setHoverIdx(i)}
                onFocus={() => setFocusIdx(i)}
                onBlur={() => setFocusIdx(null)}
                className="pointer-events-auto absolute -translate-x-1/2 top-0 bottom-0 w-11 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-0 rounded-md cursor-pointer"
                style={{
                  left: `${leftPct}%`,
                  // @ts-expect-error - CSS var for focus ring
                  "--tw-ring-color": colour,
                }}
              />
            );
          })}
        </div>

        {/* Tooltip card */}
        {active && (
          <div
            className="absolute pointer-events-none z-10 -translate-x-1/2 -translate-y-full"
            style={{
              // Clamp horizontal position so the tooltip never escapes the
              // chart container. 116px ≈ half the tooltip's max width (220px)
              // + 6px breathing room from the container's inner edge.
              left: `clamp(116px, ${(activeX / VB_W) * 100}%, calc(100% - 116px))`,
              top: `${(activeY / VB_H) * 100}%`,
              marginTop: "-12px",
            }}
          >
            <div
              className="bg-black/95 backdrop-blur-sm rounded-lg px-3 py-2 min-w-[180px] max-w-[220px] shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
              style={{ border: `1px solid ${colour}44` }}
            >
              <div className="flex items-center justify-between gap-3 mb-1.5">
                <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-white/45">
                  GW{active.gameweek} · {formatDate(active.match_date)}
                </span>
                <span
                  className="font-mono text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded"
                  style={{
                    background:
                      active.result === "W"
                        ? "rgba(74, 222, 128, 0.18)"
                        : active.result === "L"
                          ? "rgba(248, 113, 113, 0.18)"
                          : "rgba(251, 191, 36, 0.15)",
                    color:
                      active.result === "W"
                        ? RESULT_COLORS.W
                        : active.result === "L"
                          ? RESULT_COLORS.L
                          : RESULT_COLORS.D,
                  }}
                >
                  {active.result}
                </span>
              </div>
              <div className="flex items-center gap-2 mb-1.5">
                {active.opponent_badge && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={active.opponent_badge}
                    alt=""
                    width={16}
                    height={16}
                    className="rounded-sm shrink-0"
                  />
                )}
                <span className="text-[12px] font-semibold text-white/90 leading-tight">
                  {active.is_home ? "vs" : "@"} {active.opponent}
                </span>
                <span className="font-mono text-[12px] font-extrabold text-white ml-auto">
                  {active.goals_for}–{active.goals_against}
                </span>
              </div>
              <div className="flex items-center gap-3 pt-1 border-t border-white/[0.06]">
                <span className="font-mono text-[10px] text-white/55">
                  <span className="text-white/35">Pos</span>{" "}
                  <span className="text-white font-bold">{ordinal(active.position)}</span>
                </span>
                <span className="font-mono text-[10px] text-white/55">
                  <span className="text-white/35">Pts</span>{" "}
                  <span className="text-white font-bold">{active.points}</span>
                </span>
                <span className="font-mono text-[10px] text-white/55">
                  <span className="text-white/35">GD</span>{" "}
                  <span className="text-white font-bold">
                    {active.gd > 0 ? `+${active.gd}` : active.gd}
                  </span>
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="relative z-[1] px-5 pb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <LegendDot label="Win" colour={RESULT_COLORS.W} />
        <LegendDot label="Draw" colour={RESULT_COLORS.D} />
        <LegendDot label="Loss" colour={RESULT_COLORS.L} />
        {streakPaths.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block w-5 h-[3px] rounded-full"
              style={{ background: colour, boxShadow: `0 0 8px ${colour}` }}
              aria-hidden
            />
            <span className="font-mono text-[9px] font-semibold uppercase tracking-wider text-white/55">
              Win streak
            </span>
          </span>
        )}
      </div>

      {/* Accessible table fallback — same data, sortable by screen reader users. */}
      <details className="relative z-[1] px-5 pb-5 group">
        <summary className="cursor-pointer font-mono text-[10px] font-bold uppercase tracking-wider text-white/45 hover:text-white/70 transition-colors list-none flex items-center gap-1.5">
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            className="transition-transform group-open:rotate-90"
            aria-hidden
          >
            <path d="M3 2L7 5L3 8" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          View as table
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table
            id={tableId}
            className="w-full text-[11px] border-collapse"
            aria-label={`${teamName} season trajectory data`}
          >
            <thead>
              <tr className="text-white/40 font-mono uppercase tracking-wider text-[9px]">
                <th scope="col" className="text-left py-2 pr-3 font-semibold">GW</th>
                <th scope="col" className="text-left py-2 pr-3 font-semibold">Date</th>
                <th scope="col" className="text-left py-2 pr-3 font-semibold">Opponent</th>
                <th scope="col" className="text-center py-2 pr-3 font-semibold">Result</th>
                <th scope="col" className="text-right py-2 pr-3 font-semibold">Pts</th>
                <th scope="col" className="text-right py-2 pr-3 font-semibold">GD</th>
                <th scope="col" className="text-right py-2 font-semibold">Pos</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {points.map((p) => (
                <tr key={p.lens_match_id} className="border-t border-white/[0.04]">
                  <td className="py-1.5 pr-3 text-white/55">{p.gameweek}</td>
                  <td className="py-1.5 pr-3 text-white/55">{formatDate(p.match_date)}</td>
                  <td className="py-1.5 pr-3 text-white/85">
                    <span className="inline-flex items-center gap-1.5 align-middle">
                      {p.opponent_badge ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.opponent_badge}
                          alt=""
                          width={14}
                          height={14}
                          className="rounded-sm shrink-0"
                        />
                      ) : (
                        <span className="w-3.5 h-3.5 shrink-0" aria-hidden />
                      )}
                      <Link
                        href={`/team/${p.opponent_slug}`}
                        className="hover:text-white focus:outline-none focus-visible:underline underline-offset-2 hover:underline transition-colors rounded-sm"
                        style={{ textDecorationColor: `${colour}aa` }}
                        aria-label={`Open ${p.opponent} team page`}
                      >
                        {p.opponent}
                      </Link>
                      {!p.is_home && (
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.0"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="lucide lucide-plane-icon lucide-plane text-white/40 ml-0.5 inline shrink-0"
                          aria-hidden="true"
                        >
                          <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
                        </svg>
                      )}
                    </span>
                  </td>
                  <td className="py-1.5 pr-3 text-center">
                    <span
                      className="inline-block min-w-[42px] px-1.5 py-0.5 rounded font-bold text-[10px]"
                      style={{
                        background:
                          p.result === "W"
                            ? "rgba(74, 222, 128, 0.14)"
                            : p.result === "L"
                              ? "rgba(248, 113, 113, 0.14)"
                              : "rgba(251, 191, 36, 0.08)",
                        color:
                          p.result === "W"
                            ? RESULT_COLORS.W
                            : p.result === "L"
                              ? RESULT_COLORS.L
                              : RESULT_COLORS.D,
                      }}
                    >
                      {p.result} {p.goals_for}-{p.goals_against}
                    </span>
                  </td>
                  <td className="py-1.5 pr-3 text-right text-white/85">{p.points}</td>
                  <td className="py-1.5 pr-3 text-right text-white/85">
                    {p.gd > 0 ? `+${p.gd}` : p.gd}
                  </td>
                  <td className="py-1.5 text-right text-white font-bold">{ordinal(p.position)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function LegendDot({
  label,
  colour,
}: {
  label: string;
  colour: string;
}) {
  const size = 8;
  return (
    <span className="flex items-center gap-1.5">
      <svg width={size + 2} height={size + 2} viewBox={`0 0 ${size + 2} ${size + 2}`} aria-hidden>
        <circle cx={(size + 2) / 2} cy={(size + 2) / 2} r={size / 2} fill={colour} />
      </svg>
      <span className="font-mono text-[9px] font-semibold uppercase tracking-wider text-white/55">
        {label}
      </span>
    </span>
  );
}
