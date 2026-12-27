"use client";

import { useState, type PointerEvent } from "react";
import type { FplSeasonGameweek } from "@/lib/queries/fpl-season";

/**
 * Points per gameweek against the average, as columns with the average stepped
 * across them. No chart library, like the site's other charts.
 *
 * Read one gameweek at a time in the line above the plot: by hovering, by
 * tapping, or with the arrow keys on the hidden slider, which is also how a
 * screen reader gets the figures.
 */
export function FplSeasonChart({
  gameweeks,
}: {
  gameweeks: FplSeasonGameweek[];
}) {
  const [picked, setPicked] = useState(gameweeks.length - 1);
  const [hovered, setHovered] = useState<number | null>(null);
  // The list can shrink under a saved pick when the page refreshes.
  const index = Math.min(hovered ?? picked, gameweeks.length - 1);
  const shown = gameweeks[index];

  const top = Math.max(
    ...gameweeks.map((g) => Math.max(g.points, g.average ?? 0)),
    1,
  );
  const height = (v: number) => `${(Math.max(v, 0) / top) * 100}%`;

  const judged = gameweeks.filter((g) => g.average !== null);
  const above = judged.filter((g) => g.points > g.average!).length;

  function at(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) / box.width) * gameweeks.length);
    return Math.min(Math.max(i, 0), gameweeks.length - 1);
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-body-medium text-text-primary/70">
          <span className="text-label-medium text-text-primary">
            Gameweek {shown.event}: {plural(shown.points)}
          </span>
          , {comparison(shown)}
        </p>
        {judged.length > 0 ? (
          <p className="text-body-small text-text-primary/65">
            Above average in {above} of {judged.length}
          </p>
        ) : null}
      </div>

      <div
        className="relative mt-3 rounded outline-offset-4 has-focus-visible:outline-2 has-focus-visible:outline-text-primary"
        onPointerMove={(e) =>
          e.pointerType === "mouse" ? setHovered(at(e)) : setPicked(at(e))
        }
        onPointerDown={(e) => setPicked(at(e))}
        onPointerLeave={() => setHovered(null)}
      >
        <div
          aria-hidden
          className="grid h-32 touch-pan-y border-b border-text-primary/20"
          style={{
            gridTemplateColumns: `repeat(${gameweeks.length}, minmax(0, 1fr))`,
          }}
        >
          {gameweeks.map((g, i) => (
            <div
              key={g.event}
              className={`relative flex items-end justify-center ${
                i === index ? "bg-text-primary/[0.08]" : ""
              }`}
            >
              <div
                className={`w-[68%] max-w-6 rounded-t-[2px] ${
                  g.average === null
                    ? "border border-b-0 border-text-primary/45"
                    : g.points > g.average
                      ? "bg-league-primary"
                      : "bg-text-primary/25"
                }`}
                style={{ height: height(g.points) }}
              />
              {g.average !== null ? (
                <div
                  className="absolute inset-x-0 h-0.5 translate-y-1/2 bg-text-primary/70"
                  style={{ bottom: height(g.average) }}
                />
              ) : null}
            </div>
          ))}
        </div>
        <input
          type="range"
          className="sr-only"
          aria-label="Gameweek"
          min={0}
          max={gameweeks.length - 1}
          value={index}
          aria-valuetext={`Gameweek ${shown.event}: ${plural(shown.points)}, ${comparison(shown)}`}
          onChange={(e) => {
            setHovered(null);
            setPicked(Number(e.target.value));
          }}
        />
      </div>

      <div
        aria-hidden
        className="mt-1.5 grid text-stat-xs text-text-primary/65"
        style={{
          gridTemplateColumns: `repeat(${gameweeks.length}, minmax(0, 1fr))`,
        }}
      >
        {gameweeks.map((g, i) => (
          <span key={g.event} className="flex justify-center">
            {/* The first one, then every fifth: all 38 do not fit a phone. */}
            {i === 0 || g.event % 5 === 0 ? g.event : null}
          </span>
        ))}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-body-small text-text-primary/70">
        <Key swatch="h-2.5 w-2.5 rounded-[2px] bg-league-primary">Above average</Key>
        <Key swatch="h-2.5 w-2.5 rounded-[2px] bg-text-primary/25">Average or below</Key>
        <Key swatch="h-0.5 w-4 bg-text-primary/70">Average score</Key>
      </ul>
    </div>
  );
}

function Key({ swatch, children }: { swatch: string; children: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className={swatch} />
      {children}
    </li>
  );
}

function plural(points: number): string {
  return `${points} ${points === 1 ? "point" : "points"}`;
}

function comparison({ points, average }: FplSeasonGameweek): string {
  if (average === null) return "average not in yet";
  if (points === average) return `level with the average`;
  return `${Math.abs(points - average)} ${points > average ? "above" : "below"} the average of ${average}`;
}
