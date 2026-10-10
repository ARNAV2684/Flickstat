"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import type { PressingBoardRow } from "@/types/team";
import {
  METRIC_LABEL,
  QUADRANT_LABEL,
  extent,
  format,
  metricRank,
  metricValue,
  ordinal,
  plot,
  quadrantOf,
  sortByMetric,
  summary,
  type Metric,
  type Quadrant,
} from "./team-pressing-board-model";

interface Props {
  rows: PressingBoardRow[];
  teamColour: string;
  seasonLabel: string;
  competitionName: string;
}

/**
 * PRESSING BOARD — how hard this club presses, and how high.
 *
 * NO PITCH STRIP. The design drew the league on a pitch of aspect ratio
 * 680/120, which is 5.7:1 and already not a pitch; inside a phone-width card
 * it became a 58px sliver with two markers in it. The information in that
 * strip is one number per club, and it is on the chart's x axis instead.
 *
 * THE CHART IS A QUADRANT, because the two measures disagree. Press height
 * says WHERE a side defends and PPDA says how hard they go once there, and
 * across LaLiga this season the two rankings correlate at 0.428. A single
 * ranked bar chart would have to pick one and would then describe Real Madrid
 * (2nd for height, 15th for PPDA) as an aggressive pressing side. Plotting
 * both puts each club in a style rather than a position, and a square chart
 * survives a phone where a 5.7:1 strip cannot.
 *
 * The y axis is inverted so that "up" means "presses harder", because a LOW
 * PPDA is the aggressive end and a chart where the best sit at the bottom
 * misleads whatever the axis label says.
 */
export function TeamPressingBoard({
  rows,
  teamColour,
  seasonLabel,
  competitionName,
}: Props) {
  const [metric, setMetric] = useState<Metric>("ppda");
  const [hover, setHover] = useState<string | null>(null);

  const heightExtent = useMemo(() => extent(rows, "height"), [rows]);
  const ppdaExtent = useMemo(() => extent(rows, "ppda"), [rows]);
  const points = useMemo(
    () =>
      heightExtent && ppdaExtent ? plot(rows, heightExtent, ppdaExtent) : [],
    [rows, heightExtent, ppdaExtent],
  );
  const ordered = useMemo(() => sortByMetric(rows, metric), [rows, metric]);
  const sentence = useMemo(() => summary(rows, competitionName), [rows, competitionName]);

  const me = rows.find((r) => r.is_focus);
  if (!me || rows.length === 0 || !heightExtent || !ppdaExtent) return null;

  const lit = hover ?? me.lens_team_id;
  const litRow = rows.find((r) => r.lens_team_id === lit);
  const litQuadrant: Quadrant | null = litRow
    ? quadrantOf(litRow, heightExtent, ppdaExtent)
    : null;

  /* pb-12 keeps a 48px strip clear along the bottom. Shareable's share
     button sits inside this card's own bottom-right corner, and the export
     draws a watermark bottom-left; without the strip the button lands on
     the last row. Same reservation as press-height-table and foul-matrix. */
  return (
    <div className="@container rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] overflow-hidden pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-start gap-4 border-b border-white/[0.05] px-[14px] py-4 @min-[560px]:px-[18px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/35">
            Pressing · {seasonLabel}
          </span>
          <span className="text-[18px] font-extrabold leading-tight text-white/90">
            How {me.name} press
          </span>
          <span className="text-[12px] text-white/40">
            Intensity against height · every club in {competitionName}
          </span>
        </div>

        <div className="flex gap-4 @min-[560px]:gap-5">
          <Stat value={me.ppda.toFixed(2)} label="PPDA" colour={teamColour} />
          <Stat value={ordinal(me.ppda_rank)} label="Intensity" />
          {me.press_height !== null && (
            <Stat value={`${me.press_height.toFixed(1)}m`} label="Height" />
          )}
        </div>
      </div>

      {sentence && (
        <p className="px-[14px] pt-4 text-[14px] leading-[1.45] text-white/70 text-pretty @min-[560px]:px-[18px]">
          {sentence}
        </p>
      )}

      {/* SIDE BY SIDE ONCE THE CARD IS WIDE ENOUGH. The chart and the table
          answer the same question in two ways, so on a desktop they belong
          beside each other rather than stacked into a card tall enough to
          need scrolling past. A CONTAINER query, not a viewport one: the
          card is also rendered half-width elsewhere, and what matters is
          how much room this card has, not how wide the window is. */}
      <div className="@min-[880px]:flex @min-[880px]:items-start">
        <div className="min-w-0 @min-[880px]:w-[50%] @min-[880px]:shrink-0">
        {/* The quadrant */}
        <div className="px-[14px] pb-2 pt-3.5 @min-[560px]:px-[18px]">
          <Quadrants
            points={points}
            lit={lit}
            teamColour={teamColour}
            onHover={setHover}
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/30">
              Deeper line
            </span>
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/30">
              Higher line
            </span>
          </div>

          {litRow && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-black/25 px-3 py-2">
              <span className="text-[12.5px] font-bold text-white">
                {litRow.name}
              </span>
              <span className="font-mono text-[11px] text-white/55">
                {litRow.ppda.toFixed(2)} PPDA ({ordinal(litRow.ppda_rank)})
              </span>
              {litRow.press_height !== null && litRow.height_rank !== null && (
                <span className="font-mono text-[11px] text-white/55">
                  {litRow.press_height.toFixed(1)} m ({ordinal(litRow.height_rank)})
                </span>
              )}
              <span className="flex-1" />
              {litQuadrant && (
                <span
                  className="rounded-[5px] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em]"
                  style={{
                    background: `${teamColour}24`,
                    color: "rgba(255,255,255,0.8)",
                  }}
                >
                  {QUADRANT_LABEL[litQuadrant]}
                </span>
              )}
            </div>
          )}
        </div>
        </div>

        <div className="min-w-0 flex-1">

        {/* Sort toggle */}
        <div className="flex flex-wrap items-center gap-2.5 px-[14px] py-3 @min-[560px]:px-[18px]">
          <div className="flex rounded-full border border-white/[0.08] bg-black/35 p-[3px]">
            {(["ppda", "height"] as Metric[]).map((m) => {
              const on = metric === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetric(m)}
                  aria-pressed={on}
                  className={`whitespace-nowrap rounded-full px-[13px] py-[7px] text-[11px] font-semibold transition-colors ${
                    on ? "bg-white/10 text-white" : "text-white/45 hover:text-white/70"
                  }`}
                >
                  {METRIC_LABEL[m]}
                </button>
              );
            })}
          </div>
          <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-white/30">
            {metric === "ppda" ? "Lower is more intense" : "Metres from own goal"}
          </span>
        </div>

        {/* The table */}
        <div className="flex flex-col gap-px px-2 pb-4">
          {ordered.map((row) => {
            const value = metricValue(row, metric);
            const rank = metricRank(row, metric);
            const isLit = row.lens_team_id === lit;
            const e = metric === "ppda" ? ppdaExtent : heightExtent;

            /* Bars run from worst to best, so a longer bar always means a
               stronger number whichever measure is selected. */
            const t =
              value === null || e.max === e.min
                ? 0
                : metric === "ppda"
                  ? (e.max - value) / (e.max - e.min)
                  : (value - e.min) / (e.max - e.min);

            return (
              <Link
                key={row.lens_team_id}
                href={`/team/${row.normalized_name.replace(/ /g, "-")}`}
                onPointerEnter={(ev) => {
                  if (ev.pointerType === "mouse") setHover(row.lens_team_id);
                }}
                onPointerLeave={(ev) => {
                  if (ev.pointerType === "mouse") setHover(null);
                }}
                className="grid grid-cols-[18px_minmax(0,1fr)_minmax(40px,2fr)_38px] items-center gap-2 rounded-[7px] px-2 py-[7px] transition-colors @min-[560px]:grid-cols-[22px_minmax(0,160px)_minmax(60px,1fr)_42px_46px] @min-[560px]:gap-2.5"
                style={{
                  background: row.is_focus
                    ? `${teamColour}1f`
                    : isLit
                      ? "rgba(255,255,255,0.05)"
                      : "transparent",
                }}
              >
                <span className="text-right font-mono text-[10.5px] font-bold text-white/30">
                  {rank ?? "–"}
                </span>

                <span className="flex min-w-0 items-center gap-1.5">
                  {row.badge_url && (
                    <Image
                      src={row.badge_url}
                      alt=""
                      width={16}
                      height={16}
                      className="h-4 w-4 shrink-0 object-contain"
                    />
                  )}
                  <span
                    className="truncate text-[12.5px] font-semibold"
                    style={{
                      color: row.is_focus ? teamColour : "rgba(255,255,255,0.72)",
                    }}
                  >
                    {row.name}
                  </span>
                </span>

                <span className="relative h-[6px] rounded-full bg-white/[0.04]">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(2, t * 100)}%`,
                      background: row.is_focus
                        ? teamColour
                        : isLit
                          ? "rgba(255,255,255,0.75)"
                          : "rgba(255,255,255,0.16)",
                    }}
                  />
                </span>

                <span
                  className="text-right font-mono text-[12px] font-extrabold"
                  style={{
                    color: row.is_focus ? teamColour : "rgba(255,255,255,0.6)",
                  }}
                >
                  {format(value, metric)}
                </span>

                {/* The other measure, so the disagreement is visible in the
                    table too and not only on the chart. */}
                <span className="hidden text-right font-mono text-[10.5px] text-white/35 @min-[560px]:block">
                  {metric === "ppda"
                    ? row.press_height !== null
                      ? `${row.press_height.toFixed(1)}m`
                      : "–"
                    : row.ppda.toFixed(2)}
                </span>
              </Link>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
}

function Stat({
  value,
  label,
  colour,
}: {
  value: string;
  label: string;
  colour?: string;
}) {
  return (
    <div className="flex flex-col items-end gap-[5px]">
      <span
        className="font-mono text-[18px] font-black leading-none"
        style={{ color: colour ?? "#fff" }}
      >
        {value}
      </span>
      <span className="whitespace-nowrap font-mono text-[8.5px] uppercase tracking-[0.1em] text-white/35">
        {label}
      </span>
    </div>
  );
}

/* ── The quadrant chart ───────────────────────────────────────────────── */

const VB = 400;
const PAD = 26;

function Quadrants({
  points,
  lit,
  teamColour,
  onHover,
}: {
  points: ReturnType<typeof plot>;
  lit: string;
  teamColour: string;
  onHover: (id: string | null) => void;
}) {
  const span = VB - PAD * 2;
  const at = (t: number) => PAD + t * span;

  return (
    <div className="relative overflow-hidden rounded-[10px] border border-white/[0.06] bg-[#0a0a0a]">
      <svg
        viewBox={`0 0 ${VB} ${VB}`}
        className="block w-full"
        style={{ aspectRatio: "1 / 1" }}
        role="img"
        aria-label="Pressing intensity against the height each club defends at"
      >
        {/* Median crosshairs. Everything is placed against the division's own
            middle, so the quadrants move with the league rather than sitting
            on numbers somebody picked. */}
        <line
          x1={at(0.5)}
          y1={PAD - 8}
          x2={at(0.5)}
          y2={VB - PAD + 8}
          stroke="rgba(255,255,255,0.12)"
          strokeDasharray="3 4"
        />
        <line
          x1={PAD - 8}
          y1={at(0.5)}
          x2={VB - PAD + 8}
          y2={at(0.5)}
          stroke="rgba(255,255,255,0.12)"
          strokeDasharray="3 4"
        />

        {points.map(({ row, x, y }) => {
          const isLit = row.lens_team_id === lit;
          const r = row.is_focus ? 15 : isLit ? 14 : 11;
          return (
            <g
              key={row.lens_team_id}
              style={{ cursor: "pointer" }}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") onHover(row.lens_team_id);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse") onHover(null);
              }}
              onClick={() => onHover(row.lens_team_id)}
              opacity={isLit || row.is_focus ? 1 : 0.55}
            >
              <title>{`${row.name}: ${row.ppda.toFixed(2)} PPDA, ${row.press_height?.toFixed(1) ?? "?"} m`}</title>
              <circle
                cx={at(x)}
                cy={at(y)}
                r={r + 3}
                fill="#0a0a0a"
                stroke={row.is_focus ? teamColour : "rgba(255,255,255,0.18)"}
                strokeWidth={row.is_focus ? 2 : 1}
              />
              {row.badge_url ? (
                <image
                  href={row.badge_url}
                  x={at(x) - r}
                  y={at(y) - r}
                  width={r * 2}
                  height={r * 2}
                  preserveAspectRatio="xMidYMid meet"
                />
              ) : (
                <circle
                  cx={at(x)}
                  cy={at(y)}
                  r={r * 0.6}
                  fill={row.colour_primary ?? "rgba(255,255,255,0.3)"}
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Labels are HTML over the SVG so they stay readable at any width. */}
      <span className="pointer-events-none absolute left-2.5 top-2 max-w-[42%] font-mono text-[8.5px] uppercase leading-tight tracking-[0.1em] text-white/30">
        Deep but aggressive
      </span>
      <span className="pointer-events-none absolute right-2.5 top-2 max-w-[42%] text-right font-mono text-[8.5px] uppercase leading-tight tracking-[0.1em] text-white/30">
        High press
      </span>
      <span className="pointer-events-none absolute bottom-2 left-2.5 max-w-[42%] font-mono text-[8.5px] uppercase leading-tight tracking-[0.1em] text-white/30">
        Low block
      </span>
      <span className="pointer-events-none absolute bottom-2 right-2.5 max-w-[42%] text-right font-mono text-[8.5px] uppercase leading-tight tracking-[0.1em] text-white/30">
        High line, patient
      </span>

      <span className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 font-mono text-[8px] uppercase tracking-[0.12em] text-white/20">
        Presses harder
      </span>
    </div>
  );
}
