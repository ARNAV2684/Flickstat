"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { MatchShot } from "@/types/match";

/* The club match page's Expected Goals card: both sides' xG as the headline,
   each side's goals against its xG on a shared scale, and two tiles for
   chance quality and volume. The bars grow in when the card scrolls into
   view.

   Counting follows the shot map. An own goal is not a shot and carries no
   xG; it is credited to the other side as "+1 OG" so the goals still add up
   to the score. On target is goals plus saved shots. */

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;

interface Side {
  name: string;
  short: string;
  badge: string | null;
  /** Clash-resolved and lifted for legibility. */
  colour: string;
}

interface Props {
  shots: MatchShot[];
  home: Side;
  away: Side;
  score: { home: number; away: number };
  matchweek: number | null;
}

interface Totals {
  xg: number;
  goals: number;
  ownGoalsFor: number;
  shots: number;
  onTarget: number;
}

function totals(shots: MatchShot[], side: "h" | "a"): Totals {
  const own = shots.filter((s) => s.side === side && !s.is_own_goal);
  return {
    xg: own.reduce((sum, s) => sum + s.xg, 0),
    goals: own.filter((s) => s.result === "Goal").length,
    // Own goals sit on the scorer's side but count for the other one.
    ownGoalsFor: shots.filter((s) => s.side !== side && s.is_own_goal).length,
    shots: own.length,
    onTarget: own.filter((s) => s.result === "Goal" || s.result === "SavedShot").length,
  };
}

const fmt = (v: number) => v.toFixed(2);

export function MatchExpectedGoals({ shots, home, away, score, matchweek }: Props) {
  const h = totals(shots, "h");
  const a = totals(shots, "a");
  const total = h.xg + a.xg;
  const homeShare = total > 0 ? h.xg / total : 0.5;
  // The side with more xG leads the visual weight; level stays even.
  const lead: "home" | "away" | null = h.xg > a.xg ? "home" : a.xg > h.xg ? "away" : null;
  const leader = lead === "away" ? away : home;
  const scaleMax = Math.max(3, Math.ceil(Math.max(h.xg, a.xg, h.goals, a.goals)));

  // Grow the bars once the card is on screen.
  const ref = useRef<HTMLDivElement>(null);
  const [go, setGo] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setGo(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const strong = (k: "home" | "away") => lead === null || lead === k;

  return (
    <div
      ref={ref}
      className="@container relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] shadow-[inset_0_1px_0_rgba(var(--fs-ink-rgb),0.05)]"
    >
      <div
        className={`pointer-events-none absolute top-0 h-60 w-[70%] ${lead === "away" ? "right-0" : "left-0"}`}
        style={{
          background: `radial-gradient(60% 90% at ${lead === "away" ? "90%" : "10%"} 20%, color-mix(in srgb, ${leader.colour} 14%, transparent), transparent 70%)`,
        }}
      />

      {/* ── Title ── */}
      <div className="relative flex min-w-0 flex-col gap-[5px] border-b border-text-primary/[0.05] px-[18px] pb-3.5 pt-[18px]">
        <span className="truncate font-mono text-[10px] uppercase tracking-[1px] text-text-primary/35 @xl:tracking-[2px]">
          <span className="@xl:hidden">{home.short} {score.home}–{score.away} {away.short}</span>
          <span className="hidden @xl:inline">{home.name} {score.home}–{score.away} {away.name}</span>
          {matchweek != null && (
            <>
              {" · "}
              <span className="@xl:hidden">MW {matchweek}</span>
              <span className="hidden @xl:inline">Matchweek {matchweek}</span>
            </>
          )}
        </span>
        <h2 className="text-[18px] font-extrabold leading-[1.1] text-text-primary/90">Expected Goals</h2>
      </div>

      {/* ── Headline ── */}
      <div className="relative flex flex-col gap-3.5 px-3.5 pb-[18px] pt-5 @xl:px-[18px] @xl:pb-[22px] @xl:pt-[26px]">
        <div className="flex items-end justify-between gap-3">
          <HeadlineSide side={home} xg={h.xg} strong={strong("home")} align="start" />
          {/* On a phone the label is just "xG share": the percentage's colour
              already says whose, and a club name here crowded the numbers. */}
          <div className="flex shrink-0 flex-col items-center gap-1.5 pb-1">
            <span className="font-mono text-[14px] font-bold leading-none @xl:text-[20px]" style={{ color: leader.colour }}>
              {Math.round((lead === "away" ? 1 - homeShare : homeShare) * 100)}%
            </span>
            <span className="whitespace-nowrap text-center font-mono text-[9px] uppercase tracking-[1.2px] text-text-primary/35 @xl:tracking-[1.4px]">
              <span className="@xl:hidden">{lead ? "xG share" : "Even xG"}</span>
              <span className="hidden @xl:inline">{lead ? `${leader.name}'s share of the xG` : "Each side's share of the xG"}</span>
            </span>
          </div>
          <HeadlineSide side={away} xg={a.xg} strong={strong("away")} align="end" />
        </div>
        <div className="flex h-2.5 gap-[3px]">
          <div
            className="min-w-1.5 rounded-l-[5px] rounded-r-sm transition-[width] duration-[1200ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
            style={{
              width: `${(go ? homeShare : 0.5) * 100}%`,
              background: home.colour,
              opacity: strong("home") ? 1 : 0.5,
              boxShadow: lead === "home" ? `0 0 16px color-mix(in srgb, ${home.colour} 45%, transparent)` : undefined,
            }}
          />
          <div
            className="min-w-1.5 flex-1 rounded-l-sm rounded-r-[5px]"
            style={{
              background: away.colour,
              opacity: strong("away") ? 1 : 0.5,
              boxShadow: lead === "away" ? `0 0 16px color-mix(in srgb, ${away.colour} 45%, transparent)` : undefined,
            }}
          />
        </div>
      </div>

      {/* ── Goals vs xG ── */}
      <div className="relative flex flex-col gap-3 border-t border-text-primary/[0.05] px-3.5 py-4 @xl:px-[18px] @xl:py-[18px]">
        <div className="flex items-baseline justify-between gap-2.5">
          <span className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[1.6px] text-text-primary/55">Goals vs xG</span>
          <span className="whitespace-nowrap text-[12px] leading-tight text-text-primary/35">Scale 0 to {scaleMax} goals</span>
        </div>
        {/* One grid for both rows, so the two bars share a width and a scale. */}
        <div className="grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 @xl:grid-cols-[120px_minmax(0,1fr)_auto]">
          <FinishingRow side={home} t={h} scaleMax={scaleMax} go={go} />
          <FinishingRow side={away} t={a} scaleMax={scaleMax} go={go} />
        </div>
        <div className="flex gap-3.5 text-[12px] leading-none text-text-primary/40">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-1.5 w-3.5 rounded-[3px]" style={{ background: `linear-gradient(90deg, ${home.colour}, ${away.colour})` }} />
            xG
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-[9px] w-[9px] rounded-full bg-greys-50 shadow-[0_0_0_1px_rgba(var(--fs-ink-rgb),0.3)]" />
            Goal scored
          </span>
        </div>
      </div>

      {/* ── Tiles ── */}
      <div className="relative grid grid-cols-2 gap-2 border-t border-text-primary/[0.05] px-2.5 py-3 @xl:px-[18px] @xl:pb-[18px] @xl:pt-3.5">
        <Tile
          label="xG per shot"
          sub={{ short: "Average chance quality", long: "Average quality of each chance" }}
          home={{ text: h.shots ? fmt(h.xg / h.shots) : "0.00", value: h.shots ? h.xg / h.shots : 0 }}
          away={{ text: a.shots ? fmt(a.xg / a.shots) : "0.00", value: a.shots ? a.xg / a.shots : 0 }}
          sides={{ home, away }}
        />
        <Tile
          label="Shots taken"
          sub={{ short: "On target in brackets", long: "Shots on target in brackets" }}
          home={{ text: `${h.shots} (${h.onTarget})`, value: h.shots }}
          away={{ text: `${a.shots} (${a.onTarget})`, value: a.shots }}
          sides={{ home, away }}
        />
      </div>
    </div>
  );
}

function Crest({ side, size }: { side: Side; size: number }) {
  return side.badge ? (
    <Image src={side.badge} alt="" width={size} height={size} className="shrink-0 object-contain" style={{ width: size, height: size }} />
  ) : (
    <span className="shrink-0 rounded-full" style={{ width: size, height: size, background: side.colour }} />
  );
}

function HeadlineSide({ side, xg, strong, align }: { side: Side; xg: number; strong: boolean; align: "start" | "end" }) {
  return (
    <div className={`flex min-w-0 flex-col gap-2.5 ${align === "end" ? "items-end" : "items-start"}`}>
      <div className={`flex min-w-0 items-center gap-2 ${align === "end" ? "flex-row-reverse" : ""}`}>
        <Crest side={side} size={22} />
        <span className="truncate text-[13px] font-bold leading-none" style={{ color: ink(strong ? 0.85 : 0.7) }}>
          <span className="@xl:hidden">{side.short}</span>
          <span className="hidden @xl:inline">{side.name}</span>
        </span>
      </div>
      <span
        className="font-mono text-4xl font-black leading-none tracking-[-1px] @xl:text-[72px] @xl:tracking-[-2px]"
        style={{
          color: ink(strong ? 1 : 0.45),
          textShadow: strong ? `0 0 28px color-mix(in srgb, ${side.colour} 45%, transparent)` : undefined,
        }}
      >
        {fmt(xg)}
      </span>
    </div>
  );
}

function FinishingRow({ side, t, scaleMax, go }: { side: Side; t: Totals; scaleMax: number; go: boolean }) {
  const diff = t.goals - t.xg;
  const up = diff >= 0;
  return (
    <>
      <span className="flex min-w-0 items-center gap-2">
        <Crest side={side} size={18} />
        <span className="hidden truncate text-[13px] font-bold leading-none text-text-primary/85 @xl:inline">{side.short}</span>
      </span>
      <div className="relative mr-2.5 h-[26px]">
        <div className="absolute inset-x-0 top-[9px] h-2 rounded" style={{ background: ink(0.05) }} />
        <div
          className="absolute left-0 top-[9px] h-2 rounded transition-[width] duration-[1200ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
          style={{ width: go ? `${(t.xg / scaleMax) * 100}%` : "0%", background: side.colour }}
        />
        {Array.from({ length: scaleMax - 1 }, (_, k) => (
          <span key={k} className="absolute top-[5px] h-4 w-px" style={{ left: `${((k + 1) / scaleMax) * 100}%`, background: ink(0.08) }} />
        ))}
        {Array.from({ length: t.goals }, (_, k) => (
          <span
            key={k}
            className="absolute top-[13px] -ml-[7px] -mt-[7px] h-3.5 w-3.5 rounded-full border-2 border-bg-primary bg-greys-50 transition-all duration-[400ms] ease-[cubic-bezier(.3,1.6,.5,1)] motion-reduce:transition-none"
            style={{
              left: `${((k + 1) / scaleMax) * 100}%`,
              opacity: go ? 1 : 0,
              transform: `scale(${go ? 1 : 0.2})`,
              transitionDelay: `${900 + k * 180}ms`,
              boxShadow: `0 0 0 1px ${ink(0.35)}, 0 0 10px ${ink(0.25)}`,
            }}
          />
        ))}
      </div>
      {/* Stacked on a phone so the bar keeps its length. */}
      <div className="flex flex-col items-end gap-1 whitespace-nowrap @xl:flex-row @xl:items-center @xl:gap-2">
        <span className="text-[12px] leading-none text-text-primary/50">
          <span className="@xl:hidden">{t.goals} from {fmt(t.xg)}</span>
          <span className="hidden @xl:inline">Scored {t.goals} from {fmt(t.xg)} xG</span>
        </span>
        <span className="flex items-center gap-1.5">
          {t.ownGoalsFor > 0 && (
            <span className="rounded-full bg-text-primary/[0.06] px-1.5 py-[3px] font-mono text-[10px] leading-none text-text-primary/55" title="Own goals in their favour, not counted against xG">
              +{t.ownGoalsFor} OG
            </span>
          )}
          <span
            className={`rounded-full px-1.5 py-[3px] font-mono text-[10px] leading-none ${up ? "text-green-400" : "text-red-400"}`}
            style={{ background: up ? "rgba(61,190,116,0.14)" : "rgba(229,72,77,0.14)" }}
          >
            {up ? "+" : "−"}
            {Math.abs(diff).toFixed(2)}
          </span>
        </span>
      </div>
    </>
  );
}

function Tile({
  label, sub, home, away, sides,
}: {
  label: string;
  sub: { short: string; long: string };
  home: { text: string; value: number };
  away: { text: string; value: number };
  sides: { home: Side; away: Side };
}) {
  // The better number reads full strength; level reads both.
  const homeStrong = home.value >= away.value;
  const awayStrong = away.value >= home.value;
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-[10px] border border-text-primary/[0.05] bg-text-primary/[0.025] p-3.5">
      <div className="flex flex-col gap-1">
        <span className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[1.4px] text-text-primary/40">{label}</span>
        <span className="text-[12px] leading-[1.3] text-text-primary/35">
          <span className="@xl:hidden">{sub.short}</span>
          <span className="hidden @xl:inline">{sub.long}</span>
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-1.5">
          <span className="hidden @xl:block"><Crest side={sides.home} size={14} /></span>
          <span className="whitespace-nowrap font-mono text-[15px] font-black leading-none @xl:text-[24px]" style={{ color: ink(homeStrong ? 1 : 0.45) }}>
            {home.text}
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="whitespace-nowrap font-mono text-[15px] font-black leading-none @xl:text-[24px]" style={{ color: ink(awayStrong ? 1 : 0.45) }}>
            {away.text}
          </span>
          <span className="hidden @xl:block"><Crest side={sides.away} size={14} /></span>
        </span>
      </div>
    </div>
  );
}
