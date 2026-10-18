"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import type { FoulBoardRow } from "@/types/team";
import {
  FOUL_QUADRANT,
  byHeight,
  byRate,
  comparison,
  extent,
  leagueAverage,
  nearest,
  ordinal,
  plot,
  quadrantOf,
  type FoulQuadrant,
} from "./team-foul-board-model";

interface Props {
  rows: FoulBoardRow[];
  teamColour: string;
  seasonLabel: string;
  competitionName: string;
}

const QUADRANT_ORDER: FoulQuadrant[] = [
  "aggressive",
  "clean",
  "physical",
  "passive",
];

/**
 * FOUL DNA — how often a club fouls, and how far up the pitch.
 *
 * Same chart family as the pressing card on purpose: crests on a quadrant,
 * boundaries on the division's own medians, a square plot that survives a
 * phone. Two cards that answer "what kind of defensive side is this" should
 * look like siblings rather than two unrelated inventions.
 *
 * THESE ARE FOULS COMMITTED. WhoScored writes two rows per foul, one for the
 * offender and one for the player fouled; counting both, as the existing
 * materialised view does, doubles every club's total and averages the two
 * mirrored pitch frames into a number near the halfway line for everyone.
 * The offender is the `Unsuccessful` row, which was established from cards
 * rather than from the naming. See migration 0142.
 */
export function TeamFoulBoard({
  rows,
  teamColour,
  seasonLabel,
  competitionName,
}: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const [quadrant, setQuadrant] = useState<FoulQuadrant | null>(null);

  const heightExtent = useMemo(() => extent(rows, byHeight), [rows]);
  const rateExtent = useMemo(() => extent(rows, byRate), [rows]);
  const points = useMemo(
    () => (heightExtent && rateExtent ? plot(rows, heightExtent, rateExtent) : []),
    [rows, heightExtent, rateExtent],
  );
  const average = useMemo(() => leagueAverage(rows), [rows]);
  /* Most fouls first, which is the measure the rank column is on. The RPC
     already returns them this way; sorting here means the table cannot be
     wrong if that ever changes. */
  const ranked = useMemo(
    () => [...rows].sort((a, b) => b.fouls_per_match - a.fouls_per_match),
    [rows],
  );

  const me = rows.find((r) => r.is_focus);
  if (!me || !heightExtent || !rateExtent) return null;

  const shown = rows.find((r) => r.lens_team_id === picked) ?? me;
  const quad = quadrantOf(shown, heightExtent, rateExtent);
  const neighbours = nearest(rows, shown, heightExtent, rateExtent);
  const versus = comparison(shown, me);

  const counts = QUADRANT_ORDER.map((q) => ({
    id: q,
    label: FOUL_QUADRANT[q].label,
    n: rows.filter((r) => quadrantOf(r, heightExtent, rateExtent) === q).length,
  }));

  /* pb-9 plus the last panel's own 14px margin clears the ~48px strip
     Shareable needs along the bottom: the share button sits inside this
     card's bottom-right corner, and the export draws a watermark on the
     left. Same reservation as press-height-table, sized for the margin. */
  return (
    <div className="@container rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] overflow-hidden pb-9">
      {/* Header */}
      <div className="flex flex-wrap items-start gap-4 border-b border-white/[0.05] px-[14px] py-4 @min-[560px]:px-[18px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/35">
            Foul DNA · {seasonLabel}
          </span>
          <span className="text-[18px] font-extrabold leading-tight text-white/90">
            How {me.name} foul
          </span>
          <span className="text-[12px] text-white/40">
            Fouls committed against where they happen · {competitionName}
          </span>
        </div>

        <div className="flex gap-4 @min-[560px]:gap-5">
          <Stat
            value={me.fouls_per_match.toFixed(1)}
            label="Per match"
            colour={teamColour}
          />
          <Stat value={ordinal(me.fouls_rank)} label="Most fouls" />
          <Stat value={`${me.foul_height.toFixed(1)}m`} label="Height" />
        </div>
      </div>

      {/* SIDE BY SIDE ONCE THE CARD IS WIDE ENOUGH. The chart is the overview and the panel is the detail of whichever club is selected, which is a reading order that works left to right as readily as top to bottom. A CONTAINER
          query, not a viewport one: what matters is the room this card has,
          not how wide the window is. */}
      <div className="@min-[880px]:flex @min-[880px]:items-start">
        <div className="min-w-0 @min-[880px]:w-[52%] @min-[880px]:shrink-0">
        {/* Quadrant filters */}
        <div className="flex flex-wrap gap-[5px] px-[14px] pt-3.5 @min-[560px]:px-[18px]">
          {([null, ...QUADRANT_ORDER] as (FoulQuadrant | null)[]).map((q) => {
            const on = quadrant === q;
            const label = q ? FOUL_QUADRANT[q].label : "All clubs";
            const n = q ? counts.find((c) => c.id === q)?.n ?? 0 : rows.length;
            return (
              <button
                key={q ?? "all"}
                type="button"
                onClick={() => setQuadrant(on ? null : q)}
                aria-pressed={on}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-[6px] transition-colors ${
                  on
                    ? "border-white/[0.16] bg-white/[0.08]"
                    : "border-white/[0.06] hover:border-white/[0.18]"
                }`}
              >
                <span
                  className={`text-[11px] font-semibold ${
                    on ? "text-white" : "text-white/55"
                  }`}
                >
                  {label}
                </span>
                <span className="font-mono text-[10px] text-white/35">{n}</span>
              </button>
            );
          })}
        </div>

        {/* The quadrant chart */}
        <div className="px-[14px] pb-2 pt-3 @min-[560px]:px-[18px]">
          <Chart
            points={points}
            picked={shown.lens_team_id}
            quadrant={quadrant}
            heightExtent={heightExtent}
            rateExtent={rateExtent}
            teamColour={teamColour}
            onPick={setPicked}
          />

          <div className="mt-2 flex items-center justify-between">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/30">
              Fouls deeper
            </span>
            {average !== null && (
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/25">
                League average {average.toFixed(1)} per match
              </span>
            )}
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/30">
              Fouls higher
            </span>
          </div>
        </div>
        </div>
        <div className="min-w-0 flex-1">
        {/* Profile of whichever club is selected */}
        <div className="m-[14px] mt-2 flex flex-col gap-3 rounded-[10px] border border-white/[0.05] bg-white/[0.02] p-3.5 @min-[560px]:m-[18px] @min-[560px]:mt-2">
          <div className="flex flex-wrap items-center gap-2">
            {shown.badge_url && (
              <Image
                src={shown.badge_url}
                alt=""
                width={20}
                height={20}
                className="h-5 w-5 shrink-0 object-contain"
              />
            )}
            <span
              className="text-[14px] font-extrabold leading-none"
              style={{ color: shown.is_focus ? teamColour : "#fff" }}
            >
              {shown.name}
            </span>
            <span
              className="rounded-[5px] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-white/80"
              style={{ background: `${teamColour}24` }}
            >
              {FOUL_QUADRANT[quad].label}
            </span>
            {!shown.is_focus && (
              <button
                type="button"
                onClick={() => setPicked(null)}
                className="ml-auto text-[11px] font-semibold"
                style={{ color: teamColour }}
              >
                Back to {me.name}
              </button>
            )}
          </div>

          <p className="text-[12.5px] leading-[1.45] text-white/60">
            {FOUL_QUADRANT[quad].blurb}
            {versus ? ` ${versus}` : ""}
          </p>

          <div className="grid grid-cols-2 gap-1.5">
            <Tile
              label="Fouls per match"
              value={shown.fouls_per_match.toFixed(1)}
              note={`${ordinal(shown.fouls_rank)} most`}
            />
            <Tile
              label="Average height"
              value={`${shown.foul_height.toFixed(1)}m`}
              note={`${ordinal(shown.height_rank)} highest`}
            />
          </div>

          <div className="flex flex-col gap-1 border-t border-white/[0.05] pt-3">
            <span className="pb-1 font-mono text-[9px] uppercase tracking-[0.15em] text-white/30">
              Closest profiles
            </span>
            <div className="flex flex-wrap gap-1.5">
              {neighbours.map((n) => (
                <button
                  key={n.lens_team_id}
                  type="button"
                  onClick={() => setPicked(n.lens_team_id)}
                  className="flex items-center gap-1.5 rounded-full border border-white/[0.06] px-2.5 py-1.5 transition-colors hover:border-white/20"
                >
                  {n.badge_url && (
                    <Image
                      src={n.badge_url}
                      alt=""
                      width={14}
                      height={14}
                      className="h-3.5 w-3.5 shrink-0 object-contain"
                    />
                  )}
                  <span className="text-[11px] font-semibold text-white/70">
                    {n.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Only worth offering for another club: the focus club IS this page. */}
          {!shown.is_focus && (
            <Link
              href={`/team/${shown.normalized_name.replace(/ /g, "-")}`}
              className="self-start font-mono text-[9.5px] uppercase tracking-[0.12em] text-orange-500 hover:underline"
            >
              Open {shown.name}
            </Link>
          )}
        </div>

        {/* THE WHOLE DIVISION, RANKED. The chart says where a club sits; the
            table says who else is there and by how much, which is the question
            the chart always provokes. It also gives the right-hand column the
            height of the chart beside it, so the card does not end in the void
            that pairing two cards of different heights used to leave. */}
        <div className="flex flex-col gap-px px-2 pb-2">
          {ranked.map((row) => {
            const on = row.lens_team_id === shown.lens_team_id;
            const muted =
              quadrant !== null &&
              quadrantOf(row, heightExtent, rateExtent) !== quadrant;
            const t =
              rateExtent.max === rateExtent.min
                ? 0
                : (row.fouls_per_match - rateExtent.min) /
                  (rateExtent.max - rateExtent.min);

            return (
              <button
                key={row.lens_team_id}
                type="button"
                onClick={() => setPicked(row.lens_team_id)}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setPicked(row.lens_team_id);
                }}
                className="grid grid-cols-[18px_minmax(0,1fr)_minmax(40px,2fr)_42px] items-center gap-2 rounded-[7px] px-2 py-[6px] text-left transition-colors @min-[560px]:grid-cols-[22px_minmax(0,150px)_minmax(60px,1fr)_46px_44px] @min-[560px]:gap-2.5"
                style={{
                  background: row.is_focus
                    ? `${teamColour}1f`
                    : on
                      ? "rgba(255,255,255,0.05)"
                      : "transparent",
                  opacity: muted ? 0.3 : 1,
                }}
              >
                <span className="text-right font-mono text-[10.5px] font-bold text-white/30">
                  {row.fouls_rank}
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

                {/* A longer bar is more fouls, which is the measure the rank
                    is on. No judgement is implied either way. */}
                <span className="relative h-[6px] rounded-full bg-white/[0.04]">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(t * 100, 3)}%`,
                      background: row.is_focus
                        ? teamColour
                        : on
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
                  {row.fouls_per_match.toFixed(1)}
                </span>

                {/* Height alongside, so the two measures of the chart are both
                    in the table and not only on it. */}
                <span className="hidden text-right font-mono text-[10.5px] text-white/35 @min-[560px]:block">
                  {row.foul_height.toFixed(1)}m
                </span>
              </button>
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

function Tile({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 overflow-hidden rounded-lg bg-black/30 p-2.5">
      <span className="truncate font-mono text-[8.5px] uppercase tracking-[0.1em] text-white/35">
        {label}
      </span>
      <span className="font-mono text-[18px] font-black leading-none text-white">
        {value}
      </span>
      <span className="truncate font-mono text-[9px] text-white/35">{note}</span>
    </div>
  );
}

/* ── The chart ────────────────────────────────────────────────────────── */

const VB = 400;
const PAD = 26;

function Chart({
  points,
  picked,
  quadrant,
  heightExtent,
  rateExtent,
  teamColour,
  onPick,
}: {
  points: ReturnType<typeof plot>;
  picked: string;
  quadrant: FoulQuadrant | null;
  heightExtent: ReturnType<typeof extent>;
  rateExtent: ReturnType<typeof extent>;
  teamColour: string;
  onPick: (id: string) => void;
}) {
  const at = (t: number) => PAD + t * (VB - PAD * 2);

  return (
    <div className="relative overflow-hidden rounded-[10px] border border-white/[0.06] bg-[#0a0a0a]">
      <svg
        viewBox={`0 0 ${VB} ${VB}`}
        className="block w-full"
        style={{ aspectRatio: "1 / 1" }}
        role="img"
        aria-label="Fouls committed per match against how far up the pitch they happen"
      >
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
          const isPicked = row.lens_team_id === picked;
          const muted =
            quadrant !== null &&
            heightExtent !== null &&
            rateExtent !== null &&
            quadrantOf(row, heightExtent, rateExtent) !== quadrant;
          const r = row.is_focus ? 15 : isPicked ? 14 : 11;

          return (
            <g
              key={row.lens_team_id}
              style={{ cursor: "pointer" }}
              opacity={muted ? 0.12 : isPicked || row.is_focus ? 1 : 0.55}
              onClick={() => onPick(row.lens_team_id)}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") onPick(row.lens_team_id);
              }}
            >
              <title>{`${row.name}: ${row.fouls_per_match.toFixed(1)} fouls per match at ${row.foul_height.toFixed(1)} m`}</title>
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

      {/* Labels are HTML over the SVG so they keep their size at any width. */}
      <span className="pointer-events-none absolute left-2.5 top-2 max-w-[42%] font-mono text-[8.5px] uppercase leading-tight tracking-[0.1em] text-white/30">
        Physical block
      </span>
      <span className="pointer-events-none absolute right-2.5 top-2 max-w-[42%] text-right font-mono text-[8.5px] uppercase leading-tight tracking-[0.1em] text-white/30">
        Aggressive press
      </span>
      <span className="pointer-events-none absolute bottom-2 left-2.5 max-w-[42%] font-mono text-[8.5px] uppercase leading-tight tracking-[0.1em] text-white/30">
        Passive block
      </span>
      <span className="pointer-events-none absolute bottom-2 right-2.5 max-w-[42%] text-right font-mono text-[8.5px] uppercase leading-tight tracking-[0.1em] text-white/30">
        Clean press
      </span>
      <span className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 font-mono text-[8px] uppercase tracking-[0.12em] text-white/20">
        Fouls more
      </span>
    </div>
  );
}
