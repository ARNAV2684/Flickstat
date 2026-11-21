"use client";

import { useState } from "react";
import Image from "next/image";
import type { MatchHeatmapData, TerritorialZone } from "@/types/match";

/* The club match page's Zone Dominance card: the pitch in six zones (thirds,
   split left and right), each showing which side had more of the ball there,
   or where one side's actions happened. Data: get_match_heatmap, on-ball
   actions per team in its own direction of play.

   Both teams share one pitch drawn in the home side's direction, so an away
   zone is turned round: its attacking third is the home side's defensive
   third, and its left is the home side's right. Wide, the pitch lies
   landscape with home attacking right (a team's left is the top); on a phone
   it stands portrait with home attacking up. */

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;
const mix = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct.toFixed(1)}%, transparent)`;

interface Side {
  name: string;
  short: string;
  badge: string | null;
  /** Clash-resolved and lifted for legibility. */
  colour: string;
}

interface Props {
  heatmap: MatchHeatmapData;
  home: Side;
  away: Side;
  score: { home: number; away: number };
  matchweek: number | null;
}

type Mode = "control" | "home" | "away";
const THIRD = ["def", "mid", "att"] as const;
const CHANNEL = ["left", "right"] as const;

function touches(zones: TerritorialZone[], third: number, channel: number): number {
  const key = `${THIRD[third]}_${CHANNEL[channel]}`;
  return zones.find((z) => z.zone === key)?.touches ?? 0;
}

const LANDSCAPE =
  "M 4 4 H 1046 V 676 H 4 Z M 525 4 V 676 M 4 172 H 170 V 508 H 4 M 4 264 H 60 V 416 H 4 M 1046 172 H 880 V 508 H 1046 M 1046 264 H 990 V 416 H 1046 M 595 340 A 70 70 0 1 0 455 340 A 70 70 0 1 0 595 340";
const PORTRAIT =
  "M 4 4 H 676 V 1046 H 4 Z M 4 525 H 676 M 172 4 V 170 H 508 V 4 M 264 4 V 60 H 416 V 4 M 172 1046 V 880 H 508 V 1046 M 264 1046 V 990 H 416 V 1046 M 340 595 A 70 70 0 1 0 340 455 A 70 70 0 1 0 340 595";

export function MatchZoneDominance({ heatmap, home, away, score, matchweek }: Props) {
  const [mode, setMode] = useState<Mode>("control");
  const [hov, setHov] = useState<number | null>(null);

  // Six zones in the home side's direction: t 0 = its defensive third,
  // c 0 = its left. The away count is the mirrored zone.
  const zones = [0, 1, 2].flatMap((t) =>
    [0, 1].map((c) => ({ t, c, h: touches(heatmap.home, t, c), a: touches(heatmap.away, 2 - t, 1 - c) })),
  );
  const homeTotal = zones.reduce((s, z) => s + z.h, 0);
  const awayTotal = zones.reduce((s, z) => s + z.a, 0);
  const maxH = Math.max(1, ...zones.map((z) => z.h));
  const maxA = Math.max(1, ...zones.map((z) => z.a));

  const thirdName = (t: number) => (t === 0 ? `${home.short}'s defensive third` : t === 1 ? "Middle third" : `${home.short}'s attacking third`);
  const share = (z: (typeof zones)[number]) => (z.h + z.a > 0 ? z.h / (z.h + z.a) : 0.5);

  const headline = (() => {
    if (mode === "control") {
      const won = zones.filter((z) => z.h > z.a).length;
      const lost = zones.filter((z) => z.a > z.h).length;
      const leader = won >= lost ? home : away;
      const best = zones.reduce((b, z) => (Math.abs(share(z) - 0.5) > Math.abs(share(b) - 0.5) ? z : b));
      const bestPct = Math.round(Math.max(share(best), 1 - share(best)) * 100);
      const where = best.t === 1 ? "the middle third" : best.t === 0 ? `${home.short}'s defensive third` : `${home.short}'s attacking third`;
      if (won === 6 || lost === 6) return `${leader.short} had more of the ball than ${leader === home ? away.short : home.short} in all six zones, peaking at ${bestPct}% in ${where}.`;
      if (won === lost) return `The zones split three each; the most one-sided was ${where}, at ${bestPct}%.`;
      return `${leader.short} controlled ${Math.max(won, lost)} of the six zones, most of all ${where} (${bestPct}%).`;
    }
    const k = mode;
    const side = k === "home" ? home : away;
    const total = k === "home" ? homeTotal : awayTotal;
    // In the side's own direction: the home view's third t is the away side's third 2 - t.
    const byOwnThird = [0, 1, 2].map((own) =>
      zones.filter((z) => (k === "home" ? z.t === own : 2 - z.t === own)).reduce((s, z) => s + (k === "home" ? z.h : z.a), 0),
    );
    const top = byOwnThird.indexOf(Math.max(...byOwnThird));
    const pct = total > 0 ? Math.round((byOwnThird[top] / total) * 100) : 0;
    if (top === 0) return `${side.short} were pinned back: ${pct}% of their actions came in their own defensive third.`;
    if (top === 1) return `${side.short} did most of their work in midfield: ${pct}% of their actions came in the middle third.`;
    return `${side.short} lived in the final third: ${pct}% of their actions came in the opponent's third.`;
  })();

  // Field tilt: each side's share of the touches in its attacking third.
  const homeAtt = zones.filter((z) => z.t === 2).reduce((s, z) => s + z.h, 0);
  const awayAtt = zones.filter((z) => z.t === 0).reduce((s, z) => s + z.a, 0);
  const tilt = homeAtt + awayAtt > 0 ? Math.round((homeAtt / (homeAtt + awayAtt)) * 100) : 50;

  const active = hov != null ? zones[hov] : null;
  const modes: { id: Mode; long: string; short: string; dot: string }[] = [
    { id: "control", long: "Who controlled it", short: "Control", dot: `linear-gradient(90deg, ${home.colour} 50%, ${away.colour} 50%)` },
    { id: "home", long: `${home.short}'s touches`, short: home.short, dot: home.colour },
    { id: "away", long: `${away.short}'s touches`, short: away.short, dot: away.colour },
  ];
  const sub =
    mode === "control"
      ? "Which team had more of the ball in each part of the pitch."
      : mode === "home"
        ? `Where ${home.short}'s on-ball actions happened.`
        : `Where ${away.short}'s on-ball actions happened, shown in ${home.short}'s direction of play.`;

  return (
    <div className="@container relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] shadow-[inset_0_1px_0_rgba(var(--fs-ink-rgb),0.05)]">
      {/* ── Title ── */}
      <div className="flex min-w-0 flex-col gap-[5px] border-b border-text-primary/[0.05] px-[18px] pb-3.5 pt-[18px]">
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
        <h2 className="text-[18px] font-extrabold leading-[1.1] text-text-primary/90">Zone Dominance</h2>
        <p className="text-[12px] leading-[1.4] text-text-primary/40">{sub}</p>
      </div>

      {/* ── Mode and headline ── */}
      <div className="flex flex-col gap-3 px-3 pb-1 pt-3 @xl:px-[18px] @xl:pt-3.5">
        <div className="grid grid-cols-3 rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.03] p-[3px] dark:bg-black/30">
          {modes.map((m) => {
            const on = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                onClick={() => setMode(m.id)}
                className="flex min-w-0 items-center justify-center gap-[7px] rounded-lg px-1 py-[9px] transition-colors duration-300"
                style={{ background: on ? ink(0.09) : "transparent" }}
              >
                <span className="h-2 w-2 flex-none rounded-[2px]" style={{ background: m.dot }} />
                <span className="truncate text-[12px] font-semibold leading-none" style={{ color: on ? ink(1) : ink(0.55) }}>
                  <span className="@xl:hidden">{m.short}</span>
                  <span className="hidden @xl:inline">{m.long}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-[14px] font-bold leading-[1.3] text-text-primary @xl:text-[16px]">{headline}</p>
      </div>

      {/* ── Pitch ── */}
      <div className="flex flex-col gap-2.5 px-3 pb-3.5 pt-2 @xl:px-[18px] @xl:pb-4 @xl:pt-2.5">
        <div className="flex items-center justify-between gap-2.5 font-mono text-[10px] uppercase tracking-[1.2px]">
          <span className="whitespace-nowrap text-text-primary/45">
            <span className="@xl:hidden">▲ {home.short} attack</span>
            <span className="hidden @xl:inline">{home.short} goal</span>
          </span>
          <span className="whitespace-nowrap" style={{ color: home.colour }}>
            <span className="@xl:hidden">{home.short} goal ▼</span>
            <span className="hidden @xl:inline">{home.short} attack →</span>
          </span>
        </div>

        <div className="relative aspect-[680/1050] overflow-hidden rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.025] @xl:aspect-[1050/680] dark:bg-black/30">
          <div className="absolute inset-0 grid grid-cols-2 grid-rows-3 gap-0.5 @xl:grid-cols-3 @xl:grid-rows-2">
            {zones.map((z, i) => {
              const s = share(z);
              let bg: string;
              let value: string;
              let tag: string;
              let tagColour = ink(0.7);
              if (mode === "control") {
                const k = Math.abs(s - 0.5) * 2;
                const homeLeads = s >= 0.5;
                bg = mix(homeLeads ? home.colour : away.colour, 8 + k * 62);
                value = `${Math.round((homeLeads ? s : 1 - s) * 100)}%`;
                // Within two points either way reads as even.
                tag = Math.abs(s - 0.5) <= 0.02 ? "EVEN" : (homeLeads ? home.short : away.short).toUpperCase();
                tagColour = ink(0.85);
              } else if (mode === "home") {
                bg = mix(home.colour, 6 + (z.h / maxH) * 60);
                value = String(z.h);
                tag = `${homeTotal ? Math.round((z.h / homeTotal) * 100) : 0}% of ${home.short}'s`.toUpperCase();
              } else {
                bg = mix(away.colour, 6 + (z.a / maxA) * 60);
                value = String(z.a);
                tag = `${awayTotal ? Math.round((z.a / awayTotal) * 100) : 0}% of ${away.short}'s`.toUpperCase();
              }
              const on = hov === i;
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={`${thirdName(z.t)}, ${CHANNEL[z.c]} side: ${home.short} ${z.h}, ${away.short} ${z.a}`}
                  onMouseEnter={() => setHov(i)}
                  onMouseLeave={() => setHov(null)}
                  onFocus={() => setHov(i)}
                  onBlur={() => setHov(null)}
                  onClick={() => setHov(i)}
                  className="relative col-start-[var(--pc)] row-start-[var(--pr)] flex flex-col items-center justify-center gap-1.5 transition-[background-color,box-shadow] duration-500 focus-visible:outline-none @xl:col-start-[var(--lc)] @xl:row-start-[var(--lr)]"
                  style={
                    {
                      "--pc": z.c + 1,
                      "--pr": 3 - z.t,
                      "--lc": z.t + 1,
                      "--lr": z.c + 1,
                      background: bg,
                      boxShadow: on ? `inset 0 0 0 2px ${ink(0.55)}` : "none",
                    } as React.CSSProperties
                  }
                >
                  <span className="max-w-full truncate px-1 font-mono text-[9px] leading-none tracking-[1.4px]" style={{ color: tagColour }}>
                    {tag}
                  </span>
                  <span className="font-mono text-[24px] font-black leading-none text-text-primary @xl:text-[32px]">{value}</span>
                </button>
              );
            })}
          </div>
          <svg viewBox="0 0 1050 680" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 hidden h-full w-full @xl:block" aria-hidden>
            <path d={LANDSCAPE} fill="none" stroke={ink(0.13)} strokeWidth="2" />
          </svg>
          <svg viewBox="0 0 680 1050" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full @xl:hidden" aria-hidden>
            <path d={PORTRAIT} fill="none" stroke={ink(0.13)} strokeWidth="2" />
          </svg>
        </div>

        {mode === "control" && (
          <>
            <div className="flex items-center gap-2.5">
              <span className="flex items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold leading-none text-text-primary/70">
                <Crest side={away} size={14} />
                {away.short}
              </span>
              <div
                className="h-1.5 flex-1 rounded-[3px]"
                style={{ background: `linear-gradient(90deg, ${away.colour}, ${mix(away.colour, 5)} 50%, ${mix(home.colour, 8)} 50%, ${home.colour})` }}
              />
              <span className="flex items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold leading-none" style={{ color: home.colour }}>
                {home.short}
                <Crest side={home} size={14} />
              </span>
            </div>
            <p className="text-center text-[12px] leading-[1.35] text-text-primary/40">
              The stronger the colour, the more one team had the ball there. {home.short} had {tilt}% of the touches in the two final thirds.
            </p>
          </>
        )}

        <div className="flex min-h-10 items-center rounded-lg bg-text-primary/[0.03] px-3 py-2.5 dark:bg-black/30">
          {active ? (
            <div className="flex w-full flex-col gap-2">
              <span className="text-[13px] font-bold leading-tight text-text-primary">
                {thirdName(active.t)}, {CHANNEL[active.c]} side
              </span>
              <div className="flex items-center gap-2.5">
                <span className="whitespace-nowrap font-mono text-[12px]" style={{ color: home.colour }}>
                  {home.short} {active.h}
                </span>
                <div className="flex h-1.5 flex-1 gap-0.5">
                  <div className="rounded-[3px]" style={{ width: `${share(active) * 100}%`, background: home.colour }} />
                  <div className="flex-1 rounded-[3px]" style={{ background: away.colour }} />
                </div>
                <span className="whitespace-nowrap font-mono text-[12px] text-text-primary/70">
                  {active.a} {away.short}
                </span>
              </div>
            </div>
          ) : (
            <span className="text-[12px] leading-[1.3] text-text-primary/40">
              <span className="@xl:hidden">Tap a zone to see both teams&apos; counts</span>
              <span className="hidden @xl:inline">Hover a zone to see both teams&apos; counts</span>
            </span>
          )}
        </div>
      </div>

      {/* Footnote. The right padding and minimum height keep a clear strip
          for the Shareable button, which sits in the card's bottom-right. */}
      <p className="min-h-[60px] border-t border-text-primary/[0.05] py-3 pl-3.5 pr-[60px] text-[12px] leading-[1.45] text-text-primary/40 @xl:pl-[18px]">
        Counts on-ball actions: passes, touches, take-ons and shots. Both teams are drawn on one pitch in {home.short}&apos;s direction of play.
      </p>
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
