"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import type { LastFive } from "@/lib/utils/player-match-series";
import { KeyStatsScroller } from "./key-stats-scroller";

/**
 * One tile in the Key Numbers strip. Everything here is precomputed on the
 * server (see key-stats-strip.tsx) so this component stays a thin, fully
 * serializable interaction layer.
 */
export interface KeyStatTile {
  label: string;
  value: string;
  /**
   * Percentile rank 0..100 against `peerLabel`. Null when the metric has no
   * peer baseline — rate stats (percentiles are volume-based) and players
   * under the 900-minute radar threshold.
   */
  pct: number | null;
  /** Peer group the percentile is measured against, e.g. "78 midfielders". */
  peerLabel: string | null;
  /** Per-90 line under the headline value, e.g. "6.90 per 90". */
  per90: string | null;
  /** Generated read of where this number sits. Always present. */
  note: string;
  /**
   * Per-match values for the last five matches. Null when the metric has no
   * per-match breakdown, or when the player hasn't played five matches yet —
   * the sparkline column is dropped entirely in both cases.
   */
  last5: LastFive | null;
}

/**
 * Evenly spaced tick values, top → bottom. Integer series with a small range
 * get one tick per step so a three-goal axis never labels "1.5"; everything
 * else falls back to top / midpoint / bottom.
 */
function axisTicks(bottom: number, top: number): number[] {
  const span = top - bottom;
  if (Number.isInteger(top) && Number.isInteger(bottom) && span <= 4) {
    return Array.from({ length: span + 1 }, (_, i) => top - i);
  }
  return [top, (top + bottom) / 2, bottom];
}

/**
 * Sparkline over the last five matches. Counts get a zero baseline; the one
 * rate series (pass accuracy) is banded to its own range, so the y-axis is
 * labelled — an unlabelled non-zero baseline would overstate the swing.
 */
function LastFiveChart({ data, colour }: { data: LastFive; colour: string }) {
  const W = 190;
  const H = 56;

  const hi = Math.max(...data.values);
  const lo = Math.min(...data.values);

  // Counts anchor at 0. Rates band around the observed range so an 81→88%
  // move is visible instead of flattened against a 0–100 axis.
  const top = data.isRate ? Math.min(100, hi + 3) : Math.max(hi, 1);
  const bottom = data.isRate ? Math.max(0, lo - 3) : 0;
  const span = top - bottom || 1;

  const step = data.values.length > 1 ? W / (data.values.length - 1) : 0;
  const points = data.values
    .map((v, i) => `${(i * step).toFixed(1)},${(H - ((v - bottom) / span) * H).toFixed(1)}`)
    .join(" ");

  const fmt = (n: number) => (data.isRate ? `${Math.round(n)}%` : Number(n.toFixed(2)).toString());
  const ticks = axisTicks(bottom, top);
  const tickPct = (v: number) => ((top - v) / span) * 100;

  return (
    <div className="flex flex-col gap-2.5">
      <p
        className="font-mono text-[10px] uppercase tracking-[0.14em]"
        style={{ color: "rgba(var(--fs-ink-rgb),0.28)" }}
      >
        Last 5 matches
      </p>

      <div className="flex gap-1.5">
        {/* Y axis. Absolutely positioned rather than justify-between so each
            label centres on its own gridline regardless of tick count. */}
        <div className="relative w-6.5 shrink-0 h-[56px]">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute right-0 font-mono text-[10px] tabular-nums leading-none"
              style={{
                top: `${tickPct(t)}%`,
                transform: "translateY(-50%)",
                color: "rgba(var(--fs-ink-rgb),0.28)",
              }}
            >
              {fmt(t)}
            </span>
          ))}
        </div>

        <div className="flex-1 min-w-0 flex flex-col gap-2.5">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="w-full h-[56px] overflow-visible"
            role="img"
            aria-label={`Last five matches: ${data.values.map((v, i) => `${data.codes[i]} ${fmt(v)}`).join(", ")}`}
          >
            {ticks.map((t) => {
              const y = (H - ((t - bottom) / span) * H).toFixed(1);
              return (
                <line
                  key={t}
                  x1={0}
                  x2={W}
                  y1={y}
                  y2={y}
                  stroke="rgba(var(--fs-ink-rgb),0.07)"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}

            <polyline
              points={points}
              fill="none"
              stroke={colour}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.85}
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          <div
            className="flex justify-between items-center font-mono text-[10px] h-[18px]"
            style={{ color: "rgba(var(--fs-ink-rgb),0.3)" }}
          >
            {data.codes.map((code, i) => {
              const badge = data.badges[i];
              const label = data.opponents[i] ?? code;
              return badge ? (
                <Image
                  key={`${code}-${i}`}
                  src={badge}
                  alt={label}
                  title={label}
                  width={18}
                  height={18}
                  className="object-contain shrink-0"
                />
              ) : (
                <span key={`${code}-${i}`}>{code}</span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Semantic percentile ramp — the same scale on every tile, so a colour means
 * one thing across the whole strip. Green = elite for the role, red = bottom.
 */
function hue(pct: number): string {
  if (pct >= 80) return "#4CAF50";
  if (pct >= 60) return "#8CC152";
  if (pct >= 40) return "#FFC107";
  return "#F4675C";
}

export function KeyStatsTiles({
  stats,
  teamColour,
}: {
  stats: KeyStatTile[];
  teamColour: string;
}) {
  // Open on the metric the player ranks highest in. The drawer is always
  // open (never collapsed), so revealing another stat swaps content rather
  // than pushing the rest of the page around.
  const initial = useMemo(() => {
    let best = 0;
    let bestPct = -1;
    stats.forEach((s, i) => {
      if (s.pct != null && s.pct > bestPct) {
        bestPct = s.pct;
        best = i;
      }
    });
    return best;
  }, [stats]);

  const [selected, setSelected] = useState(initial);
  const sel = stats[selected] ?? stats[0];
  const selColour = sel.pct != null ? hue(sel.pct) : teamColour;

  return (
    <>
      <KeyStatsScroller>
        {stats.map((s, i) => {
          const on = i === selected;
          const colour = s.pct != null ? hue(s.pct) : teamColour;

          return (
            <button
              key={s.label}
              type="button"
              aria-pressed={on}
              // Reveal on hover (and on focus, for keyboard); click is the
              // touch-device path to the same selection.
              onMouseEnter={() => setSelected(i)}
              onFocus={() => setSelected(i)}
              onClick={() => setSelected(i)}
              className="relative shrink-0 min-w-[92px] md:flex-1 md:min-w-0 rounded-xl px-2.5 pt-4 pb-5 text-center cursor-pointer overflow-hidden"
              style={{
                background: on
                  ? "rgba(var(--fs-ink-rgb),0.032)"
                  : "rgba(var(--fs-ink-rgb),0.018)",
                border: "1px solid rgba(var(--fs-ink-rgb),0.05)",
                boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.04)",
                transition: "background 300ms ease",
              }}
            >
              <span
                className="block font-mono font-black text-[22px] leading-none tabular-nums"
                style={{ color: "rgba(var(--fs-ink-rgb),0.9)" }}
              >
                {s.value}
              </span>

              <span
                className="block mt-2.5 font-mono text-[10px] uppercase tracking-[0.09em] whitespace-nowrap overflow-hidden text-ellipsis"
                style={{ color: "rgba(var(--fs-ink-rgb),0.38)" }}
              >
                {s.label}
              </span>

              {/* One hairline of percentile per tile. Absent — not zeroed —
                  when the metric has no peer baseline, so an unranked stat
                  never reads as a bottom-percentile one. */}
              {s.pct != null && (
                <span
                  className="absolute left-2.5 right-2.5 bottom-2 h-[2px] rounded-full overflow-hidden"
                  style={{ background: "rgba(var(--fs-ink-rgb),0.055)" }}
                >
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${s.pct}%`,
                      background: colour,
                      transition: "width 500ms ease",
                    }}
                  />
                </span>
              )}

              {/* Selection ring — the reveal cue. */}
              <span
                aria-hidden
                className="absolute inset-0 rounded-xl pointer-events-none"
                style={{
                  opacity: on ? 1 : 0,
                  border: `1px solid ${colour}`,
                  boxShadow: `0 0 20px ${colour}26`,
                  transition: "opacity 250ms ease",
                }}
              />
            </button>
          );
        })}
      </KeyStatsScroller>

      {/* Detail drawer — always open, content swaps with the revealed tile.
          The third column only exists when the selected stat has five matches
          of history behind it. */}
      <div
        className={`mt-3.5 rounded-xl p-4 md:px-5 grid gap-5 md:gap-7 ${
          sel.last5
            ? "md:grid-cols-[minmax(0,190px)_1fr_minmax(0,218px)]"
            : "md:grid-cols-[minmax(0,190px)_1fr]"
        }`}
        style={{
          background: "rgba(var(--fs-ink-rgb),0.014)",
          border: "1px solid rgba(var(--fs-ink-rgb),0.06)",
          boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.04)",
        }}
      >
        <div className="flex flex-col gap-2">
          <p
            className="font-mono text-[10px] uppercase tracking-[0.16em]"
            style={{ color: "rgba(var(--fs-ink-rgb),0.35)" }}
          >
            {sel.label}
          </p>

          <div className="flex items-baseline gap-2.5">
            <span
              className="font-mono font-black text-[30px] leading-none tabular-nums"
              style={{ color: "rgba(var(--fs-ink-rgb),0.92)" }}
            >
              {sel.value}
            </span>
            {sel.per90 && (
              <span
                className="text-[12px] font-semibold"
                style={{ color: "rgba(var(--fs-ink-rgb),0.4)" }}
              >
                {sel.per90}
              </span>
            )}
          </div>

          {sel.pct != null && (
            <div className="flex items-center gap-2 mt-0.5">
              <span
                className="font-mono font-extrabold text-[12px] px-2 py-1 rounded-md"
                style={{ background: selColour, color: "#12100F" }}
              >
                P{Math.round(sel.pct)}
              </span>
              {sel.peerLabel && (
                <span
                  className="text-[12px] leading-snug"
                  style={{ color: "rgba(var(--fs-ink-rgb),0.45)" }}
                >
                  vs {sel.peerLabel}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2.5">
          {sel.pct != null ? (
            <>
              <p
                className="font-mono text-[10px] uppercase tracking-[0.14em]"
                style={{ color: "rgba(var(--fs-ink-rgb),0.28)" }}
              >
                Percentile position · per-90 volume
              </p>

              {/* Honest scale: the ramp is the 0–100 percentile axis and the
                  marker is this player's rank on it. Nothing here claims to
                  be a measured league distribution. */}
              <div
                className="relative h-[26px] rounded-md overflow-hidden"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(244,103,92,0.20), rgba(255,193,7,0.17) 50%, rgba(76,175,80,0.22))",
                }}
              >
                <span
                  className="absolute top-0 bottom-0 w-[2px]"
                  style={{
                    left: `${sel.pct}%`,
                    transform: "translateX(-50%)",
                    background: "rgba(var(--fs-ink-rgb),0.85)",
                    boxShadow: "0 0 12px rgba(var(--fs-ink-rgb),0.5)",
                    transition: "left 500ms ease",
                  }}
                />
              </div>

              <div
                className="flex justify-between font-mono text-[10px] tracking-[0.1em]"
                style={{ color: "rgba(var(--fs-ink-rgb),0.28)" }}
              >
                <span>LOW</span>
                <span>MEDIAN</span>
                <span>ELITE</span>
              </div>
            </>
          ) : (
            <p
              className="font-mono text-[10px] uppercase tracking-[0.14em]"
              style={{ color: "rgba(var(--fs-ink-rgb),0.28)" }}
            >
              No peer baseline
            </p>
          )}

          <p
            className="text-[12px] leading-relaxed text-pretty"
            style={{ color: "rgba(var(--fs-ink-rgb),0.5)" }}
          >
            {sel.note}
          </p>
        </div>

        {sel.last5 && <LastFiveChart data={sel.last5} colour={selColour} />}
      </div>
    </>
  );
}
