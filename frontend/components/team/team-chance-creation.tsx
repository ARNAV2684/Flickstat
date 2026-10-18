"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import type { Chance, ChanceCreation } from "@/types/team";
import {
  COLS,
  COL_LABEL,
  OUTCOME_LABEL,
  ROWS,
  ROW_LABEL,
  applyFilters,
  colOf,
  creators as topCreators,
  isFiltered,
  lanes as laneSplit,
  matchLabel,
  matchesType,
  plot,
  selectionTitle,
  situationLabel,
  summarise,
  zoneCounts,
  zoneKey,
  type ChanceType,
  type ChanceView,
  type Filters,
} from "./team-chance-model";

interface Props {
  data: ChanceCreation;
  teamName: string;
  teamColour: string;
  seasonLabel: string;
  competitionName: string;
}

/**
 * CHANCE CREATION — where this club's chances are made.
 *
 * Built to the same rules as the other team cards: the breakpoint is the CARD
 * (a container query), narrow is the default, and the surface stays
 * translucent so the club-colour gradient shows through.
 *
 * THE PITCH IS HTML OVER AN SVG. Only the markings and the cells are drawn in
 * the SVG; every number and label is positioned HTML on top, so it renders at
 * its true size at any card width rather than scaling with the viewBox.
 *
 * WHAT THE DATA CAN AND CANNOT SAY is handled in the model: the bottom band
 * absorbs key passes from the club's own half rather than dropping them, and
 * a chance with no Understat situation is counted in the totals but excluded
 * from both the open play and set piece filters instead of being guessed into
 * one.
 */
export function TeamChanceCreation({
  data,
  teamName,
  teamColour,
  seasonLabel,
  competitionName,
}: Props) {
  const [type, setType] = useState<ChanceType>("all");
  const [view, setView] = useState<ChanceView>("zones");
  const [lane, setLane] = useState<number | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  const [creator, setCreator] = useState<number | null>(null);
  const [picked, setPicked] = useState<Chance | null>(null);

  const filters: Filters = useMemo(
    () => ({ type, lane, zone, creator }),
    [type, lane, zone, creator],
  );

  /* Everything matching the type and creator, which is what the grid heat and
     the channel split are computed over: the zone and lane choices highlight
     within that, they do not shrink it. */
  const base = useMemo(
    () =>
      data.chances.filter(
        (c) => matchesType(c, type) && (creator === null || c.c === creator),
      ),
    [data.chances, type, creator],
  );

  const selected = useMemo(() => applyFilters(data.chances, filters), [data.chances, filters]);
  const counts = useMemo(() => zoneCounts(base), [base]);
  const lanes = useMemo(() => laneSplit(base), [base]);
  const summary = useMemo(() => summarise(selected), [selected]);
  const creators = useMemo(
    () => topCreators(selected, data.creators),
    [selected, data.creators],
  );
  /* The denominator is the WHOLE season, not the current type. The design
     shrank it with the filter, so picking "Open play" read "93 chances, 100%
     of total" when the club had created 119. "Of all chances" is what the
     phrase means. */
  const seasonTotal = data.chances.length;

  const max = useMemo(() => Math.max(1, ...counts.values()), [counts]);

  if (data.chances.length === 0) return null;

  const season = summarise(data.chances);
  const title = selectionTitle(filters, data.creators);
  const reset = () => {
    setLane(null);
    setZone(null);
    setCreator(null);
    setPicked(null);
  };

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
            Chance creation · {seasonLabel}
          </span>
          <span className="text-[18px] font-extrabold leading-tight text-white/90">
            {teamName}
          </span>
          <span className="text-[12px] text-white/40">
            Where key passes come from · {competitionName}
          </span>
        </div>

        <div className="flex gap-4 @min-[560px]:gap-5">
          <Stat value={String(season.count)} label="Chances" />
          <Stat value={String(season.goals)} label="Became goals" colour={teamColour} />
          {season.xg !== null && (
            <Stat value={season.xg.toFixed(1)} label="xG created" />
          )}
        </div>
      </div>

      {/* Type chips and the view toggle */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-white/[0.05] px-[14px] py-3 @min-[560px]:px-[18px]">
        <div className="flex flex-wrap gap-[5px]">
          {(
            [
              ["all", "All chances"],
              ["open", "Open play"],
              ["set", "Set pieces"],
            ] as const
          ).map(([key, label]) => {
            const on = type === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setType(key);
                  setZone(null);
                  setPicked(null);
                }}
                aria-pressed={on}
                className={`whitespace-nowrap rounded-full border px-3 py-[7px] text-[11px] font-semibold transition-colors ${
                  on
                    ? "border-white/[0.16] bg-white/[0.08] text-white"
                    : "border-white/[0.06] text-white/55 hover:border-white/[0.18]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="ml-auto flex rounded-full border border-white/[0.08] bg-black/35 p-[3px]">
          {(
            [
              ["zones", "Zones"],
              ["dots", "Chances"],
            ] as const
          ).map(([key, label]) => {
            const on = view === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setView(key);
                  setPicked(null);
                }}
                aria-pressed={on}
                className={`whitespace-nowrap rounded-full px-[13px] py-[7px] text-[11px] font-semibold transition-colors ${
                  on ? "bg-white/10 text-white" : "text-white/45 hover:text-white/70"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-4 px-[14px] py-[14px] @min-[560px]:px-[18px] @min-[560px]:py-[18px]">
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-2.5">
          <Pitch
            base={base}
            counts={counts}
            max={max}
            view={view}
            lane={lane}
            zone={zone}
            picked={picked}
            teamColour={teamColour}
            onZone={(k) => {
              setZone((z) => (z === k ? null : k));
              setPicked(null);
            }}
            onPick={setPicked}
          />

          {/* Channel split */}
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-white/30">
              Channel split · tap to isolate
            </span>
            <div className="flex gap-[3px]">
              {lanes.map((l) => {
                const on = lane === l.index;
                return (
                  <button
                    key={l.index}
                    type="button"
                    onClick={() => {
                      setLane(on ? null : l.index);
                      setZone(null);
                      setPicked(null);
                    }}
                    aria-pressed={on}
                    style={{
                      flexGrow: Math.max(1, l.count),
                      background: on ? `${teamColour}24` : "rgba(255,255,255,0.025)",
                      borderColor: on ? `${teamColour}80` : "rgba(255,255,255,0.05)",
                    }}
                    className="flex min-w-[62px] flex-col gap-1.5 rounded-lg border px-2.5 py-2 text-left transition-colors"
                  >
                    <span className="font-mono text-[15px] font-black leading-none text-white">
                      {l.pct}%
                    </span>
                    <span className="whitespace-nowrap text-[10.5px] font-medium text-white/50">
                      {l.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Panel */}
        <div className="flex min-w-0 flex-[1_1_230px] flex-col gap-3.5 self-start rounded-[10px] border border-white/[0.05] bg-white/[0.02] p-3.5">
          {picked && (
            <div
              className="flex flex-col gap-2 rounded-lg border p-3"
              style={{
                background: `${teamColour}14`,
                borderColor: `${teamColour}40`,
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-bold leading-none text-white">
                  {picked.c !== null ? data.creators[picked.c] : "Unknown"}
                </span>
                <span className="font-mono text-[11px] font-extrabold text-white/60">
                  {picked.minute}&apos;
                </span>
                <span className="flex-1" />
                {picked.outcome && (
                  <span className="rounded-[5px] bg-black/40 px-[7px] py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-white/70">
                    {OUTCOME_LABEL[picked.outcome]}
                  </span>
                )}
              </div>
              <span className="text-[11.5px] leading-[1.4] text-white/60">
                {situationLabel(picked.situation)} · {matchLabel(data, picked)} ·{" "}
                {COL_LABEL[colOf(picked)]}
                {picked.xg !== null && ` · ${picked.xg.toFixed(2)} xG`}
              </span>
              <Link
                href={`/match/${data.matches[picked.m]?.match_slug ?? ""}`}
                className="self-start font-mono text-[9.5px] uppercase tracking-[0.12em] text-orange-500 hover:underline"
              >
                Match story
              </Link>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className="min-w-0 truncate font-mono text-[9px] uppercase tracking-[0.15em] text-white/35">
                {title}
              </span>
              <span className="flex-1" />
              {isFiltered(filters) && (
                <button
                  type="button"
                  onClick={reset}
                  className="text-[11px] font-semibold"
                  style={{ color: teamColour }}
                >
                  Reset
                </button>
              )}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[32px] font-black leading-none text-white">
                {summary.count}
              </span>
              <span className="text-[12px] font-medium text-white/50">
                chances ·{" "}
                {seasonTotal > 0
                  ? Math.round((summary.count / seasonTotal) * 100)
                  : 0}
                % of all
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <Tile label="Became goals" value={String(summary.goals)} />
            <Tile label="On target" value={String(summary.onTarget)} />
            <Tile
              label="xG created"
              value={summary.xg !== null ? summary.xg.toFixed(2) : "–"}
            />
            <Tile
              label="xG per chance"
              value={
                summary.xg !== null && summary.count > 0
                  ? (summary.xg / summary.count).toFixed(3)
                  : "–"
              }
            />
          </div>

          {creators.length > 0 && (
            <div className="flex flex-col gap-1 border-t border-white/[0.05] pt-3">
              <span className="pb-1 font-mono text-[9px] uppercase tracking-[0.15em] text-white/30">
                Creators · tap to filter
              </span>
              {creators.map((c, i) => {
                const on = creator === c.index;
                return (
                  <button
                    key={c.index}
                    type="button"
                    onClick={() => {
                      setCreator(on ? null : c.index);
                      setPicked(null);
                    }}
                    aria-pressed={on}
                    style={{ background: on ? `${teamColour}29` : undefined }}
                    className="flex items-center gap-2.5 rounded-md px-2 py-[7px] text-left transition-colors hover:bg-white/[0.04]"
                  >
                    <span className="w-3 font-mono text-[10px] text-white/30">
                      {i + 1}
                    </span>
                    <span
                      className={`flex-1 truncate text-[12px] font-semibold ${
                        on ? "text-white" : "text-white/75"
                      }`}
                    >
                      {c.name}
                    </span>
                    <span
                      className={`font-mono text-[12px] font-extrabold ${
                        on ? "text-white" : "text-white/75"
                      }`}
                    >
                      {c.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <p className="text-[10.5px] leading-[1.4] text-white/35">
            Tap a zone or a channel to narrow it down, or switch to Chances to
            see each one on the pitch.
          </p>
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

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 overflow-hidden rounded-lg bg-black/30 p-2.5">
      <span className="truncate font-mono text-[8.5px] uppercase tracking-[0.1em] text-white/35">
        {label}
      </span>
      <span className="font-mono text-[18px] font-black leading-none text-white">
        {value}
      </span>
    </div>
  );
}

/* ── The pitch ────────────────────────────────────────────────────────── */

const VB_W = 443.2;
const VB_H = 348;
const INSET = 4;
const CELL_W = (VB_W - INSET * 2) / COLS;
const CELL_H = (VB_H - INSET * 2) / ROWS;

function Pitch({
  base,
  counts,
  max,
  view,
  lane,
  zone,
  picked,
  teamColour,
  onZone,
  onPick,
}: {
  base: Chance[];
  counts: Map<string, number>;
  max: number;
  view: ChanceView;
  lane: number | null;
  zone: string | null;
  picked: Chance | null;
  teamColour: string;
  onZone: (key: string) => void;
  onPick: (c: Chance | null) => void;
}) {
  const cells = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const key = `${r}-${c}`;
      const n = counts.get(key) ?? 0;
      const on = zone === key;
      const muted =
        (lane !== null && Math.floor(c / 2) !== lane) || (zone !== null && !on);
      cells.push({ r, c, key, n, on, muted });
    }
  }

  return (
    <div className="relative overflow-hidden rounded-[10px] border border-white/[0.06] bg-[#0a0a0a]">
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className="block w-full"
        style={{ aspectRatio: `${VB_W} / ${VB_H}` }}
        onClick={() => onPick(null)}
        role="img"
        aria-label="Where key passes are played from, attacking upwards"
      >
        {view === "zones" &&
          cells.map((cell) => (
            <rect
              key={cell.key}
              x={INSET + cell.c * CELL_W}
              y={INSET + (ROWS - 1 - cell.r) * CELL_H}
              width={CELL_W}
              height={CELL_H}
              fill={teamColour}
              fillOpacity={cell.n ? (0.05 + 0.75 * (cell.n / max)).toFixed(3) : 0.015}
              stroke={cell.on ? "#fff" : "#0a0a0a"}
              strokeWidth={cell.on ? 2 : 1.5}
              opacity={cell.muted ? 0.22 : 1}
              className="cursor-pointer transition-all duration-300"
              onClick={(e) => {
                e.stopPropagation();
                onZone(cell.key);
              }}
            >
              <title>{`${COL_LABEL[cell.c]} · ${ROW_LABEL[cell.r]}: ${cell.n}`}</title>
            </rect>
          ))}

        {/* Markings, on top and inert. Attacking goal at the top. */}
        <g
          className="pointer-events-none"
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth={1.2}
        >
          <rect x={4} y={4} width={435.2} height={340} />
          <rect x={92.6} y={4} width={258} height={105.6} />
          <rect x={163} y={4} width={117.2} height={35.2} />
          <path d="M178,109.6 A58.6,58.6 0 0,0 265.2,109.6" />
          <path d="M162.4,344 A58.6,58.6 0 0,1 280.8,344" />
        </g>
        <rect x={199.6} y={0} width={44} height={4} fill="rgba(255,255,255,0.15)" />

        {view === "dots" &&
          base.map((c, i) => {
            const p = plot(c);
            const dim =
              (lane !== null && Math.floor(colOf(c) / 2) !== lane) ||
              (zone !== null && zoneKey(c) !== zone) ||
              (picked !== null && picked !== c);
            return (
              <circle
                key={i}
                cx={(p.left / 100) * VB_W}
                cy={(p.top / 100) * VB_H}
                r={c.outcome === "goal" ? 5.5 : c.outcome === "on" ? 4.2 : 3.4}
                fill={c.outcome === "goal" ? "#fff" : teamColour}
                stroke={c.outcome === "goal" ? teamColour : "#0a0a0a"}
                strokeWidth={1.5}
                opacity={dim ? 0.3 : c.outcome === "off" ? 0.6 : 1}
                className="cursor-pointer transition-opacity duration-300"
                onClick={(e) => {
                  e.stopPropagation();
                  onPick(c);
                }}
              >
                <title>{`${c.minute}' ${OUTCOME_LABEL[c.outcome ?? ""] ?? ""}`}</title>
              </circle>
            );
          })}
      </svg>

      {/* Counts are HTML over the SVG, so they stay readable at any width. */}
      {view === "zones" &&
        cells
          .filter((cell) => cell.n > 0)
          .map((cell) => (
            <span
              key={cell.key}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[10px] font-extrabold @min-[560px]:text-[12px]"
              style={{
                left: `${((INSET + (cell.c + 0.5) * CELL_W) / VB_W) * 100}%`,
                top: `${((INSET + (ROWS - 0.5 - cell.r) * CELL_H) / VB_H) * 100}%`,
                color:
                  cell.n / max > 0.5 ? "#fff" : "rgba(255,255,255,0.55)",
                opacity: cell.muted ? 0.22 : 1,
              }}
            >
              {cell.n}
            </span>
          ))}

      <span className="pointer-events-none absolute right-2.5 top-2.5 font-mono text-[8.5px] uppercase tracking-[0.12em] text-white/25">
        Attack &#9650;
      </span>
    </div>
  );
}
