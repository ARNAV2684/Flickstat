"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import type { TimelineGoal } from "@/types/team";
import {
  HALF_TIME_PERCENT,
  bandOf,
  bandExtent,
  bandNote,
  bands,
  goalsInBand,
  minuteLabel,
  secondHalfShare,
  timelinePercent,
  totals,
  type GoalView,
} from "./team-goal-timing-model";

interface Props {
  goals: TimelineGoal[];
  teamName: string;
  teamColour: string;
  seasonLabel: string;
  competitionName: string;
  /** Open with these controls set (the viz API's embeds, lib/viz). The site
   *  never passes it. `goal` is an index into `goals`, tapped as on the card. */
  initial?: { view?: GoalView; band?: number; goal?: number | null };
}

const AGAINST = "#F0584A";

/**
 * GOAL TIMING — when this club scores, and when it concedes.
 *
 * Built to the same rules as the other team cards: the breakpoint is the CARD
 * (a container query), narrow is the default and wide the override, and the
 * surface stays translucent so the club-colour gradient shows through.
 *
 * NO viewBox SCALING TRAP: the bars are HTML with pixel heights and the
 * timeline is absolutely positioned HTML, so every label renders at its true
 * size whatever width the card is. Nothing here is drawn inside an SVG.
 *
 * OWN GOALS ARE ALREADY ON THE RIGHT SIDE. The RPC flips them (WhoScored
 * files an own goal under the scoring player's team), so `is_for` can be
 * trusted here. The old band aggregate did not, and put every own goal of the
 * season on the wrong half of this chart.
 */
export function TeamGoalTiming({
  goals,
  teamName,
  teamColour,
  seasonLabel,
  competitionName,
  initial,
}: Props) {
  const [view, setView] = useState<GoalView>(initial?.view ?? "both");
  const [band, setBand] = useState(initial?.band ?? 0);
  // The card's own goal object, so its by-reference checks hold.
  const [hover, setHover] = useState<TimelineGoal | null>(() => (initial?.goal != null ? goals[initial.goal] ?? null : null));

  const all = useMemo(() => bands(goals), [goals]);
  const count = useMemo(() => totals(goals), [goals]);
  const second = useMemo(() => secondHalfShare(goals), [goals]);
  const listed = useMemo(() => goalsInBand(goals, band, view), [goals, band, view]);
  const note = useMemo(() => bandNote(all, band), [all, band]);

  const visible = useMemo(
    () =>
      goals.filter((g) =>
        view === "for" ? g.is_for : view === "against" ? !g.is_for : true,
      ),
    [goals, view],
  );

  /* One pixel scale for both directions, so a bar of three above and a bar of
     three below are the same height. Without it the two halves of the chart
     silently use different scales and the shape lies. */
  const unit = useMemo(() => {
    const peak = all.reduce((m, b) => Math.max(m, b.scored, b.conceded), 0);
    if (peak === 0) return 0;
    return Math.min(22, Math.max(10, Math.round(110 / peak)));
  }, [all]);

  if (goals.length === 0) return null;

  const showFor = view !== "against";
  const showAgainst = view !== "for";
  const extent = bandExtent(band);

  /* pb-9 plus the last panel's own 14px margin clears the ~48px strip
     Shareable needs along the bottom: the share button sits inside this
     card's bottom-right corner, and the export draws a watermark on the
     left. Same reservation as press-height-table, sized for the margin. */
  return (
    <div className="@container rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] overflow-hidden pb-9">
      {/* Header */}
      <div className="flex flex-wrap items-start gap-4 border-b border-white/[0.05] px-[14px] py-4 @min-[560px]:px-[18px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
          <span className="text-eyebrow text-white/35">
            Goal timing · {seasonLabel}
          </span>
          <span className="text-title-small text-white/90">
            When {teamName} score
          </span>
          <span className="text-body-small text-white/40">
            Goals per 15 minute window · {competitionName}
          </span>
        </div>

        <div className="flex gap-4 @min-[560px]:gap-5">
          <Stat value={String(count.scored)} label="Scored" colour={teamColour} />
          <Stat value={String(count.conceded)} label="Conceded" colour={AGAINST} />
          {second !== null && (
            <Stat value={`${Math.round(second * 100)}%`} label="2nd half" />
          )}
        </div>
      </div>

      {/* View toggle */}
      <div className="flex flex-wrap items-center gap-3 px-[14px] py-3 @min-[560px]:px-[18px]">
        <div className="flex rounded-full border border-white/[0.08] bg-black/35 p-[3px]">
          {(
            [
              ["both", "Both", null],
              ["for", "Scored", teamColour],
              ["against", "Conceded", AGAINST],
            ] as const
          ).map(([key, label, dot]) => {
            const on = view === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                aria-pressed={on}
                className={`flex items-center gap-1.5 rounded-full px-[13px] py-[7px] transition-colors ${
                  on ? "bg-white/10" : ""
                }`}
              >
                <span
                  className="h-[7px] w-[7px] rounded-[2px]"
                  style={{
                    background:
                      dot ??
                      `linear-gradient(90deg, ${teamColour} 50%, ${AGAINST} 50%)`,
                  }}
                />
                <span
                  className={`whitespace-nowrap text-label-small ${
                    on ? "text-white" : "text-white/45"
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
        <span className="ml-auto text-eyebrow text-white/30">
          Tap a window
        </span>
      </div>

      {/* SIDE BY SIDE ONCE THE CARD IS WIDE ENOUGH. The chart is the shape of the season and the list is the goals behind whichever window is selected, so side by side the list reads as detail rather than as a second chart. A CONTAINER
          query, not a viewport one: what matters is the room this card has,
          not how wide the window is. */}
      <div className="@min-[880px]:flex @min-[880px]:items-start">
        <div className="min-w-0 @min-[880px]:w-[56%] @min-[880px]:shrink-0">
        {/* Bars: scored above the line, conceded below */}
        <div className="grid grid-cols-7 gap-1 px-[10px] pb-1.5 @min-[560px]:px-[14px]">
          {all.map((b) => {
            const on = band === b.index;
            return (
              <button
                key={b.index}
                type="button"
                onClick={() => setBand(b.index)}
                aria-pressed={on}
                className={`flex flex-col rounded-lg px-1 py-2 transition-colors ${
                  on ? "bg-white/[0.045]" : "hover:bg-white/[0.03]"
                }`}
              >
                {showFor && (
                  <span className="flex h-[128px] flex-col items-center justify-end gap-1.5">
                    <span
                      className="text-stat-xs leading-none"
                      style={{ color: on ? "#fff" : "rgba(255,255,255,0.5)" }}
                    >
                      {b.scored}
                    </span>
                    <span
                      className="w-full max-w-[64px] rounded-t-[5px] transition-all duration-300"
                      style={{
                        height: `${b.scored * unit}px`,
                        background: on ? teamColour : `${teamColour}52`,
                      }}
                    />
                  </span>
                )}

                <span className="h-px bg-white/[0.12]" />

                {showAgainst && (
                  <span className="flex h-[58px] flex-col items-center gap-1.5">
                    <span
                      className="w-full max-w-[64px] rounded-b-[5px] transition-all duration-300"
                      style={{
                        height: `${b.conceded * unit}px`,
                        background: on ? AGAINST : `${AGAINST}52`,
                      }}
                    />
                    <span
                      className="text-stat-xs leading-none"
                      style={{ color: on ? "#fff" : "rgba(255,255,255,0.5)" }}
                    >
                      {b.conceded}
                    </span>
                  </span>
                )}

                <span
                  className={`mt-2 text-center text-stat-xs ${
                    on ? "text-white" : "text-white/40"
                  }`}
                >
                  {b.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Every goal on one timeline */}
        <div className="flex flex-col gap-1.5 px-[14px] pb-1 pt-1.5 @min-[560px]:px-[18px]">
          <div className="relative h-[30px]">
            <span className="absolute inset-x-0 top-[14px] h-px bg-white/[0.1]" />
            <span
              className="absolute inset-y-0 rounded transition-all duration-300"
              style={{
                left: `${extent.left}%`,
                width: `${extent.width}%`,
                background: "rgba(255,255,255,0.05)",
              }}
            />
            <span
              className="absolute inset-y-0 w-px bg-white/[0.18]"
              style={{ left: `${HALF_TIME_PERCENT}%` }}
            />

            {visible.map((g, i) => (
              <button
                key={`${g.match_slug}-${g.minute}-${i}`}
                type="button"
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setHover(g);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "mouse") setHover(null);
                }}
                onClick={() => {
                  setHover((h) => (h === g ? null : g));
                  setBand(bandOf(g));
                }}
                aria-label={`${minuteLabel(g)} ${g.scorer ?? "Unknown"}`}
                className="absolute h-3 w-[5px] -translate-x-1/2 rounded-[2px] transition-opacity duration-300"
                style={{
                  left: `${timelinePercent(g)}%`,
                  top: g.is_for ? 2 : 16,
                  background: g.is_for ? teamColour : AGAINST,
                  opacity: bandOf(g) === band ? 1 : 0.3,
                }}
              />
            ))}

            {hover && (
              <span
                className="pointer-events-none absolute bottom-[34px] z-10 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-[7px] border border-white/[0.1] bg-[rgba(12,12,18,0.95)] px-2.5 py-1.5"
                style={{ left: `${clampTip(timelinePercent(hover))}%` }}
              >
                <span className="text-stat-xs text-white">
                  {minuteLabel(hover)}
                </span>
                <span className="text-label-small text-white/80">
                  {hover.scorer ?? "Unknown"}
                  {hover.is_own_goal ? " (OG)" : ""}
                </span>
              </span>
            )}
          </div>

          <div className="flex justify-between text-stat-xs text-white/30">
            <span>0&apos;</span>
            <span>HT</span>
            <span>90&apos;+</span>
          </div>
        </div>
        </div>
        <div className="min-w-0 flex-1">
        {/* The goals in the selected window */}
        <div className="m-[14px] mt-2.5 flex flex-col gap-3 rounded-[10px] border border-white/[0.05] bg-white/[0.02] p-3.5 @min-[560px]:m-[18px] @min-[560px]:mt-2.5">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <span className="text-title-xs text-white">
              {all[band].label} min
            </span>
            <span className="text-stat-xs text-white/45">
              {all[band].scored} scored · {all[band].conceded} conceded
            </span>
            <span className="flex-1" />
            {note && (
              <span className="text-body-small text-white/45">
                {note}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-0.5">
            {listed.length === 0 && (
              <span className="p-1.5 text-body-small text-white/40">
                No goals in this window.
              </span>
            )}

            {listed.map((g, i) => (
              <Link
                key={`${g.match_slug}-${g.minute}-${i}`}
                href={`/match/${g.match_slug}`}
                className="grid grid-cols-[46px_10px_minmax(0,1fr)] items-center gap-2.5 rounded-md px-1.5 py-2 transition-colors hover:bg-white/[0.04]"
              >
                <span className="text-stat-xs text-white">
                  {minuteLabel(g)}
                </span>
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: g.is_for ? teamColour : AGAINST }}
                />
                <span className="flex min-w-0 items-baseline gap-2">
                  <span className="whitespace-nowrap text-label-small text-white/90">
                    {g.scorer ?? "Unknown"}
                    {g.is_own_goal && <span className="text-white/40"> (OG)</span>}
                  </span>
                  <span className="truncate text-body-small text-white/45">
                    {g.is_home ? "v" : "away to"} {g.opponent}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

/* Keep the tooltip inside the card at both ends of the timeline. */
function clampTip(percent: number): number {
  return Math.min(88, Math.max(12, percent));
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
