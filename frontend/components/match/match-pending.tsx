"use client";

import { useSyncExternalStore } from "react";
import { clockMinute, pendingState, RAIL, type PendingStage } from "./match-pending-model";

/* A clock ticking every 30s. The snapshot is floored to the tick so it is
   stable between ticks, as useSyncExternalStore requires. */
const TICK = 30_000;
const subscribeClock = (onChange: () => void) => {
  const t = setInterval(onChange, TICK);
  return () => clearInterval(t);
};
const clockSnapshot = () => Math.floor(Date.now() / TICK) * TICK;

/* The match page between kickoff and the post-match scrape.

   Two ways in, both from app/match/[slug]/page.tsx:
     - no score yet: KickoffGate swaps the preview for this card at kickoff,
       and the stage is estimated from the clock (always labelled so);
     - score in, no event data: the result is recorded but the event-level
       scrape has not landed, so the stats tabs would be empty.

   The pitch is the explanation, not decoration: the scan line is the event
   feed being read, the dots are shots being plotted as it passes (sized like
   chances, in each club's colour, home attacking right), and the thread is a
   passing move being drawn. It is what this page turns into once data lands.
   Keyframes live in globals.css under "Match pending card"; reduced motion
   shows the finished frame, still. */

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;

interface Side {
  name: string;
  short: string;
  /** Clash-resolved and lifted for legibility. */
  colour: string;
}

interface Props {
  kickoffMs: number;
  /** False when only the match date is on record, so there is no clock. */
  kickoffKnown: boolean;
  /** Kickoff in the league's own clock, e.g. "15:00". */
  kickoffLabel: string | null;
  hasScore: boolean;
  home: Side;
  away: Side;
  matchweek: number | null;
}

const COPY: Record<PendingStage | "unknown", { title: string; body: string; caption: string }> = {
  unknown: {
    title: "Kicked off. The breakdown comes after.",
    body: "We don't follow club games live. Once the final whistle goes we collect every shot, pass and touch, and this page becomes the full match breakdown.",
    caption: "Match in progress",
  },
  "first-half": {
    title: "Underway. The breakdown comes after.",
    body: "We don't follow club games live. Once the final whistle goes we collect every shot, pass and touch, and this page becomes the full match breakdown.",
    caption: "Match in progress",
  },
  "half-time": {
    title: "Half-time, by the clock.",
    body: "We don't follow club games live. Once the final whistle goes we collect every shot, pass and touch, and this page becomes the full match breakdown.",
    caption: "Half-time",
  },
  "second-half": {
    title: "Second half underway.",
    body: "We don't follow club games live. Once the final whistle goes we collect every shot, pass and touch, and this page becomes the full match breakdown.",
    caption: "Match in progress",
  },
  "full-time": {
    title: "Full time. The numbers are on their way.",
    body: "The final whistle should have gone. We collect the event data after the match, and the full breakdown appears here as soon as it lands.",
    caption: "Waiting for match data",
  },
  processing: {
    title: "Result's in. The breakdown is being built.",
    body: "We have the final score. The event data behind the shot map, xG and pass networks is still on its way, and it appears here as soon as it lands.",
    caption: "Plotting events",
  },
};

/** What fills this page once the data lands, in the order it appears. */
const COMING = [
  "Key events",
  "Lineups",
  "Shot map",
  "Expected goals",
  "Momentum",
  "Match stats",
  "Attack routes",
  "Zone dominance",
  "Pass networks",
  "Player comparison",
];

export function MatchPending({ kickoffMs, kickoffKnown, kickoffLabel, hasScore, home, away, matchweek }: Props) {
  // The clock is never read on the server: the HTML is cached, so any time
  // it put in would be stale. A score needs no clock at all.
  const now = useSyncExternalStore(subscribeClock, clockSnapshot, () => null);

  const state = now !== null || hasScore
    ? pendingState(kickoffMs, now ?? kickoffMs, { hasScore, kickoffKnown })
    : null;
  const copy = COPY[state?.stage ?? "unknown"];

  let meta: string;
  if (state?.stage === "processing") meta = "Final score recorded · stats next";
  else if (!state || state.minute === null) meta = kickoffLabel ? `Kicked off ${kickoffLabel}` : "Kickoff time not on record";
  else if (state.stage === "full-time") meta = kickoffLabel ? `Kicked off ${kickoffLabel} · full time by the clock` : "Full time by the clock";
  else meta = `By the clock · ${clockMinute(state.minute)}`;

  return (
    <div className="@container relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] shadow-[inset_0_1px_0_rgba(var(--fs-ink-rgb),0.05)]">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-60"
        style={{
          background: `radial-gradient(55% 90% at 12% 0%, color-mix(in srgb, ${home.colour} 12%, transparent), transparent 70%), radial-gradient(55% 90% at 88% 0%, color-mix(in srgb, ${away.colour} 10%, transparent), transparent 70%)`,
        }}
      />

      {/* ── Title ── */}
      <div className="relative flex min-w-0 flex-col gap-2 px-[18px] pb-4 pt-[18px] @xl:px-6 @xl:pt-6">
        {/* The header directly above already names both clubs, so the
            eyebrow carries the status instead. */}
        <span className="flex min-w-0 items-center gap-2">
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className="mp-ping absolute inset-0 rounded-full bg-orange-500" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-orange-500" />
          </span>
          <span className="truncate font-mono text-[10px] uppercase tracking-[1.4px] text-text-primary/55 @xl:tracking-[2px]">
            {copy.caption}
            {matchweek != null && (
              <span className="text-text-primary/35">
                {" · "}
                <span className="@xl:hidden">MW {matchweek}</span>
                <span className="hidden @xl:inline">Matchweek {matchweek}</span>
              </span>
            )}
          </span>
        </span>
        <h2 className="text-balance text-[20px] font-extrabold leading-[1.15] text-text-primary/90 @xl:text-[24px]">
          {copy.title}
        </h2>
        <p className="max-w-[58ch] text-pretty text-[13px] leading-[1.55] text-text-primary/50 @xl:text-[14px]">
          {copy.body}
        </p>
      </div>

      {/* ── The pitch ── */}
      <div className="relative flex flex-col gap-3 border-y border-text-primary/[0.05] bg-text-primary/[0.012] px-3.5 py-3.5 @xl:px-6 @xl:py-5">
        {/* The dots are invented, so say so: next to a real score they
            would read as this match's shots. */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3 text-[12px] leading-none text-text-primary/55">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: home.colour }} />
              <span className="truncate">{home.short}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: away.colour }} />
              <span className="truncate">{away.short}</span>
            </span>
          </div>
          <span className="shrink-0 font-mono text-[10px] uppercase tracking-[1.2px] text-text-primary/35">Illustration</span>
        </div>
        <PitchScene home={home.colour} away={away.colour} />
      </div>

      {/* ── Where the match is ── */}
      <div className="relative flex flex-col gap-3 px-[18px] pb-1 pt-[18px] @xl:px-6">
        <div className="flex items-baseline justify-between gap-3">
          <span className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[1.6px] text-text-primary/55">Match status</span>
          <span className="truncate text-[12px] leading-tight text-text-primary/40 tabular-nums">{meta}</span>
        </div>
        <StatusRail progress={state?.progress ?? null} />
      </div>

      {/* ── What is coming ── */}
      <div className="relative flex flex-col gap-3 px-[18px] pb-[18px] pt-5 @xl:px-6 @xl:pb-6">
        <span className="font-mono text-[10px] uppercase tracking-[1.6px] text-text-primary/55">Coming to this page</span>
        <ul className="flex flex-wrap gap-1.5">
          {COMING.map((label, i) => (
            <li
              key={label}
              className="relative overflow-hidden rounded-full border border-text-primary/[0.06] px-2.5 py-[5px] text-[12px] leading-none text-text-primary/55"
            >
              <span
                aria-hidden
                className="mp-shimmer pointer-events-none absolute inset-0"
                style={{
                  background: `linear-gradient(90deg, transparent, ${ink(0.07)}, transparent)`,
                  animationDelay: `${i * 0.28}s`,
                }}
              />
              <span className="relative">{label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ─── KO → HT → FT → Stats ─── */
const STOPS = [
  { at: RAIL.ko, label: "KO" },
  { at: RAIL.ht, label: "HT" },
  { at: RAIL.ft, label: "FT" },
  { at: RAIL.stats, label: "Stats" },
];

function StatusRail({ progress }: { progress: number | null }) {
  const pct = progress === null ? null : Math.min(1, Math.max(0, progress)) * 100;
  return (
    <div className="pb-6 pt-1">
      <div className="relative h-[3px] rounded-full" style={{ background: ink(0.08) }}>
        {pct !== null && (
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-orange-500 transition-[width] duration-700 ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none"
            style={{ width: `${pct}%` }}
          />
        )}
        {STOPS.map((s) => {
          const reached = pct !== null && pct >= s.at * 100 - 0.01;
          return (
            <span
              key={s.label}
              className="absolute top-1/2 h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left: `${s.at * 100}%`,
                background: reached ? "var(--color-orange-500)" : "var(--color-bg-primary)",
                boxShadow: reached ? undefined : `inset 0 0 0 1.5px ${ink(0.18)}`,
              }}
            />
          );
        })}
        {pct !== null && (
          <span
            className="absolute top-1/2 flex h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${pct}%` }}
          >
            <span className="mp-ping absolute inset-0 rounded-full bg-orange-500" />
            <span className="relative h-[11px] w-[11px] rounded-full bg-orange-500 shadow-[0_0_0_3px_var(--color-bg-primary)]" />
          </span>
        )}
        {STOPS.map((s, i) => (
          <span
            key={`l-${s.label}`}
            className={`absolute top-3 font-mono text-[10px] uppercase tracking-[1.2px] text-text-primary/40 ${
              i === 0 ? "" : i === STOPS.length - 1 ? "-translate-x-full" : "-translate-x-1/2"
            }`}
            style={{ left: `${s.at * 100}%` }}
          >
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ─── The animated pitch ───
   105 x 68 m drawn at about 3.8 units per metre, inside a 420 x 272 box. */
const CYCLE = 7; // seconds; shared by the scan, the dots and the threads
const SWEEP = 0.7; // share of the cycle the scan line takes to cross
const BEAM_FROM = -40;
const BEAM_TO = 460;

/** When the scan line reaches x, so each dot pops as it is passed. */
const passAt = (x: number) => (SWEEP * CYCLE * (x - BEAM_FROM)) / (BEAM_TO - BEAM_FROM);

// [x, y, r]: r is chance size. Home attacks right, away attacks left.
const HOME_SHOTS: [number, number, number][] = [
  [300, 140, 2.4], [318, 170, 2.6], [330, 96, 3], [352, 120, 5], [361, 182, 3], [371, 142, 6.5], [386, 131, 4.2],
];
const AWAY_SHOTS: [number, number, number][] = [
  [44, 128, 4], [60, 150, 5.5], [70, 90, 3.2], [88, 104, 2.8], [95, 178, 2.5], [120, 134, 2.4],
];

const HOME_MOVE = "M150 206 C 180 194, 200 178, 215 166 S 245 116, 262 108 S 300 128, 318 130 S 355 140, 371 142";
const AWAY_MOVE = "M270 66 C 240 78, 220 94, 205 106 S 175 156, 158 164 S 120 144, 102 142 S 65 132, 49 130";

function PitchScene({ home, away }: { home: string; away: string }) {
  const line = ink(0.11);
  return (
    <svg viewBox="0 0 420 272" className="mx-auto block h-auto w-full max-w-[460px]" aria-hidden focusable="false">
      <defs>
        <linearGradient id="mp-beam-fill" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="rgb(var(--fs-ink-rgb))" stopOpacity="0" />
          <stop offset="1" stopColor="rgb(var(--fs-ink-rgb))" stopOpacity="0.07" />
        </linearGradient>
        <clipPath id="mp-pitch-clip">
          <rect x="10" y="10" width="400" height="252" rx="3" />
        </clipPath>
      </defs>

      {/* Markings */}
      <g fill="none" stroke={line} strokeWidth="1" vectorEffect="non-scaling-stroke">
        <rect x="10" y="10" width="400" height="252" rx="3" />
        <line x1="210" y1="10" x2="210" y2="262" />
        <circle cx="210" cy="136" r="35" />
        <rect x="10" y="59" width="63" height="154" />
        <rect x="347" y="59" width="63" height="154" />
        <rect x="10" y="101" width="21" height="70" />
        <rect x="389" y="101" width="21" height="70" />
        <path d="M73 108 A35 35 0 0 1 73 164" />
        <path d="M347 108 A35 35 0 0 0 347 164" />
        <rect x="5" y="122" width="5" height="28" />
        <rect x="410" y="122" width="5" height="28" />
      </g>
      <g fill={line}>
        <circle cx="210" cy="136" r="1.8" />
        <circle cx="52" cy="136" r="1.6" />
        <circle cx="368" cy="136" r="1.6" />
      </g>

      <g clipPath="url(#mp-pitch-clip)">
        {/* The feed being read */}
        <g className="mp-beam">
          <rect x="-36" y="10" width="36" height="252" fill="url(#mp-beam-fill)" />
          <line x1="0" y1="10" x2="0" y2="262" stroke={ink(0.22)} strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </g>

        {/* Passing moves, half a cycle apart */}
        <Move d={HOME_MOVE} colour={home} offset={0} />
        <Move d={AWAY_MOVE} colour={away} offset={CYCLE / 2} />

        {/* Shots, plotted as the scan passes */}
        {HOME_SHOTS.map(([x, y, r]) => (
          <Shot key={`h${x}`} x={x} y={y} r={r} colour={home} />
        ))}
        {AWAY_SHOTS.map(([x, y, r]) => (
          <Shot key={`a${x}`} x={x} y={y} r={r} colour={away} />
        ))}
      </g>
    </svg>
  );
}

function Shot({ x, y, r, colour }: { x: number; y: number; r: number; colour: string }) {
  return (
    <circle
      className="mp-dot"
      cx={x}
      cy={y}
      r={r}
      fill={`color-mix(in srgb, ${colour} 70%, transparent)`}
      stroke={colour}
      strokeWidth="1"
      style={{ animationDelay: `${passAt(x).toFixed(2)}s` }}
    />
  );
}

/** A move drawn out over half a cycle, with the ball riding its tip. The
 *  thread's CSS curve and the ball's keySplines are the same, so they stay
 *  together. */
function Move({ d, colour, offset }: { d: string; colour: string; offset: number }) {
  return (
    <g>
      <path
        className="mp-thread"
        d={d}
        pathLength={1}
        fill="none"
        stroke={colour}
        strokeWidth="1.6"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        style={{ animationDelay: `${-offset}s` }}
      />
      <g className="mp-ball">
        <circle r="3.4" fill={ink(0.95)} stroke={colour} strokeWidth="1.2">
          <animateMotion
            path={d}
            dur={`${CYCLE}s`}
            begin={`${-offset}s`}
            repeatCount="indefinite"
            calcMode="spline"
            keyPoints="0;1;1"
            keyTimes="0;0.5;1"
            keySplines="0.4 0 0.2 1;0 0 1 1"
          />
          <animate
            attributeName="opacity"
            values="0;1;1;0;0"
            keyTimes="0;0.04;0.5;0.6;1"
            dur={`${CYCLE}s`}
            begin={`${-offset}s`}
            repeatCount="indefinite"
          />
        </circle>
      </g>
    </g>
  );
}
