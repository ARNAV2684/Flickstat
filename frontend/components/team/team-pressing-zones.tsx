"use client";

import { useMemo, useState } from "react";

import type { PressingCell, PressingZones } from "@/types/team";
import {
  ACTION_LABEL,
  COLS,
  ROWS,
  hottest,
  leagueValue,
  ordinal,
  pressHeightMetres,
  signed,
  story,
  teamValue,
  thirdOf,
  thirds,
  total,
  zoneName,
  type ActionType,
} from "./team-pressing-model";

interface Props {
  data: PressingZones;
  teamName: string;
  teamColour: string;
  pressRank: number;
  seasonLabel: string;
  competitionName: string;
  /** Open with these controls set (the viz API's embeds, lib/viz). The site
   *  never passes it, so its defaults are unchanged. */
  initial?: PressingZonesInitial;
}

/** The card's controls on first render, in the card's own terms. */
export interface PressingZonesInitial {
  type?: ActionType;
  mode?: Mode;
  /** 0 own, 1 middle, 2 final. */
  third?: number | null;
  /** A cell, picked as clicking it does. */
  zone?: { col: number; row: number } | null;
}

type Mode = "team" | "diff";

/**
 * PRESSING ZONES — where this club wins the ball back.
 *
 * Built to the same rules as the other team cards. The breakpoint is the CARD
 * (a container query), narrow is the default and wide the override, and the
 * surface stays translucent so the club-colour gradient behind the page shows
 * through it.
 *
 * NO viewBox SCALING PROBLEM HERE, unlike the trajectory chart: every piece
 * of type on the pitch is HTML positioned over the SVG rather than <text>
 * inside it, so it renders at its true size whatever width the card is. The
 * SVG carries only shapes.
 *
 * THE DATA ARRIVES BINNED. get_team_pressing_zones does the 9x6 binning in
 * SQL and puts the league average on every cell, so this component never sees
 * a raw action. See the note on that migration for why.
 */
export function TeamPressingZones({
  data,
  teamName,
  teamColour,
  pressRank,
  seasonLabel,
  competitionName,
  initial,
}: Props) {
  const [type, setType] = useState<ActionType>(initial?.type ?? "all");
  const [mode, setMode] = useState<Mode>(initial?.mode ?? "team");
  const [third, setThird] = useState<number | null>(initial?.third ?? null);
  // The card's own cell object, so its by-reference checks hold.
  const [zone, setZone] = useState<PressingCell | null>(() =>
    initial?.zone ? data.cells.find((c) => c.col === initial.zone!.col && c.row === initial.zone!.row) ?? null : null,
  );
  const [hover, setHover] = useState<PressingCell | null>(null);

  const cells = data.cells;
  const count = useMemo(() => total(cells, type), [cells, type]);
  const height = useMemo(() => pressHeightMetres(data, type), [data, type]);
  const split = useMemo(() => thirds(cells, type), [cells, type]);
  const hot = useMemo(() => hottest(cells, type, third), [cells, type, third]);
  const sentence = useMemo(
    () => story(cells, type, height, teamName, competitionName, pressRank),
    [cells, type, height, teamName, competitionName, pressRank],
  );

  const scale = useMemo(() => {
    let max = 1;
    let maxDiff = 1;
    for (const c of cells) {
      max = Math.max(max, teamValue(c, type));
      maxDiff = Math.max(maxDiff, Math.abs(teamValue(c, type) - leagueValue(c, type)));
    }
    return { max, maxDiff };
  }, [cells, type]);

  if (count === 0) return null;

  const tip = hover ?? zone;

  /* pb-12 keeps a 48px strip clear along the bottom. Shareable's share
     button sits inside this card's own bottom-right corner, and the export
     draws a watermark bottom-left; without the strip the button lands on
     the last row. Same reservation as press-height-table and foul-matrix. */
  return (
    <div className="@container rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] overflow-hidden pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-start gap-4 border-b border-white/[0.05] px-[14px] py-4 @min-[560px]:px-[18px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
          <span className="text-eyebrow text-white/35">
            Pressing zones · {seasonLabel}
          </span>
          <span className="text-title-small text-white/90">
            {teamName}
          </span>
          <span className="text-body-small text-white/40">
            Where {teamName} win the ball back · {competitionName}
          </span>
        </div>

        <div className="flex gap-4 @min-[560px]:gap-5">
          <Stat value={String(count)} label="Actions" />
          {height !== null && (
            <Stat value={height.toFixed(1)} label="Press ht" colour={teamColour} />
          )}
          {pressRank > 0 && <Stat value={ordinal(pressRank)} label="League" />}
        </div>
      </div>

      {/* Type chips and the comparison toggle */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-white/[0.05] px-[14px] py-3 @min-[560px]:px-[18px]">
        <div className="flex flex-wrap gap-[5px]">
          {(["all", "tackle", "interception", "recovery"] as ActionType[]).map((t) => {
            const on = type === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                aria-pressed={on}
                className={`flex items-center gap-[7px] rounded-full border px-3 py-[7px] transition-colors ${
                  on
                    ? "border-white/[0.16] bg-white/[0.08]"
                    : "border-white/[0.06] hover:border-white/[0.18]"
                }`}
              >
                <span
                  className={`whitespace-nowrap text-label-small ${
                    on ? "text-white" : "text-white/55"
                  }`}
                >
                  {ACTION_LABEL[t]}
                </span>
                <span className="text-eyebrow text-white/35">
                  {total(cells, t)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="ml-auto flex rounded-full border border-white/[0.08] bg-black/35 p-[3px]">
          {([["team", teamName], ["diff", "vs league avg"]] as const).map(
            ([key, label]) => {
              const on = mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMode(key)}
                  aria-pressed={on}
                  className={`max-w-[130px] truncate rounded-full px-[13px] py-[7px] text-label-small transition-colors ${
                    on ? "bg-white/10 text-white" : "text-white/45 hover:text-white/70"
                  }`}
                >
                  {label}
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* Pitch and panel */}
      <div className="flex flex-wrap gap-4 px-[14px] py-[14px] @min-[560px]:px-[18px] @min-[560px]:py-[18px]">
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-2.5">
          {/* Thirds. Widths are proportional to the counts, so the shape of
              the bar is itself the answer before you read a number. */}
          <div className="flex gap-[3px]">
            {split.map((t) => {
              const on = third === t.index;
              return (
                <button
                  key={t.index}
                  type="button"
                  onClick={() => {
                    setThird(on ? null : t.index);
                    setZone(null);
                  }}
                  aria-pressed={on}
                  style={{
                    flexGrow: Math.max(1, t.count),
                    background: on ? `${teamColour}24` : "rgba(255,255,255,0.025)",
                    borderColor: on ? `${teamColour}80` : "rgba(255,255,255,0.05)",
                  }}
                  className="flex min-w-[70px] flex-col gap-1.5 rounded-lg border px-2.5 py-2 text-left transition-colors"
                >
                  <span className="text-stat-small text-white">
                    {t.pct}%
                  </span>
                  <span className="whitespace-nowrap text-body-small text-white/50">
                    {t.label}
                  </span>
                </button>
              );
            })}
          </div>

          <Pitch
            cells={cells}
            type={type}
            mode={mode}
            scale={scale}
            third={third}
            zone={zone}
            tip={tip}
            teamColour={teamColour}
            height={height}
            onZone={setZone}
            onHover={setHover}
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-label-small text-white/45">
              {mode === "diff" ? "Below average" : "Fewer"}
            </span>
            <span
              className="h-[6px] w-[90px] rounded-full"
              style={{
                background:
                  mode === "diff"
                    ? `linear-gradient(90deg, #F0584A, rgba(255,255,255,0.06), ${teamColour})`
                    : `linear-gradient(90deg, ${teamColour}14, ${teamColour})`,
              }}
            />
            <span className="text-label-small text-white/45">
              {mode === "diff" ? "Above average" : "More"}
            </span>
          </div>
        </div>

        {/* Panel */}
        <div className="flex min-w-0 flex-[1_1_230px] flex-col gap-3.5 self-start rounded-[10px] border border-white/[0.05] bg-white/[0.02] p-3.5">
          {zone ? (
            <ZoneDetail
              cell={zone}
              type={type}
              teamColour={teamColour}
              leagueTeams={data.league_teams}
              share={count > 0 ? teamValue(zone, type) / count : 0}
              onType={setType}
              onBack={() => setZone(null)}
            />
          ) : (
            <>
              {sentence && (
                <p className="text-body-medium text-white/75 text-pretty">
                  {sentence}
                </p>
              )}

              {hot.length > 0 && (
                <div className="flex flex-col gap-1 border-t border-white/[0.05] pt-3">
                  <span className="pb-1 text-eyebrow text-white/30">
                    Busiest zones · tap to open
                  </span>
                  {hot.map((z, i) => (
                    <button
                      key={`${z.cell.col}-${z.cell.row}`}
                      type="button"
                      onClick={() => setZone(z.cell)}
                      className="flex items-center gap-2.5 rounded-md p-2 text-left transition-colors hover:bg-white/[0.04]"
                    >
                      <span className="w-3 text-stat-xs text-white/30">
                        {i + 1}
                      </span>
                      <span className="flex-1 text-label-small text-white/85">
                        {z.name}
                      </span>
                      <span className="text-stat-xs text-white">
                        {z.count}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <p className="text-body-small text-white/35">
                Tap a third to isolate it, or a zone for its detail. The league
                average is the mean across all {data.league_teams} clubs, on the
                same filters.
              </p>
            </>
          )}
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
        className="text-stat-small"
        style={{ color: colour ?? "#fff" }}
      >
        {value}
      </span>
      <span className="whitespace-nowrap text-eyebrow text-white/35">
        {label}
      </span>
    </div>
  );
}

/* ── The pitch ────────────────────────────────────────────────────────── */

const VB_W = 680;
const VB_H = 443;
const INSET = 4;
const CELL_W = (VB_W - INSET * 2) / COLS;
const CELL_H = (VB_H - INSET * 2 - 3.8) / ROWS;

function Pitch({
  cells,
  type,
  mode,
  scale,
  third,
  zone,
  tip,
  teamColour,
  height,
  onZone,
  onHover,
}: {
  cells: PressingCell[];
  type: ActionType;
  mode: Mode;
  scale: { max: number; maxDiff: number };
  third: number | null;
  zone: PressingCell | null;
  tip: PressingCell | null;
  teamColour: string;
  height: number | null;
  onZone: (c: PressingCell | null) => void;
  onHover: (c: PressingCell | null) => void;
}) {
  /* The press line sits at the mean height, so it has to be read back off
     the pitch in the same 0 to 105 m space it was computed in. */
  const pressPct = height !== null ? Math.min(100, Math.max(0, height / 1.05)) : null;
  const pressX = pressPct !== null ? INSET + (pressPct / 100) * (VB_W - INSET * 2) : null;

  return (
    <div className="relative overflow-hidden rounded-[10px] border border-white/[0.06] bg-[#0a0a0a]">
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className="block w-full"
        style={{ aspectRatio: `${VB_W} / ${VB_H}` }}
        onClick={() => onZone(null)}
        role="img"
        aria-label={`Where ${type === "all" ? "defensive actions" : ACTION_LABEL[type].toLowerCase()} happen, by zone`}
      >
        {cells.map((c) => {
          const v = teamValue(c, type);
          const diff = v - leagueValue(c, type);
          const on = zone?.col === c.col && zone?.row === c.row;
          const muted =
            (third !== null && thirdOf(c) !== third) || (zone !== null && !on);

          const fill = mode === "diff" ? (diff >= 0 ? teamColour : "#F0584A") : teamColour;
          const strength =
            mode === "diff"
              ? Math.abs(diff) / scale.maxDiff
              : v / scale.max;

          return (
            <rect
              key={`${c.col}-${c.row}`}
              x={INSET + c.col * CELL_W + 1.5}
              y={INSET + c.row * CELL_H + 1.5}
              width={CELL_W - 3}
              height={CELL_H - 3}
              fill={fill}
              fillOpacity={(0.04 + 0.82 * strength).toFixed(3)}
              stroke={on ? "#fff" : "#0a0a0a"}
              strokeWidth={on ? 2 : 3}
              opacity={muted ? 0.2 : 1}
              className="cursor-pointer transition-all duration-300"
              onClick={(e) => {
                e.stopPropagation();
                onZone(on ? null : c);
              }}
              onMouseEnter={() => onHover(c)}
              onMouseLeave={() => onHover(null)}
            >
              <title>{`${zoneName(c)}: ${v}`}</title>
            </rect>
          );
        })}

        {/* Markings, on top and inert */}
        <g
          className="pointer-events-none"
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth={1.2}
        >
          <rect x={4} y={4} width={672} height={435.2} rx={2} />
          <line x1={340} y1={4} x2={340} y2={439.2} />
          <circle cx={340} cy={221.6} r={58.6} />
          <rect x={4} y={92.6} width={105.6} height={258} />
          <rect x={4} y={163} width={35.2} height={117.2} />
          <rect x={570.4} y={92.6} width={105.6} height={258} />
          <rect x={640.8} y={163} width={35.2} height={117.2} />
        </g>

        {pressX !== null && (
          <line
            x1={pressX}
            y1={4}
            x2={pressX}
            y2={439.2}
            stroke="#fff"
            strokeOpacity={0.7}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            className="pointer-events-none"
          />
        )}
      </svg>

      {/* Type is HTML over the SVG, so it keeps its real size at any card
          width rather than scaling with the viewBox. */}
      {tip && (
        <span
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[14px] font-black text-white [text-shadow:0_0_4px_#0a0a0a]"
          style={{
            left: `${((INSET + (tip.col + 0.5) * CELL_W) / VB_W) * 100}%`,
            top: `${((INSET + (tip.row + 0.5) * CELL_H) / VB_H) * 100}%`,
          }}
        >
          {mode === "diff"
            ? signed(Math.round(teamValue(tip, type) - leagueValue(tip, type)))
            : teamValue(tip, type)}
        </span>
      )}

      {pressPct !== null && height !== null && (
        <div
          className="pointer-events-none absolute bottom-2.5 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-md border border-white/[0.15] bg-[rgba(12,12,18,0.92)] px-2 py-1"
          style={{ left: `${Math.min(88, Math.max(12, pressPct))}%` }}
        >
          <span className="text-eyebrow text-white/45">
            Press line
          </span>
          <span className="text-stat-xs text-white">
            {height.toFixed(1)} m
          </span>
        </div>
      )}

      <span className="pointer-events-none absolute right-2.5 top-2 text-eyebrow text-white/30">
        Attack &#9656;
      </span>
    </div>
  );
}

/* ── Zone panel ───────────────────────────────────────────────────────── */

function ZoneDetail({
  cell,
  type,
  teamColour,
  leagueTeams,
  share,
  onType,
  onBack,
}: {
  cell: PressingCell;
  type: ActionType;
  teamColour: string;
  leagueTeams: number;
  share: number;
  onType: (t: ActionType) => void;
  onBack: () => void;
}) {
  const v = teamValue(cell, type);
  const avg = leagueValue(cell, type);
  const diff = v - avg;

  return (
    <div className="flex flex-col gap-3.5">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1.5 self-start text-eyebrow text-white/40 transition-colors hover:text-white/70"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="m15 18-6-6 6-6"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Overview
      </button>

      <div className="flex flex-col gap-1.5">
        <span className="text-title-xs text-white">
          {zoneName(cell)}
        </span>
        <div className="flex items-baseline gap-2">
          <span className="text-stat-large text-white">
            {v}
          </span>
          <span className="text-body-small text-white/50">
            actions · {Math.round(share * 100)}% of total
          </span>
        </div>
        {/* The average is a mean per club, so it has decimals. Showing it
            rounded would make a club on 3 look level with an average of 3.4. */}
        <span
          className="text-label-small"
          style={{ color: diff >= 0 ? teamColour : "#f59a90" }}
        >
          {diff === 0
            ? "Level with the league average"
            : `${signed(Math.round(diff * 10) / 10)} against a league average of ${avg.toFixed(1)}`}
        </span>
        <span className="text-body-small text-white/30">
          Average across {leagueTeams} clubs
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {(["tackle", "interception", "recovery"] as const).map((t) => {
          const on = type === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => onType(on ? "all" : t)}
              aria-pressed={on}
              style={{
                background: on ? `${teamColour}24` : "rgba(0,0,0,0.3)",
                borderColor: on ? `${teamColour}66` : "transparent",
              }}
              className="flex min-w-0 flex-col gap-1.5 rounded-lg border p-2.5 text-left transition-colors"
            >
              <span className="text-stat-small text-white">
                {cell[t]}
              </span>
              <span className="truncate text-eyebrow text-white/40">
                {ACTION_LABEL[t]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
