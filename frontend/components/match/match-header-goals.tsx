"use client";

import { useCallback, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { MatchHeaderGoal } from "@/types/match";
import { shareLink } from "@/lib/utils/share";

/* The scorer rows and the game-state strip share one hover: pointing at a goal
   in either lights up the same goal in the other. Everything else in the
   header is server-rendered; this is the only part that needs state. */

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;

/** Minute as the timeline writes it, with the half deciding stoppage time:
 *  first-half stoppage reaches 50' and the second half starts at 45', so the
 *  minute alone cannot tell 45+3' from 48'. */
export function goalMinuteLabel(g: Pick<MatchHeaderGoal, "minute" | "period">): string {
  if (g.period === "FirstHalf" && g.minute > 45) return `45+${g.minute - 45}'`;
  if (g.minute > 90) return `90+${g.minute - 90}'`;
  return `${g.minute}'`;
}

/** Where a goal sits on a 0' to 90' strip, half-time in the middle. */
function stripPosition(g: MatchHeaderGoal): number {
  const m = g.period === "FirstHalf" ? Math.min(g.minute, 45) : Math.min(Math.max(g.minute, 45), 90);
  return Math.max(0, Math.min(90, m));
}

interface Props {
  goals: MatchHeaderGoal[];
  homeColour: string;
  awayColour: string;
  homeName: string;
  awayName: string;
}

export function MatchHeaderGoals({ goals, homeColour, awayColour, homeName, awayName }: Props) {
  const [hov, setHov] = useState(-1);
  const sideColour = (s: "home" | "away") => (s === "home" ? homeColour : awayColour);

  const rows = goals.map((g, i) => ({ g, i }));
  const home = rows.filter((r) => r.g.side === "home");
  const away = rows.filter((r) => r.g.side === "away");

  // A goalless match still gets the strip ("Level throughout"); only the
  // scorer rows are skipped.
  return (
    <div className="relative grid grid-cols-2 gap-x-4 px-3.5 pb-4 pt-1 @xl:gap-x-12 @xl:px-7 @xl:pb-5">
      {goals.length > 0 && (
        <>
          <div className="flex min-w-0 flex-col items-end gap-0.5">
            {home.map(({ g, i }) => (
              <GoalRow key={i} goal={g} align="end" on={hov === i} colour={sideColour(g.side)}
                onEnter={() => setHov(i)} onLeave={() => setHov(-1)} />
            ))}
          </div>
          <div className="flex min-w-0 flex-col items-start gap-0.5">
            {away.map(({ g, i }) => (
              <GoalRow key={i} goal={g} align="start" on={hov === i} colour={sideColour(g.side)}
                onEnter={() => setHov(i)} onLeave={() => setHov(-1)} />
            ))}
          </div>
        </>
      )}
      <GameStateStrip
        goals={goals}
        hov={hov}
        setHov={setHov}
        homeColour={homeColour}
        awayColour={awayColour}
        homeName={homeName}
        awayName={awayName}
      />
    </div>
  );
}

function GoalRow({
  goal, align, on, colour, onEnter, onLeave,
}: {
  goal: MatchHeaderGoal; align: "start" | "end"; on: boolean; colour: string;
  onEnter: () => void; onLeave: () => void;
}) {
  const avatar = goal.photo_url ? (
    <Image
      src={goal.photo_url}
      alt=""
      width={22}
      height={22}
      className="h-[22px] w-[22px] shrink-0 rounded-full object-cover object-top"
      style={{ background: `${colour}33`, boxShadow: `0 0 0 1px ${colour}66` }}
    />
  ) : (
    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colour }} />
  );
  const name = goal.player_slug ? (
    <Link href={`/player/${goal.player_slug}`} className="hover:underline">{goal.player_name}</Link>
  ) : (
    goal.player_name
  );
  const tags = (
    <>
      {goal.is_own_goal && <span className="font-mono text-[10px] font-bold text-red-400/90">OG</span>}
      {goal.is_penalty && <span className="font-mono text-[10px] text-text-primary/45">pen</span>}
    </>
  );
  const parts = [
    <span key="n" className="min-w-0 text-[11.5px] font-semibold leading-tight @xl:text-[12.5px]"
      style={{ color: on ? ink(1) : ink(0.78) }}>{name}</span>,
    <span key="t" className="flex shrink-0 items-center gap-1">{tags}</span>,
    <span key="m" className="min-w-6 shrink-0 font-mono text-[10.5px] tabular-nums text-text-primary/40"
      style={{ textAlign: align === "end" ? "right" : "left" }}>{goalMinuteLabel(goal)}</span>,
    <span key="a" className="shrink-0">{avatar}</span>,
  ];
  return (
    <div
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className="flex max-w-full items-center gap-[7px] rounded-md px-1.5 py-[3px] transition-colors duration-200"
      style={{ background: on ? ink(0.06) : "transparent" }}
    >
      {align === "end" ? parts : [...parts].reverse()}
    </div>
  );
}

function GameStateStrip({
  goals, hov, setHov, homeColour, awayColour, homeName, awayName,
}: {
  goals: MatchHeaderGoal[]; hov: number; setHov: (i: number) => void;
  homeColour: string; awayColour: string; homeName: string; awayName: string;
}) {
  const model = useMemo(() => {
    const ordered = goals.map((g, i) => ({ g, i, at: stripPosition(g) })).sort((a, b) => a.at - b.at || a.g.minute - b.g.minute);
    const cuts = [0, ...ordered.map((o) => o.at), 90];
    let h = 0;
    let a = 0;
    const led = { home: 0, away: 0 };
    const segs: { left: number; width: number; diff: number; label: string; after: number }[] = [];
    for (let k = 0; k < cuts.length - 1; k++) {
      if (k > 0) {
        if (ordered[k - 1].g.side === "home") h++;
        else a++;
      }
      const len = cuts[k + 1] - cuts[k];
      if (len <= 0) continue;
      const d = h - a;
      if (d > 0) led.home += len;
      if (d < 0) led.away += len;
      segs.push({ left: cuts[k], width: len, diff: d, label: len >= 12 ? `${h}–${a}` : "", after: k > 0 ? ordered[k - 1].i : -1 });
    }
    // Minute labels that would collide are hidden until hovered.
    const marks: ((typeof ordered)[number] & { pct: number; show: boolean })[] = [];
    for (const o of ordered) {
      const pct = (o.at / 90) * 100;
      const prev = [...marks].reverse().find((m) => m.show);
      marks.push({ ...o, pct, show: !prev || pct - prev.pct >= 6 });
    }
    return { segs, marks, led };
  }, [goals]);

  const ledLine =
    model.led.home > 0 && model.led.away > 0
      ? `${homeName} led for ${model.led.home} minutes, ${awayName} for ${model.led.away}`
      : model.led.home > 0
        ? `${homeName} led for ${model.led.home} minutes`
        : model.led.away > 0
          ? `${awayName} led for ${model.led.away} minutes`
          : "Level throughout";

  const opacity = (d: number) => [0, 0.35, 0.6, 0.85][Math.min(3, Math.abs(d))];

  return (
    <div className="col-span-2 mt-3.5 flex flex-col gap-2.5 border-t border-text-primary/[0.05] pt-3.5 @xl:mt-4 @xl:pt-4">
      <div className="flex items-baseline justify-between gap-2.5">
        <span className="font-mono text-[9px] uppercase tracking-[1.5px] text-text-primary/35">Game state</span>
        <span className="text-[11px] font-medium leading-tight text-text-primary/55">{ledLine}</span>
      </div>
      <div className="relative h-[62px]">
        {model.marks.map((k) => {
          const on = hov === k.i;
          const colour = k.g.side === "home" ? homeColour : awayColour;
          return (
            <div
              key={k.i}
              onMouseEnter={() => setHov(k.i)}
              onMouseLeave={() => setHov(-1)}
              className="absolute top-0 z-[2] flex -translate-x-1/2 cursor-pointer flex-col items-center gap-1"
              style={{ left: `${k.pct}%` }}
            >
              <span className="whitespace-nowrap font-mono text-[9.5px] leading-none transition-colors duration-200"
                style={{ color: on ? ink(1) : ink(0.45), visibility: k.show || on ? "visible" : "hidden" }}>
                {goalMinuteLabel(k.g)}
              </span>
              <span
                className="rounded-full border-2 border-[var(--color-bg-primary)] transition-all duration-200"
                style={{ width: on ? 12 : 10, height: on ? 12 : 10, background: colour, boxShadow: on ? `0 0 0 3px ${ink(0.15)}` : "none" }}
              />
              <span className="h-1.5 w-px" style={{ background: ink(0.25) }} />
            </div>
          );
        })}
        {model.segs.map((s, j) => {
          const active = hov >= 0 && hov === s.after;
          const colour = s.diff > 0 ? homeColour : awayColour;
          const op = Math.min(1, opacity(s.diff) + (active ? 0.15 : 0));
          return (
            <div key={j}>
              <div
                className="absolute top-8 h-3 rounded-[3px] transition-colors duration-200"
                style={{
                  left: `calc(${(s.left / 90) * 100}% + 1px)`,
                  width: `calc(${(s.width / 90) * 100}% - 2px)`,
                  background: s.diff === 0 ? ink(0.07) : `color-mix(in srgb, ${colour} ${Math.round(op * 100)}%, transparent)`,
                }}
              />
              {s.label && (
                <span className="absolute top-[50px] -translate-x-1/2 whitespace-nowrap font-mono text-[9.5px] leading-none"
                  style={{ left: `${((s.left + s.width / 2) / 90) * 100}%`, color: active ? ink(1) : ink(0.45) }}>
                  {s.label}
                </span>
              )}
            </div>
          );
        })}
        <div className="absolute left-1/2 top-7 h-5 w-px" style={{ background: ink(0.35) }} />
      </div>
      <div className="flex justify-between font-mono text-[9px] tracking-[1px] text-text-primary/30">
        <span>0&apos;</span><span>HT</span><span>90&apos;</span>
      </div>
    </div>
  );
}

/** The round share button in the header's top bar: shares this match page. */
export function MatchHeaderShare({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  const onShare = useCallback(async () => {
    const outcome = await shareLink({ url: window.location.href.split("?")[0], title: `${title} | FlickStat` });
    if (outcome === "copied") {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [title]);
  return (
    <button
      type="button"
      onClick={onShare}
      aria-label="Share this match"
      title={copied ? "Link copied" : "Share"}
      className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-text-primary/[0.06] bg-greys-950/40 text-text-primary/65 transition-colors hover:bg-greys-950/60 hover:text-text-primary"
    >
      {copied ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><path d="m16 6-4-4-4 4" /><path d="M12 2v13" />
        </svg>
      )}
    </button>
  );
}
