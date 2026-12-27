"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  bestSeason,
  formatCompact,
  formatNumber,
  labelStride,
  pointsScale,
  rankScale,
  rankSegments,
  seasonColumns,
  type JourneySeason,
  type Scale,
} from "@/lib/utils/fpl-journey";
import { cn } from "@/lib/utils";

/**
 * Overall rank and points, season by season.
 *
 * TWO PLOTS, ONE SEASON AXIS. Rank is a line on a log scale with the best at
 * the top; points are columns from zero. Sharing one plot would mean two y
 * scales, and where those cross means nothing.
 *
 * EACH SEASON IS A NATIVE RADIO BUTTON laid over both plots. That gives tap,
 * arrow keys and a screen-reader name holding both figures without any custom
 * key handling. The table underneath has the same figures and works before the
 * page hydrates.
 *
 * Text and dots are HTML placed by percentage, and only the lines are SVG, so
 * type stays 12px at any width.
 */

/** Narrowest plot in each layout, for deciding how many labels fit. */
const NARROW_PLOT_PX = 260;
const WIDE_PLOT_PX = 470;

/** The y-axis gutter. The plots, the labels and the radios must share it. */
const GUTTER = "ml-11";
const GUTTER_LEFT = "left-11";

export function FplJourneyChart({ seasons }: { seasons: JourneySeason[] }) {
  const name = useId();
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  // Separate from the selection, so leaving with the mouse puts it back.
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);

  const newest = seasons.at(-1);
  if (!newest) return null;

  const find = (year: number | null) =>
    seasons.find((s) => s.startYear === year);
  const selected = find(selectedYear) ?? newest;
  const active = find(hoveredYear) ?? selected;
  const best = bestSeason(seasons);
  const columns = seasonColumns(seasons);
  const skipped = columns.some((c) => c.season === null);

  return (
    <div>
      <Readout season={active} isBest={active === best} />

      {seasons.length < 2 ? (
        <p className="mt-3 pb-4 text-body-medium text-text-primary/65">
          Your graph starts with your second season.
        </p>
      ) : (
        <>
          <fieldset
            className="relative mt-4"
            onPointerLeave={() => setHoveredYear(null)}
          >
            <legend className="sr-only">Choose a season</legend>

            <div aria-hidden>
              {/* mb-6 leaves room for the "Best" label over a dot at the top. */}
              <PlotTitle
                title="Overall rank"
                note="Best at the top"
                className="mb-6"
              />
              <RankPlot columns={columns} best={best} />
              <PlotTitle title="Points" className="mt-5" />
              <PointsPlot columns={columns} best={best} />
              <SeasonLabels columns={columns} activeYear={active.startYear} />
            </div>

            <div className={cn("absolute inset-y-0 right-0 flex", GUTTER_LEFT)}>
              {columns.map(({ startYear, season }) =>
                season ? (
                  <span key={startYear} className="flex min-w-0 flex-1 justify-center">
                    <input
                      type="radio"
                      name={name}
                      value={startYear}
                      // The selection, not the hover: a radio the hover had
                      // already checked would ignore the click.
                      checked={selected === season}
                      onChange={() => {
                        setHoveredYear(null);
                        setSelectedYear(startYear);
                      }}
                      onPointerEnter={(e) => {
                        if (e.pointerType === "mouse") setHoveredYear(startYear);
                      }}
                      aria-label={describe(season, season === best)}
                      className={cn(
                        "m-0 h-full w-full max-w-20 cursor-pointer appearance-none rounded-[6px] focus-visible:outline-2 focus-visible:outline-league-primary",
                        active === season && "bg-text-primary/[0.06]",
                      )}
                    />
                  </span>
                ) : (
                  <span key={startYear} className="flex-1" />
                ),
              )}
            </div>
          </fieldset>

          {(newest.gameweek !== null || skipped) && (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-body-small text-text-primary/65">
              {newest.gameweek !== null && (
                <li className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="h-3 w-2.5 rounded-t-[3px] border border-b-0 border-dashed border-text-primary/70"
                  />
                  This season so far
                </li>
              )}
              {skipped && (
                <li className="flex items-center gap-1.5">
                  <span aria-hidden className="h-px w-2.5 bg-text-primary/50" />
                  No FPL result that season
                </li>
              )}
            </ul>
          )}

          <SeasonTable seasons={seasons} best={best} />
        </>
      )}
    </div>
  );
}

function describe(season: JourneySeason, isBest: boolean): string {
  const rank =
    season.rank === null ? "no overall rank" : `overall rank ${formatNumber(season.rank)}`;
  return `${season.label}: ${rank}, ${formatNumber(season.points)} points. ${status(season, isBest)}`;
}

function status(season: JourneySeason, isBest: boolean): string {
  if (season.gameweek !== null) return `So far, Gameweek ${season.gameweek}`;
  return isBest ? "Best finish" : "Final";
}

function Readout({ season, isBest }: { season: JourneySeason; isBest: boolean }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
      <div>
        <p className="text-label-medium text-text-primary">{season.label}</p>
        <p className="text-body-small text-text-primary/65">
          {status(season, isBest)}
        </p>
      </div>
      <dl className="flex gap-5 text-right">
        <Figure
          label="Overall rank"
          value={season.rank === null ? "None" : formatNumber(season.rank)}
        />
        <Figure label="Points" value={formatNumber(season.points)} />
      </dl>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-body-small text-text-primary/65">{label}</dt>
      <dd className="text-stat-small text-text-primary">{value}</dd>
    </div>
  );
}

/* ── Plots ────────────────────────────────────────────────────────────── */

type Columns = ReturnType<typeof seasonColumns>;

function PlotTitle({
  title,
  note,
  className,
}: {
  title: string;
  note?: string;
  className?: string;
}) {
  return (
    <p className={cn("mb-3 flex items-baseline gap-2", className)}>
      <span className="text-label-small text-text-primary/80">{title}</span>
      {note && (
        <span className="text-body-small text-text-primary/65">{note}</span>
      )}
    </p>
  );
}

function Grid({ scale, format }: { scale: Scale; format: (n: number) => string }) {
  return scale.ticks.map((tick) => (
    <div
      key={tick}
      className="absolute inset-x-0 h-px bg-text-primary/[0.08]"
      style={{ top: `${scale.y(tick)}%` }}
    >
      <span className="absolute right-full top-0 -translate-y-1/2 pr-2 text-stat-xs text-text-primary/60">
        {format(tick)}
      </span>
    </div>
  ));
}

/** Ticks are round numbers, so 1K and 5K are exact and match 10K and 100K. */
function formatRankTick(rank: number): string {
  return rank >= 1_000 && rank < 10_000 ? `${rank / 1_000}K` : formatCompact(rank);
}

function RankPlot({
  columns,
  best,
}: {
  columns: Columns;
  best: JourneySeason | null;
}) {
  const ranks = columns.flatMap((c) => c.season?.rank ?? []);
  if (ranks.length === 0) {
    return (
      <p className="text-body-small text-text-primary/65">
        FPL has no overall ranks for these seasons.
      </p>
    );
  }

  const scale = rankScale(ranks);
  const x = (i: number) => ((i + 0.5) / columns.length) * 100;

  return (
    <div className={cn("relative h-36", GUTTER)}>
      <Grid scale={scale} format={formatRankTick} />

      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible"
      >
        {rankSegments(columns).map(({ from, to, unfinished }) => (
          <line
            key={to}
            x1={x(from)}
            y1={scale.y(columns[from].season!.rank!)}
            x2={x(to)}
            y2={scale.y(columns[to].season!.rank!)}
            className="stroke-greys-500"
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray={unfinished ? "2 5" : undefined}
            // The box is stretched to fit; this keeps the stroke at 2px.
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>

      {columns.map(({ startYear, season }, i) => {
        if (season?.rank == null) return null;
        const isBest = season === best;
        return (
          <span
            key={startYear}
            className={cn(
              "absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full",
              season.gameweek !== null
                ? "size-2.5 border-2 border-text-primary/70 bg-bg-primary"
                : isBest
                  ? "size-2.5 bg-league-primary"
                  : "bg-greys-500",
            )}
            style={{ left: `${x(i)}%`, top: `${scale.y(season.rank)}%` }}
          >
            {isBest && (
              <span className="absolute bottom-full left-1/2 -translate-x-1/2 pb-0.5 text-label-small text-text-primary">
                Best
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

function PointsPlot({
  columns,
  best,
}: {
  columns: Columns;
  best: JourneySeason | null;
}) {
  const scale = pointsScale(columns.flatMap((c) => c.season?.points ?? []));

  return (
    <div className={cn("relative h-28", GUTTER)}>
      <Grid scale={scale} format={formatNumber} />
      <div className="absolute inset-0 flex items-end">
        {columns.map(({ startYear, season }) => (
          <span
            key={startYear}
            className="flex h-full flex-1 items-end justify-center"
          >
            {season ? (
              <span
                className={cn(
                  "w-[64%] max-w-6 rounded-t-[4px]",
                  season.gameweek !== null
                    ? "border-[1.5px] border-b-0 border-dashed border-text-primary/70"
                    : season === best
                      ? "bg-league-primary"
                      : "bg-greys-500",
                )}
                style={{ height: `${100 - scale.y(season.points)}%` }}
              />
            ) : (
              <span className="mb-1.5 h-px w-[50%] max-w-3 bg-text-primary/50" />
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

function SeasonLabels({
  columns,
  activeYear,
}: {
  columns: Columns;
  activeYear: number;
}) {
  const narrow = labelStride(columns.length, NARROW_PLOT_PX);
  const wide = labelStride(columns.length, WIDE_PLOT_PX);
  return (
    <div className={cn("flex h-7", GUTTER)}>
      {columns.map(({ startYear }, i) => {
        const fromEnd = columns.length - 1 - i;
        return (
          <span key={startYear} className="relative flex-1">
            <span
              className={cn(
                "absolute left-1/2 top-1.5 -translate-x-1/2 text-stat-xs",
                startYear === activeYear
                  ? "text-text-primary"
                  : "text-text-primary/60",
                fromEnd % narrow !== 0 && "hidden",
                fromEnd % wide === 0
                  ? "@min-[560px]:block"
                  : "@min-[560px]:hidden",
              )}
            >
              {shortLabel(startYear)}
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** "24/25". */
function shortLabel(startYear: number): string {
  const two = (year: number) => String(year % 100).padStart(2, "0");
  return `${two(startYear)}/${two(startYear + 1)}`;
}

/* ── Table ────────────────────────────────────────────────────────────── */

function SeasonTable({
  seasons,
  best,
}: {
  seasons: JourneySeason[];
  best: JourneySeason | null;
}) {
  return (
    <details className="group mt-3 border-t border-text-primary/[0.06]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-label-small text-text-primary/80 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-league-primary [&::-webkit-details-marker]:hidden">
        All seasons in a table
        <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
      </summary>
      <table className="w-full text-text-primary">
        <thead>
          <tr className="text-left text-body-small text-text-primary/65">
            <th scope="col" className="pb-1 font-normal">
              Season
            </th>
            <th scope="col" className="pb-1 text-right font-normal">
              Overall rank
            </th>
            <th scope="col" className="pb-1 text-right font-normal">
              Points
            </th>
          </tr>
        </thead>
        <tbody>
          {seasons.toReversed().map((s) => (
            <tr key={s.startYear} className="border-t border-text-primary/[0.06]">
              <th scope="row" className="py-2 text-left text-body-medium">
                {s.label}
                {(s === best || s.gameweek !== null) && (
                  <span className="block text-body-small text-text-primary/65">
                    {status(s, s === best)}
                  </span>
                )}
              </th>
              <td className="py-2 text-right align-top text-stat-xs leading-5">
                {s.rank === null ? "None" : formatNumber(s.rank)}
              </td>
              <td className="py-2 text-right align-top text-stat-xs leading-5">
                {formatNumber(s.points)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
