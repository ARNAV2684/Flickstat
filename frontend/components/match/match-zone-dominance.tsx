"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import type { MatchZoneControl, ZoneCell } from "@/types/match";
import { stripPosition } from "@/lib/utils/match-minute";

/* The club match page's Zone Dominance card. The pitch in nine zones
   (thirds by left / centre / right lanes), drawn in the home side's
   direction, with four views:
     - who had the ball: each side's share of on-ball actions per zone;
     - where they won it back: successful tackles, interceptions and
       recoveries per zone, coloured by who won more there;
     - each side's own touches.
   Keepers are left out throughout: goal kicks and keeper passes made a side
   look in control of its own box. A time filter narrows it to a half or a
   game state (level, or either side ahead), and field tilt is set against
   each side's season. Zones with too few actions to mean much are greyed.
   Data: get_match_zone_control (0166).

   Wide, the pitch lies landscape with home attacking right (a team's left is
   the top); on a phone it stands portrait with home attacking up. An away
   zone is turned round into the home frame: its third t is 2 - t and its
   lane l is 2 - l. */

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
  data: MatchZoneControl;
  home: Side;
  away: Side;
  score: { home: number; away: number };
  matchweek: number | null;
  /** Open with these controls set (the viz API's embeds, lib/viz). The site
   *  never passes it, so its defaults are unchanged. */
  initial?: ZoneDominanceInitial;
}

/** The card's controls on first render, in the card's own terms. */
export interface ZoneDominanceInitial {
  view?: View;
  filter?: Filter;
  /** A zone index, 0..8 (third * 3 + lane, home's frame): spotlighted as tapping it does. */
  zone?: number | null;
}

type View = "control" | "regains" | "home" | "away";
type Filter = "all" | "h1" | "h2" | "level" | "home_ahead" | "away_ahead";

/** Below these, a zone's share is noise and is shown greyed with its count. */
const MIN_ON_BALL = 30;
const MIN_REGAINS = 6;

const LANDSCAPE =
  "M 4 4 H 1046 V 676 H 4 Z M 525 4 V 676 M 4 172 H 170 V 508 H 4 M 4 264 H 60 V 416 H 4 M 1046 172 H 880 V 508 H 1046 M 1046 264 H 990 V 416 H 1046 M 595 340 A 70 70 0 1 0 455 340 A 70 70 0 1 0 595 340";
const PORTRAIT =
  "M 4 4 H 676 V 1046 H 4 Z M 4 525 H 676 M 172 4 V 170 H 508 V 4 M 264 4 V 60 H 416 V 4 M 172 1046 V 880 H 508 V 1046 M 264 1046 V 990 H 416 V 1046 M 340 595 A 70 70 0 1 0 340 455 A 70 70 0 1 0 340 595";

const LANE = ["left", "centre", "right"] as const;

/** Does a cell of this side fall inside the filter? States are the side's own. */
function inFilter(c: ZoneCell, side: "home" | "away", f: Filter): boolean {
  if (f === "all") return true;
  if (f === "h1") return c.half === 1;
  if (f === "h2") return c.half === 2;
  if (f === "level") return c.state === "level";
  const homeAhead = side === "home" ? c.state === "ahead" : c.state === "behind";
  const awayAhead = side === "home" ? c.state === "behind" : c.state === "ahead";
  return f === "home_ahead" ? homeAhead : awayAhead;
}

/** Minutes spent level and with each side ahead, from the goals. */
function stateMinutes(goals: MatchZoneControl["goals"]) {
  const marks = goals
    .map((g) => ({ at: stripPosition({ minute: Number(g.minute), period: g.period }), side: g.side }))
    .sort((a, b) => a.at - b.at);
  const out = { level: 0, home_ahead: 0, away_ahead: 0 };
  let h = 0;
  let a = 0;
  let from = 0;
  const add = (to: number) => {
    const len = Math.max(0, to - from);
    if (h === a) out.level += len;
    else if (h > a) out.home_ahead += len;
    else out.away_ahead += len;
  };
  for (const m of marks) {
    add(m.at);
    from = m.at;
    if (m.side === "home") h++;
    else a++;
  }
  add(90);
  return out;
}

export function MatchZoneDominance({ data, home, away, score, matchweek, initial }: Props) {
  const [view, setView] = useState<View>(initial?.view ?? "control");
  const [filter, setFilter] = useState<Filter>(initial?.filter ?? "all");
  const [hov, setHov] = useState<number | null>(initial?.zone ?? null);

  const minutes = useMemo(() => stateMinutes(data.goals), [data.goals]);

  // Nine zones in the home frame (t 0 = home's own third, l 0 = home's left).
  const zones = useMemo(() => {
    const grid = Array.from({ length: 9 }, (_, i) => ({ t: Math.floor(i / 3), l: i % 3, h: 0, a: 0, hd: 0, ad: 0 }));
    for (const c of data.home.zones) {
      if (!inFilter(c, "home", filter)) continue;
      const z = grid[c.third * 3 + c.lane];
      z.h += c.on_ball;
      z.hd += c.defensive;
    }
    for (const c of data.away.zones) {
      if (!inFilter(c, "away", filter)) continue;
      const z = grid[(2 - c.third) * 3 + (2 - c.lane)];
      z.a += c.on_ball;
      z.ad += c.defensive;
    }
    return grid;
  }, [data, filter]);

  const tot = zones.reduce(
    (s, z) => ({ h: s.h + z.h, a: s.a + z.a, hd: s.hd + z.hd, ad: s.ad + z.ad }),
    { h: 0, a: 0, hd: 0, ad: 0 },
  );
  const maxH = Math.max(1, ...zones.map((z) => z.h));
  const maxA = Math.max(1, ...zones.map((z) => z.a));

  // Field tilt: each side's share of the on-ball actions in the two final thirds.
  const homeAtt = zones.filter((z) => z.t === 2).reduce((s, z) => s + z.h, 0);
  const awayAtt = zones.filter((z) => z.t === 0).reduce((s, z) => s + z.a, 0);
  const tilt = homeAtt + awayAtt > 0 ? homeAtt / (homeAtt + awayAtt) : null;

  const thirdName = (t: number) => (t === 0 ? `${home.short}'s defensive third` : t === 1 ? "Middle third" : `${home.short}'s attacking third`);
  const zoneName = (z: { t: number; l: number }) => `${thirdName(z.t)}, ${LANE[z.l]}`;
  const where = (z: { t: number; l: number }) =>
    `${z.t === 1 ? "the middle third" : z.t === 0 ? `${home.short}'s defensive third` : `${home.short}'s attacking third`} (${LANE[z.l]})`;

  /** The time filter as a phrase; "while ahead" when the subject is the side that led. */
  const whenFor = (subject: Side | null) => {
    if (filter === "home_ahead") return subject === home ? " while ahead" : ` while ${home.short} led`;
    if (filter === "away_ahead") return subject === away ? " while ahead" : ` while ${away.short} led`;
    return filterLabel[filter];
  };
  const filterLabel: Record<Filter, string> = {
    all: "",
    h1: " in the first half",
    h2: " in the second half",
    level: " while level",
    home_ahead: ` while ${home.short} led`,
    away_ahead: ` while ${away.short} led`,
  };

  const headline = (() => {
    const when = whenFor(null);
    if (view === "control") {
      const sure = zones.filter((z) => z.h + z.a >= MIN_ON_BALL);
      if (!sure.length) return `Too little of the ball changed hands${when} to say who controlled it.`;
      const won = sure.filter((z) => z.h > z.a).length;
      const lost = sure.filter((z) => z.a > z.h).length;
      const leader = won >= lost ? home : away;
      const best = sure.reduce((b, z) => (Math.abs(z.h / (z.h + z.a) - 0.5) > Math.abs(b.h / (b.h + b.a) - 0.5) ? z : b));
      const pct = Math.round(Math.max(best.h, best.a) / (best.h + best.a) * 100);
      const bestSide = best.h >= best.a ? home : away;
      if (won === lost) return `Even${when}: the zones split ${won} each. The most one-sided was ${where(best)}, ${pct}% ${bestSide.short}.`;
      return `${leader.short} had more of the ball in ${Math.max(won, lost)} of ${sure.length} zones${whenFor(leader)}, most of all ${where(best)} (${pct}%).`;
    }
    if (view === "regains") {
      if (tot.hd + tot.ad === 0) return `No balls won back${when}.`;
      // A side winning the ball in the opponent's half is pressing.
      const homeHigh = zones.filter((z) => z.t === 2).reduce((s, z) => s + z.hd, 0);
      const awayHigh = zones.filter((z) => z.t === 0).reduce((s, z) => s + z.ad, 0);
      const homeShare = homeHigh / Math.max(1, tot.hd);
      const awayShare = awayHigh / Math.max(1, tot.ad);
      const [first, second, fs, ss] = homeShare >= awayShare ? [home, away, homeShare, awayShare] : [away, home, awayShare, homeShare];
      return `${first.short} won it back higher up${whenFor(first)}: ${Math.round(fs * 100)}% of their regains came in the opponent's third, against ${Math.round(ss * 100)}% for ${second.short}.`;
    }
    const k = view;
    const side = k === "home" ? home : away;
    const total = k === "home" ? tot.h : tot.a;
    if (!total) return `No actions for ${side.short}${when}.`;
    const ownThird = [0, 1, 2].map((own) => zones.filter((z) => (k === "home" ? z.t : 2 - z.t) === own).reduce((s, z) => s + (k === "home" ? z.h : z.a), 0));
    const top = ownThird.indexOf(Math.max(...ownThird));
    const pct = Math.round((ownThird[top] / total) * 100);
    if (top === 0) return `${side.short} were pinned back${whenFor(side)}: ${pct}% of their actions came in their own third.`;
    if (top === 1) return `${side.short} did most of their work in midfield${whenFor(side)}: ${pct}% of their actions came in the middle third.`;
    return `${side.short} lived in the final third${whenFor(side)}: ${pct}% of their actions came in the opponent's third.`;
  })();

  const views: { id: View; long: string; short: string; dot: string }[] = [
    { id: "control", long: "Who had the ball", short: "Ball", dot: `linear-gradient(90deg, ${home.colour} 50%, ${away.colour} 50%)` },
    { id: "regains", long: "Where they won it back", short: "Won back", dot: `linear-gradient(90deg, ${home.colour} 50%, ${away.colour} 50%)` },
    { id: "home", long: `${home.short}'s touches`, short: home.short, dot: home.colour },
    { id: "away", long: `${away.short}'s touches`, short: away.short, dot: away.colour },
  ];
  const fmtMin = (m: number) => `${Math.round(m)}'`;
  const filters: { id: Filter; label: string; mins?: number }[] = [
    { id: "all", label: "Whole match" },
    { id: "h1", label: "1st half" },
    { id: "h2", label: "2nd half" },
    { id: "level", label: "Level", mins: minutes.level },
    { id: "home_ahead", label: `${home.short} ahead`, mins: minutes.home_ahead },
    { id: "away_ahead", label: `${away.short} ahead`, mins: minutes.away_ahead },
  ].filter((f) => f.mins === undefined || f.mins >= 1) as { id: Filter; label: string; mins?: number }[];

  const sub =
    view === "control"
      ? "Which team had more of the ball in each part of the pitch. Keepers are left out."
      : view === "regains"
        ? "Where each team won the ball back: tackles, interceptions and loose balls."
        : view === "home"
          ? `Where ${home.short}'s on-ball actions happened.`
          : `Where ${away.short}'s on-ball actions happened, shown in ${home.short}'s direction of play.`;

  const active = hov != null ? zones[hov] : null;
  const seasonLine = (() => {
    if (tilt == null) return null;
    const now = `${home.short} had ${Math.round(tilt * 100)}% of the touches in the two final thirds${whenFor(home)}`;
    const hs = data.home.season_matches > 0 && data.home.season_tilt != null ? Math.round(data.home.season_tilt * 100) : null;
    return hs == null ? `${now}.` : `${now}; their season average is ${hs}%.`;
  })();

  return (
    <div className="@container relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] shadow-[inset_0_1px_0_rgba(var(--fs-ink-rgb),0.05)]">
      {/* ── Title ── */}
      <div className="flex min-w-0 flex-col gap-[5px] border-b border-text-primary/[0.05] px-[18px] pb-3.5 pt-[18px]">
        <span className="truncate text-eyebrow text-text-primary/35">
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
        <h2 className="text-title-medium text-text-primary/90">Zone Dominance</h2>
        <p className="text-body-small text-text-primary/40">{sub}</p>
      </div>

      {/* ── View, time and headline ── */}
      <div className="flex flex-col gap-2.5 px-3 pb-1 pt-3 @xl:px-[18px] @xl:pt-3.5">
        <div className="grid grid-cols-2 gap-[3px] rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.03] p-[3px] @xl:grid-cols-4 dark:bg-black/30">
          {views.map((v) => {
            const on = view === v.id;
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={on}
                onClick={() => setView(v.id)}
                className="flex min-w-0 items-center justify-center gap-[7px] rounded-lg px-1 py-[9px] transition-colors duration-300"
                style={{ background: on ? ink(0.09) : "transparent" }}
              >
                <span className="h-2 w-2 flex-none rounded-[2px]" style={{ background: v.dot }} />
                <span className="truncate text-label-small" style={{ color: on ? ink(1) : ink(0.55) }}>
                  <span className="@xl:hidden">{v.short}</span>
                  <span className="hidden @xl:inline">{v.long}</span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Part of the match">
          {filters.map((f) => {
            const on = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(f.id)}
                className="flex flex-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-[7px] text-label-small transition-colors duration-300"
                style={{ background: on ? ink(0.08) : "transparent", borderColor: on ? ink(0.16) : ink(0.06), color: on ? ink(1) : ink(0.55) }}
              >
                {f.label}
                {f.mins !== undefined && <span className="text-stat-xs text-text-primary/40">{fmtMin(f.mins)}</span>}
              </button>
            );
          })}
        </div>
        <p className="text-label-medium @xl:text-title-xs text-text-primary">{headline}</p>
      </div>

      {/* ── Pitch ── */}
      <div className="flex flex-col gap-2.5 px-3 pb-3.5 pt-2 @xl:px-[18px] @xl:pb-4 @xl:pt-2.5">
        <div className="flex items-center justify-between gap-2.5 text-eyebrow">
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
          <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 gap-0.5">
            {zones.map((z, i) => {
              let bg = "transparent";
              let value = "";
              let tag = "";
              let thin = false;
              if (view === "control") {
                const n = z.h + z.a;
                thin = n < MIN_ON_BALL;
                if (thin) {
                  value = String(n);
                  tag = "FEW ACTIONS";
                } else {
                  const s = z.h / n;
                  const homeLeads = s >= 0.5;
                  bg = mix(homeLeads ? home.colour : away.colour, 8 + Math.abs(s - 0.5) * 2 * 62);
                  value = `${Math.round((homeLeads ? s : 1 - s) * 100)}%`;
                  tag = Math.abs(s - 0.5) <= 0.02 ? "EVEN" : (homeLeads ? home.short : away.short).toUpperCase();
                }
              } else if (view === "regains") {
                const n = z.hd + z.ad;
                thin = n < MIN_REGAINS;
                value = `${z.hd}–${z.ad}`;
                if (thin) tag = n ? "FEW" : "NONE";
                else {
                  const s = z.hd / n;
                  bg = s === 0.5 ? ink(0.06) : mix(s > 0.5 ? home.colour : away.colour, 8 + Math.abs(s - 0.5) * 2 * 62);
                  tag = s === 0.5 ? "EVEN" : (s > 0.5 ? home.short : away.short).toUpperCase();
                }
              } else if (view === "home") {
                bg = mix(home.colour, 6 + (z.h / maxH) * 60);
                value = String(z.h);
                tag = `${tot.h ? Math.round((z.h / tot.h) * 100) : 0}%`;
              } else {
                bg = mix(away.colour, 6 + (z.a / maxA) * 60);
                value = String(z.a);
                tag = `${tot.a ? Math.round((z.a / tot.a) * 100) : 0}%`;
              }
              const on = hov === i;
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={`${zoneName(z)}: ${home.short} ${z.h} on the ball and ${z.hd} won back, ${away.short} ${z.a} and ${z.ad}`}
                  onMouseEnter={() => setHov(i)}
                  onMouseLeave={() => setHov(null)}
                  onFocus={() => setHov(i)}
                  onBlur={() => setHov(null)}
                  onClick={() => setHov(i)}
                  className="relative col-start-[var(--pc)] row-start-[var(--pr)] flex min-w-0 flex-col items-center justify-center gap-1.5 transition-[background-color,box-shadow] duration-500 focus-visible:outline-none @xl:col-start-[var(--lc)] @xl:row-start-[var(--lr)]"
                  style={
                    {
                      "--pc": z.l + 1,
                      "--pr": 3 - z.t,
                      "--lc": z.t + 1,
                      "--lr": z.l + 1,
                      background: thin ? `repeating-linear-gradient(135deg, ${ink(0.03)} 0 6px, transparent 6px 12px)` : bg,
                      boxShadow: on ? `inset 0 0 0 2px ${ink(0.55)}` : "none",
                    } as React.CSSProperties
                  }
                >
                  <span className="max-w-full truncate px-1 text-eyebrow" style={{ color: thin ? ink(0.35) : ink(0.8) }}>
                    {tag}
                  </span>
                  <span
                    className="text-stat-small @xl:text-stat-large"
                    style={{ color: thin ? ink(0.4) : ink(1) }}
                  >
                    {value}
                  </span>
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

        {(view === "control" || view === "regains") && (
          <div className="flex items-center gap-2.5">
            <span className="flex items-center gap-1.5 whitespace-nowrap text-label-small text-text-primary/70">
              <Crest side={away} size={14} />
              {away.short}
            </span>
            <div
              className="h-1.5 flex-1 rounded-[3px]"
              style={{ background: `linear-gradient(90deg, ${away.colour}, ${mix(away.colour, 5)} 50%, ${mix(home.colour, 8)} 50%, ${home.colour})` }}
            />
            <span className="flex items-center gap-1.5 whitespace-nowrap text-label-small" style={{ color: home.colour }}>
              {home.short}
              <Crest side={home} size={14} />
            </span>
          </div>
        )}
        {seasonLine && <p className="text-center text-body-small text-text-primary/45">{seasonLine}</p>}

        <div className="flex min-h-10 items-center rounded-lg bg-text-primary/[0.03] px-3 py-2.5 dark:bg-black/30">
          {active ? (
            <div className="flex w-full flex-col gap-2">
              <span className="text-label-medium text-text-primary">{zoneName(active)}</span>
              <SplitRow label="On the ball" h={active.h} a={active.a} home={home} away={away} />
              <SplitRow label="Won back" h={active.hd} a={active.ad} home={home} away={away} />
            </div>
          ) : (
            <span className="text-body-small text-text-primary/40">
              <span className="@xl:hidden">Tap a zone to see both teams&apos; counts. Striped zones had too few actions to call.</span>
              <span className="hidden @xl:inline">Hover a zone to see both teams&apos; counts. Striped zones had too few actions to call.</span>
            </span>
          )}
        </div>
      </div>

      {/* Footnote. The right padding and minimum height keep a clear strip
          for the Shareable button, which sits in the card's bottom-right. */}
      <p className="min-h-[60px] border-t border-text-primary/[0.05] py-3 pl-3.5 pr-[60px] text-body-small text-text-primary/40 @xl:pl-[18px]">
        On the ball counts passes, touches, take-ons and shots; won back counts successful tackles, interceptions and
        recoveries. Goalkeepers are left out. Both teams are drawn in {home.short}&apos;s direction of play.
      </p>
    </div>
  );
}

function SplitRow({ label, h, a, home, away }: { label: string; h: number; a: number; home: Side; away: Side }) {
  const n = h + a;
  return (
    <div className="grid grid-cols-[84px_auto_minmax(0,1fr)_auto] items-center gap-2.5">
      <span className="whitespace-nowrap text-body-small text-text-primary/45">{label}</span>
      <span className="whitespace-nowrap text-stat-xs" style={{ color: home.colour }}>{h}</span>
      <div className="flex h-1.5 gap-0.5">
        <div className="rounded-[3px]" style={{ width: `${n ? (h / n) * 100 : 50}%`, background: home.colour }} />
        <div className="flex-1 rounded-[3px]" style={{ background: away.colour }} />
      </div>
      <span className="whitespace-nowrap text-stat-xs text-text-primary/70">{a}</span>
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
