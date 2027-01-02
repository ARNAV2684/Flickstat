import type { CSSProperties } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { FplPitch, rowBottomPct } from "../fpl-pitch";
import { FplPitchLegend } from "../fpl-pitch-legend";
import { FplPitchPlate, FplPlateCell } from "../fpl-pitch-player";
import { GRID_TRACKS, PANEL_WIDTH, PITCH_WIDTH } from "../fpl-team-grid";
import sizing from "../pitch-type.module.css";

/**
 * The team page while the squad loads: the same layout, with bars for the data.
 *
 * NO READS AND NO CLOCK, so it is part of the page's first paint.
 *
 * THE FRAMES ARE THE REAL FRAMES. Every panel has the border, radius and padding
 * of the component it stands in for, the pitch and the name plates are the real
 * components, and a bar of text sits in a box the height of its own typography
 * preset (`Line`). So the heights come from the same classes as the loaded page
 * and change with it at each breakpoint.
 *
 * WHERE THE PAGE VARIES, IT DRAWS THE USUAL WEEK: the newest gameweek, one
 * flagged starter, one transfer, no player selected. Anything else is a row
 * more or less.
 *
 * AT LEAST A SCREEN TALL (`min-h-dvh`), so the site footer is never in view
 * while it is up.
 */

/** The page's quiet panel. */
const PANEL = "rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015]";
/** The desktop rail and aside draw a firmer edge. */
const SIDE_PANEL = "rounded-[14px] border border-text-primary/[0.1] bg-text-primary/[0.015]";

/** Stronger than the house fill, which is too faint to see on the light page. */
function Bone({ className }: { className: string }) {
  return (
    <Skeleton
      className={cn("bg-text-primary/[0.16] motion-reduce:animate-none", className)}
    />
  );
}

/** One line of text as a bar. `type` is the preset the real line is set in. */
function Line({ type, className }: { type: string; className: string }) {
  return (
    <div className={cn("flex min-w-0 items-center", type)}>
      {/* A zero-width space, so the box is the preset's line height. */}
      {"\u200b"}
      <Bone className={cn("h-[0.75em] max-w-full", className)} />
    </div>
  );
}

// ─── Header ───────────────────────────────────────────────────────────────────

/** `FplManagerBar`, with the deadline box on its right from `lg`. */
function ManagerBar() {
  return (
    <div className={cn(PANEL, "px-4 py-4 md:px-6")}>
      {/* Wraps like the real one: on a phone the gameweek drops to a second line. */}
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Line type="text-title-large" className="w-40 md:w-48" />
        <Line type="text-body-medium" className="w-20" />
        <div className="ml-auto">
          <Line type="text-eyebrow" className="w-20" />
        </div>
      </div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-12">
        <div className="shrink-0">
          {/* The real label is an inline span, so its line is the page's 24px. */}
          <div className="flex h-6 items-center">
            <Line type="text-eyebrow" className="w-16" />
          </div>
          <div className="mt-1.5">
            <Line type="text-stat-hero" className="w-16 md:w-20" />
          </div>
          <div className="mt-1.5">
            <Line type="text-body-medium" className="w-36" />
          </div>
        </div>
        {/* The extra pixel is the rank chip's, which sits a little low. */}
        <div className="flex gap-6 overflow-hidden pb-px lg:grid lg:flex-1 lg:grid-cols-4 lg:gap-x-6">
          {["w-14", "w-28", "w-20", "w-24"].map((width) => (
            <div key={width} className="flex shrink-0 flex-col gap-1.5">
              <Line type="text-eyebrow" className="w-12" />
              <Line type="text-stat-small" className={width} />
            </div>
          ))}
        </div>
        <div className="hidden shrink-0 rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-2.5 lg:block lg:self-center">
          <Countdown />
        </div>
      </div>
    </div>
  );
}

/** The deadline's clock, label and figures: the bar's box and the strip. */
function Countdown() {
  return (
    <div className="flex items-center gap-3">
      <Bone className="size-5 shrink-0 rounded-full" />
      <div className="flex flex-col gap-1">
        <Line type="text-eyebrow" className="w-36" />
        <Line type="text-stat-small" className="w-[228px]" />
      </div>
    </div>
  );
}

/** `FplDeadlineStrip`, phones and tablets. */
function DeadlineStrip() {
  return (
    <div className={cn(PANEL, "mt-3 px-4 py-3 md:px-6")}>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <Countdown />
        <div className="flex flex-col gap-1">
          <Line type="text-eyebrow" className="w-8" />
          <Line type="text-stat-small" className="w-12" />
        </div>
        <div className="flex flex-col gap-1">
          <Line type="text-eyebrow" className="w-10" />
          <Line type="text-stat-small" className="w-[105px]" />
        </div>
        <Bone className="h-10 w-[204px] rounded-[10px] sm:ml-auto" />
      </div>
    </div>
  );
}

/** `FplChipRail`, phones and tablets: two halves of four chips. */
function ChipRail() {
  return (
    <div className={cn(PANEL, "@container px-4 py-3")}>
      <div className="mb-2">
        <Line type="text-eyebrow" className="w-10" />
      </div>
      <div className="grid gap-y-3">
        {[0, 1].map((half) => (
          <div key={half}>
            <div className="mb-1.5">
              <Line type="text-eyebrow" className="w-14" />
            </div>
            <div className="grid grid-cols-2 gap-2 @[560px]:grid-cols-4">
              {[0, 1, 2, 3].map((chip) => (
                <div
                  key={chip}
                  className="flex min-w-0 items-center gap-2.5 rounded-[10px] border border-text-primary/[0.1] px-2.5 py-2"
                >
                  <Bone className="size-7 shrink-0 rounded-[8px]" />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <Line type="text-label-medium" className="w-16" />
                    <Line type="text-body-small" className="w-24" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── The pitch ────────────────────────────────────────────────────────────────

/**
 * `FplSquadAsOfNote`, which is there whenever the newest gameweek is. Its
 * sentence takes one, two or three lines depending on the column, so the real
 * words are set, unseen, and the bars are laid over however many they take.
 */
function AsOfNote() {
  return (
    <div className="mb-3 flex items-start gap-2.5 rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-3 py-2">
      <Bone className="mt-[2px] size-4 shrink-0 rounded-full" />
      <div className="relative min-w-0 overflow-hidden">
        <p className="invisible text-body-medium">
          Squad as of <span className="text-label-medium">Gameweek 20</span>.
          Transfers you make now show here after the Gameweek 20 deadline.
        </p>
        <div className="absolute inset-0">
          <Line type="text-body-medium" className="w-full" />
          <Line type="text-body-medium" className="w-4/5" />
          <Line type="text-body-medium" className="w-1/2" />
        </div>
      </div>
    </div>
  );
}

/** `FplGameweekSwitcher`. */
function Switcher() {
  return (
    <div
      className={cn(PANEL, "mb-3 flex items-center justify-between gap-2 p-1.5 md:mb-4")}
    >
      <Bone className="size-9 rounded-[10px]" />
      <Line type="text-stat-small" className="w-32" />
      <Bone className="size-9 rounded-[10px]" />
    </div>
  );
}

/**
 * One player: a figure on the grass over the real plate. The figure's box and
 * `sizing.card` are `FplPitchFigure`'s and `FplPlayerCard`'s. Change them
 * together.
 */
function PlayerSlot() {
  return (
    <div className={cn("relative w-full", sizing.card)}>
      <div className="relative aspect-[1/0.66] w-full overflow-hidden @max-[539px]:aspect-[1/0.59]">
        <Bone className="absolute left-1/2 top-[10%] aspect-square h-[46%] -translate-x-1/2 rounded-full bg-greys-50/65 dark:bg-greys-50/35" />
        <Bone className="absolute bottom-0 left-1/2 h-[38%] w-[56%] -translate-x-1/2 rounded-b-none rounded-t-full bg-greys-50/65 dark:bg-greys-50/35" />
      </div>
      <div className="relative">
        <FplPitchPlate name={"\u00a0"}>
          {["flex-[1.15]", "flex-1", "flex-1 @max-[539px]:hidden"].map((cell, i) => (
            <FplPlateCell
              key={i}
              className={cn("bg-greys-200 dark:bg-greys-700/60", cell)}
            >
              <Bone className="h-[0.6em] w-3/5 rounded-[2px]" />
            </FplPlateCell>
          ))}
        </FplPitchPlate>
        {/* Centred on the plate's name line, which is 1.7em deep. */}
        <Bone className="absolute left-1/2 top-[0.5em] h-[0.7em] w-3/5 -translate-x-1/2 rounded-[2px]" />
      </div>
    </div>
  );
}

/* A player's width and the closest two may stand, in % of the pitch: `CARD`,
   `CARD_NARROW` and `GUTTER` in fpl-squad-layout.tsx. That file also narrows a
   row of five, which this formation does not have. */
const CARD = 17;
const CARD_NARROW = 19.5;
const GUTTER = 1.2;

/** Keeper, defence, midfield, attack. */
const FORMATION = [1, 4, 4, 2];

/** Where player `i` of a row of `n` stands, in % of the pitch's width. */
function centre(i: number, n: number, card: number): number {
  return 50 + (i - (n - 1) / 2) * Math.max(100 / (n + 1), card + GUTTER);
}

function StartingEleven() {
  return FORMATION.map((n, row) =>
    Array.from({ length: n }, (_, i) => (
      <div
        key={`${row}-${i}`}
        className="absolute left-(--x) w-(--w) -translate-x-1/2 @max-[539px]:left-(--x-narrow) @max-[539px]:w-(--w-narrow)"
        style={
          {
            bottom: `${rowBottomPct(row)}%`,
            "--x": `${centre(i, n, CARD)}%`,
            "--w": `${CARD}%`,
            "--x-narrow": `${centre(i, n, CARD_NARROW)}%`,
            "--w-narrow": `${CARD_NARROW}%`,
          } as CSSProperties
        }
      >
        <PlayerSlot />
      </div>
    )),
  );
}

function Bench() {
  return (
    <div className="flex h-full items-end justify-around px-[1.5%] pb-[1.8%]">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="relative w-[17%] @max-[539px]:w-[19.5%]">
          <PlayerSlot />
        </div>
      ))}
    </div>
  );
}

// ─── Beside and below the pitch ───────────────────────────────────────────────

/** `FplPlayerRail` with nobody selected. */
function PlayerRail() {
  return (
    <div className={cn(SIDE_PANEL, "hidden flex-1 flex-col px-5 pb-5 pt-6 lg:flex")}>
      <div className="flex flex-1 flex-col justify-center gap-8 py-4">
        <div className="flex flex-col items-center gap-3">
          <Bone className="h-[118px] w-[150px] rounded-[12px]" />
          <div className="mt-2">
            <Line type="text-title-medium" className="w-32" />
          </div>
          <div className="flex flex-col items-center">
            <Line type="text-body-medium" className="w-[270px]" />
            <Line type="text-body-medium" className="w-[240px]" />
            <Line type="text-body-medium" className="w-20" />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Line type="text-eyebrow" className="w-32" />
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="flex items-center gap-3 rounded-[10px] border border-text-primary/[0.08] bg-text-primary/[0.02] px-3 py-2.5"
            >
              <Bone className="size-11 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1">
                <Line type="text-label-medium" className="w-28" />
                <Line type="text-body-small" className="w-48" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-text-primary/[0.06] pt-3">
        <Line type="text-stat-xs" className="w-20" />
      </div>
    </div>
  );
}

/** A label on the left and its figure on the right, 36px deep. */
function SideRow({ label, figure }: { label: string; figure: string }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3">
      <Bone className={cn("h-2.5", label)} />
      <Bone className={cn("h-2.5", figure)} />
    </div>
  );
}

/** `FplDeadlineCard`: one flagged starter, the bank, the half's four chips. */
function DeadlineCard() {
  return (
    <div className={cn(SIDE_PANEL, "p-4 pb-2.5")}>
      <Line type="text-title-xs" className="w-40" />
      <div className="mt-2 flex items-center gap-3 py-2">
        <Bone className="size-10 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1">
          <Line type="text-label-medium" className="w-24" />
          <Line type="text-body-small" className="w-40" />
          {/* His news takes a second line while the column is narrowest. */}
          <div className="hidden xl:max-[1400px]:block">
            <Line type="text-body-small" className="w-20" />
          </div>
        </div>
      </div>
      <div className="mt-3 border-t border-text-primary/[0.08] pt-2">
        <SideRow label="w-20" figure="w-12" />
        {/* The price-changes row, which is up top below `xl`. */}
        <div className="hidden xl:block">
          <SideRow label="w-36" figure="w-4" />
        </div>
      </div>
      <div className="mt-2 border-t border-text-primary/[0.08] pt-3">
        <Line type="text-label-medium" className="w-12" />
        <div className="mt-1">
          <SideRow label="w-20" figure="w-20" />
          <SideRow label="w-16" figure="w-20" />
          <SideRow label="w-24" figure="w-20" />
          <SideRow label="w-28" figure="w-20" />
        </div>
      </div>
    </div>
  );
}

/** `FplGameweekPanel`'s recap, with one transfer. */
function GameweekRecap() {
  return (
    <div className={cn(SIDE_PANEL, "p-4")}>
      <Line type="text-title-xs" className="w-28" />
      <div className="mt-3 grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-0.5">
            {/* The real label is an inline button, so its line is 24px. */}
            <div className="flex h-6 items-center">
              <Line type="text-body-small" className="w-14" />
            </div>
            <Line type="text-stat-small" className="w-8" />
          </div>
        ))}
      </div>
      <div className="mt-4 border-t border-text-primary/[0.08] pt-3">
        <div className="flex min-h-6 items-center">
          <Line type="text-label-medium" className="w-20" />
        </div>
        <div className="mt-0.5">
          <Line type="text-body-small" className="w-36" />
        </div>
        <div className="mt-3 flex gap-4">
          {[0, 1].map((side) => (
            <div key={side} className="min-w-0 flex-1">
              <Line type="text-label-small" className="w-8" />
              <div className="mt-1 pt-2">
                <Line type="text-body-medium" className="w-24" />
                <Line type="text-stat-xs" className="w-20" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── The page ─────────────────────────────────────────────────────────────────

export function SquadSkeleton() {
  return (
    <div role="status" aria-label="Loading your FPL team" className="min-h-dvh">
      <div aria-hidden="true">
        <ManagerBar />

        {/* The price-changes link. */}
        <div className="mt-2 flex min-h-11 items-center gap-1.5 lg:min-h-9 xl:hidden">
          <Bone className="size-4 shrink-0" />
          <Line type="text-label-small" className="w-72" />
        </div>

        <div className="lg:hidden">
          <DeadlineStrip />
        </div>
        <div className="mt-4 lg:hidden">
          <ChipRail />
        </div>

        {/* The page's own grid classes, or the pitch moves when the squad
            lands. */}
        <div
          className="mt-4 grid grid-cols-1 items-start gap-4 md:mt-6 lg:grid-cols-[var(--fpl-pitch-w)_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[var(--fpl-aside-w)_var(--fpl-pitch-w)_minmax(320px,1fr)] xl:gap-4 min-[1400px]:gap-6"
          style={GRID_TRACKS}
        >
          <div className={cn(PITCH_WIDTH, "xl:col-start-2 xl:row-start-1")}>
            <AsOfNote />
            <Switcher />
            <FplPitch bench={<Bench />}>
              <StartingEleven />
            </FplPitch>
            <div className="mt-2 flex justify-center">
              <Line type="text-eyebrow" className="w-56" />
            </div>
            {/* "How subs work": a 20px button and the 8px gap under it. */}
            <div className="mt-2 flex h-7 justify-center">
              <Bone className="h-3 w-28" />
            </div>
            {/* The key is the same for every squad, so it is the real one. */}
            <div className="mt-3 flex justify-center">
              <FplPitchLegend />
            </div>
          </div>

          {/* The rail ends level with the bench. The page measures that in the
              browser (`FplMatchPitchHeight`); here it fills the row less the
              118px of notes under the pitch. */}
          <div
            className={cn(
              PANEL_WIDTH,
              "lg:mb-[118px] lg:flex lg:flex-col lg:self-stretch xl:col-start-3 xl:row-start-1",
            )}
          >
            <PlayerRail />
            {/* The phone's closed "Gameweek & transfers" row. */}
            <div className={cn(PANEL, "mt-4 flex h-11 items-center px-4 lg:hidden")}>
              <Line type="text-eyebrow" className="w-40" />
            </div>
          </div>

          <div className="hidden gap-4 lg:col-span-2 lg:grid lg:grid-cols-2 xl:col-span-1 xl:col-start-1 xl:row-start-1 xl:grid-cols-1">
            <DeadlineCard />
            <GameweekRecap />
          </div>
        </div>
      </div>
    </div>
  );
}
