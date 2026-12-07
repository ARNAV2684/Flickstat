"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { MatchKeyEvent } from "@/types/match";
import { relativeLuminance } from "@/lib/utils/match-colors";
import { isSecondHalf, minuteLabel, stripPosition } from "@/lib/utils/match-minute";

/* The club match page's Key Events card: filter chips, a match-flow strip and
   the minute-by-minute list down a central spine. On a phone (below the
   card's @xl container width) the list folds to one column, spine on the
   left, each row tagged with its club's crest. Hovering a row lights its
   marks on the strip and the other way round. The World Cup page keeps the
   older KeyEventsTimeline. */

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;
const YELLOW = "#F5C542";
const RED = "#E5484D";
const GREEN = "#3DBE74";

type Kind = "g" | "c" | "s";
const kindOf = (e: MatchKeyEvent): Kind => (e.event_type === "Goal" ? "g" : e.event_type === "Card" ? "c" : "s");

interface Ev extends MatchKeyEvent {
  i: number;
  kind: Kind;
  /** Running score straight after this goal, e.g. "2–1". */
  score?: string;
}

interface Group {
  id: number;
  side: "home" | "away";
  kind: Kind;
  ev: Ev[];
}

interface Side {
  name: string;
  short: string;
  badge: string | null;
  /** Clash-resolved and lifted for legibility. */
  colour: string;
}

interface Props {
  events: MatchKeyEvent[];
  home: Side;
  away: Side;
  score: { home: number; away: number };
  matchweek: number | null;
}

export function MatchKeyEvents({ events, home, away, score, matchweek }: Props) {
  const [filter, setFilter] = useState<Kind | null>(null);
  const [hov, setHov] = useState(-1);
  const side = (s: "home" | "away") => (s === "home" ? home : away);

  // Events for unknown players carry no name to show.
  const all = useMemo(() => {
    let h = 0;
    let a = 0;
    return events
      .filter((e) => e.player_name && e.player_name !== "Unknown")
      .map((e, i): Ev => {
        const ev: Ev = { ...e, i, kind: kindOf(e) };
        if (ev.kind === "g") {
          if (e.side === "home") h++;
          else a++;
          ev.score = `${h}–${a}`;
        }
        return ev;
      });
  }, [events]);

  const htScore = useMemo(() => {
    const first = all.filter((e) => e.kind === "g" && !isSecondHalf(e));
    return `${first.filter((e) => e.side === "home").length}–${first.filter((e) => e.side === "away").length}`;
  }, [all]);

  const visible = (e: Ev) => !filter || e.kind === filter;

  // Substitutions made together (same club, same minute) share one row.
  const groups: Group[] = [];
  for (const e of all.filter(visible)) {
    const g = groups[groups.length - 1];
    if (g && e.kind === "s" && g.kind === "s" && g.side === e.side && g.ev[0].minute === e.minute && isSecondHalf(g.ev[0]) === isSecondHalf(e)) {
      g.ev.push(e);
    } else {
      groups.push({ id: e.i, side: e.side, kind: e.kind, ev: [e] });
    }
  }
  const groupOf = new Map<number, number>();
  for (const g of groups) for (const e of g.ev) groupOf.set(e.i, g.id);

  type Row = { div: "HT" | "FT"; sub: string } | { group: Group };
  const rows: Row[] = [];
  let htDone = false;
  for (const g of groups) {
    if (!htDone && isSecondHalf(g.ev[0])) {
      htDone = true;
      rows.push({ div: "HT", sub: `Half-time · ${htScore}` });
    }
    rows.push({ group: g });
  }
  if (!htDone) rows.push({ div: "HT", sub: `Half-time · ${htScore}` });
  rows.push({ div: "FT", sub: `Full-time · ${score.home}–${score.away}` });

  const count = (k: Kind) => all.filter((e) => e.kind === k).length;
  const filters = (
    [
      { id: null, label: "All events", n: all.length },
      { id: "g", label: "Goals", n: count("g") },
      { id: "c", label: "Cards", n: count("c") },
      { id: "s", label: "Subs", n: count("s") },
    ] as { id: Kind | null; label: string; n: number }[]
  ).filter((f) => f.id === null || f.n > 0);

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
        <h2 className="text-[18px] font-extrabold leading-[1.1] text-text-primary/90">Key Events</h2>
        <p className="text-[12px] leading-[1.3] text-text-primary/40">Every goal, card and substitution, minute by minute</p>
      </div>

      {/* ── Filters ── */}
      <div className="flex flex-nowrap gap-1.5 overflow-x-auto border-b border-text-primary/[0.05] px-[18px] py-3 [scrollbar-width:none] @xl:flex-wrap">
        {filters.map((f) => {
          const on = filter === f.id;
          return (
            <button
              key={f.label}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(f.id)}
              className="flex flex-none items-center gap-[7px] rounded-full border px-3 py-[7px] transition-colors duration-300 hover:border-text-primary/[0.18]"
              style={{ background: on ? ink(0.08) : "transparent", borderColor: on ? ink(0.16) : ink(0.06) }}
            >
              {f.id === "g" && <span className="h-2 w-2 rounded-full" style={{ background: ink(1), boxShadow: `0 0 0 2px ${ink(0.15)}` }} />}
              {f.id === "c" && <span className="h-2.5 w-[7px] rounded-[1.5px]" style={{ background: YELLOW }} />}
              {f.id === "s" && <SubOnGlyph />}
              <span className="whitespace-nowrap text-[12px] font-semibold leading-none" style={{ color: on ? ink(1) : ink(0.55) }}>{f.label}</span>
              <span className="font-mono text-[10px] text-text-primary/35">{f.n}</span>
            </button>
          );
        })}
      </div>

      {/* ── Match flow ── */}
      <div className="flex flex-col gap-1.5 border-b border-text-primary/[0.05] px-3.5 pb-3 pt-3.5 @xl:px-[18px] @xl:pb-3.5 @xl:pt-4">
        <div className="flex items-center justify-between gap-3">
          <TeamLabel side={home} />
          <span className="font-mono text-[9px] tracking-[1.5px] text-text-primary/30">MATCH FLOW</span>
        </div>
        <div className="relative h-14">
          <div className="absolute inset-x-0 top-[27px] h-0.5 rounded-sm" style={{ background: ink(0.08) }} />
          <div className="absolute left-1/2 top-1.5 h-11 w-px" style={{ background: ink(0.12) }} />
          {all.map((e) => {
            const g = e.kind === "g";
            const c = e.kind === "c";
            const atHome = e.side === "home";
            const on = hov >= 0 && groupOf.get(e.i) === hov;
            const size = g ? (on ? 12 : 10) : c ? 7 : 2;
            const height = g ? (on ? 12 : 10) : c ? 10 : 12;
            const top = atHome ? (g ? 8 : c ? 10 : 9) : g ? 38 : c ? 36 : 35;
            const bg = g ? side(e.side).colour : c ? (e.card_type === "Yellow" ? YELLOW : RED) : ink(0.4);
            return (
              <div
                key={e.i}
                title={`${minuteLabel(e)} ${e.player_name}`}
                onMouseEnter={() => groupOf.has(e.i) && setHov(groupOf.get(e.i)!)}
                onMouseLeave={() => setHov(-1)}
                className="absolute -translate-x-1/2 cursor-pointer transition-all duration-200"
                style={{
                  left: `${(stripPosition(e) / 90) * 100}%`,
                  top: top - (on && g ? 1 : 0),
                  width: size,
                  height,
                  borderRadius: g ? 999 : 1.5,
                  background: bg,
                  opacity: visible(e) ? 1 : 0.12,
                  boxShadow: on ? `0 0 0 3px ${ink(0.2)}` : "none",
                }}
              />
            );
          })}
        </div>
        <div className="flex justify-between font-mono text-[9px] tracking-[1px] text-text-primary/30">
          <span>0&apos;</span><span>HT</span><span>90&apos;</span>
        </div>
        <TeamLabel side={away} />
      </div>

      {/* ── The list ── */}
      <div className="relative px-1.5 pb-3.5 pt-2 @xl:px-[18px] @xl:pb-[18px] @xl:pt-2.5">
        <div className="absolute bottom-0 left-8 top-0 w-px @xl:left-1/2" style={{ background: ink(0.07) }} />
        {rows.map((r) =>
          "div" in r ? (
            <DividerRow key={`d${r.div}`} label={r.div} sub={r.sub} />
          ) : (
            <EventRow
              key={r.group.id}
              group={r.group}
              side={side(r.group.side)}
              on={hov === r.group.id}
              onEnter={() => setHov(r.group.id)}
              onLeave={() => setHov(-1)}
            />
          ),
        )}
      </div>
    </div>
  );
}

function TeamLabel({ side }: { side: Side }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {side.badge && <Image src={side.badge} alt="" width={16} height={16} className="h-4 w-4 shrink-0 object-contain" />}
      <span className="truncate text-[12px] font-semibold leading-none" style={{ color: side.colour }}>{side.name}</span>
    </span>
  );
}

function SubOnGlyph() {
  return (
    <svg width="11" height="10" viewBox="0 0 12 10" aria-hidden className="shrink-0">
      <path d="M6 0 12 10H0Z" fill={GREEN} />
    </svg>
  );
}

function SubOffGlyph() {
  return (
    <svg width="11" height="10" viewBox="0 0 12 10" aria-hidden className="shrink-0">
      <path d="M0 0H12L6 10Z" fill={RED} />
    </svg>
  );
}

/** HT / FT: a pill on the spine and the score along the line. */
function DividerRow({ label, sub }: { label: string; sub: string }) {
  return (
    <div className="relative grid grid-cols-[52px_minmax(0,1fr)] items-center py-2.5 @xl:grid-cols-[minmax(0,1fr)_64px_minmax(0,1fr)]">
      <div className="col-start-1 row-start-1 hidden h-px @xl:block" style={{ background: ink(0.06) }} />
      <div className="col-start-1 row-start-1 flex justify-center @xl:col-start-2">
        <span className="whitespace-nowrap rounded-full border border-text-primary/10 bg-bg-card px-[9px] py-[5px] font-mono text-[10px] tracking-[1px] text-text-primary/70">
          {label}
        </span>
      </div>
      <div className="col-start-2 row-start-1 flex min-w-0 items-center gap-2 pl-1 @xl:col-start-3 @xl:pl-0">
        <span className="whitespace-nowrap text-[12px] font-medium leading-none text-text-primary/40">{sub}</span>
        <span className="h-px flex-1" style={{ background: ink(0.06) }} />
      </div>
    </div>
  );
}

function EventRow({
  group, side, on, onEnter, onLeave,
}: {
  group: Group; side: Side; on: boolean;
  onEnter: () => void; onLeave: () => void;
}) {
  const atHome = group.side === "home";
  const goal = group.kind === "g";
  const lead = group.ev[0];
  // Goal pills take the scorer's club colour, with whichever ink reads on it.
  const pillInk = relativeLuminance(side.colour) > 0.2 ? "text-greys-950" : "text-greys-50";

  return (
    <div
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className="grid grid-cols-[52px_minmax(0,1fr)] items-start rounded-lg py-[5px] transition-colors duration-200 @xl:grid-cols-[minmax(0,1fr)_64px_minmax(0,1fr)]"
      style={{ background: on ? ink(0.035) : "transparent" }}
    >
      <div className="col-start-1 row-start-1 flex justify-center pt-1 @xl:col-start-2">
        <span
          className={`relative min-w-8 whitespace-nowrap rounded-full border px-1.5 py-1 text-center font-mono text-[11px] leading-none ${
            goal ? pillInk : "border-text-primary/10 bg-bg-card text-text-primary/70"
          }`}
          style={goal ? { background: side.colour, borderColor: "transparent" } : undefined}
        >
          {minuteLabel(lead)}
        </span>
      </div>
      <div
        className={`col-start-2 row-start-1 flex min-w-0 flex-col items-start gap-2 pl-1 pr-2.5 ${
          atHome ? "@xl:col-start-1 @xl:items-end @xl:pl-2.5 @xl:pr-1.5" : "@xl:col-start-3 @xl:pl-1.5 @xl:pr-2.5"
        }`}
      >
        {group.ev.map((e, j) => (
          <EventItem key={e.i} e={e} side={side} atHome={atHome} on={on} tagged={j === 0} />
        ))}
      </div>
    </div>
  );
}

function EventItem({ e, side, atHome, on, tagged }: { e: Ev; side: Side; atHome: boolean; on: boolean; tagged: boolean }) {
  const goal = e.kind === "g";
  // Home items mirror on the wide layout so the icon sits next to the spine.
  const flip = atHome ? "@xl:flex-row-reverse" : "";
  const note = goal
    ? e.is_own_goal ? "Own goal" : e.is_penalty ? "Penalty" : "Goal"
    : e.card_type === "SecondYellow" ? "Second yellow" : e.card_type === "Red" ? "Red card" : null;

  return (
    <div className={`flex min-w-0 max-w-full items-start gap-2 ${flip}`}>
      <div className="flex h-[22px] w-4 flex-none items-center justify-center">
        <EventGlyph e={e} />
      </div>
      {e.photo_url && (
        <Image
          src={e.photo_url}
          alt=""
          width={22}
          height={22}
          className="h-[22px] w-[22px] shrink-0 rounded-full object-cover object-top"
          style={{ background: `color-mix(in srgb, ${side.colour} 20%, transparent)`, boxShadow: `0 0 0 1px color-mix(in srgb, ${side.colour} 40%, transparent)` }}
        />
      )}
      <div className={`flex min-w-0 flex-col items-start gap-[3px] ${atHome ? "@xl:items-end" : ""}`}>
        <div className={`flex min-h-[22px] min-w-0 max-w-full items-center gap-[7px] ${flip}`}>
          {tagged && side.badge && (
            <Image src={side.badge} alt={side.name} title={side.name} width={14} height={14} className="h-3.5 w-3.5 shrink-0 object-contain @xl:hidden" />
          )}
          <PlayerName name={e.player_name} slug={e.player_slug} goal={goal} on={on} />
          {e.score && (
            <span
              className="shrink-0 rounded px-1.5 py-[3px] font-mono text-[11px] font-black leading-none text-text-primary"
              style={{ background: `color-mix(in srgb, ${side.colour} 22%, transparent)` }}
            >
              {e.score}
            </span>
          )}
        </div>
        {e.kind === "s" && e.secondary_name && (
          <div className={`flex min-w-0 max-w-full items-center gap-1.5 ${flip}`}>
            <SubOffGlyph />
            <PlayerName name={e.secondary_name} slug={e.secondary_slug} off />
          </div>
        )}
        {note && (
          <span className="font-mono text-[10px] uppercase leading-none tracking-[1px]" style={{ color: e.is_own_goal ? "rgba(248,113,113,0.8)" : ink(0.35) }}>
            {note}
          </span>
        )}
      </div>
    </div>
  );
}

function PlayerName({ name, slug, goal, on, off }: { name: string; slug: string | null; goal?: boolean; on?: boolean; off?: boolean }) {
  const cls = off
    ? "min-w-0 truncate text-[12px] leading-[1.25] text-text-primary/45"
    : `min-w-0 truncate text-[13px] leading-[1.25] @xl:text-[13.5px] ${goal ? "font-bold" : "font-semibold"}`;
  const style = off ? undefined : { color: on || goal ? ink(1) : ink(0.82) };
  if (!slug) return <span className={cls} style={style}>{name}</span>;
  return (
    <Link href={`/player/${slug}`} className={`${cls} hover:underline`} style={style}>
      {name}
    </Link>
  );
}

function EventGlyph({ e }: { e: Ev }) {
  if (e.kind === "g") {
    return (
      <span
        role="img"
        aria-label={e.is_own_goal ? "Own goal" : "Goal"}
        className="h-2.5 w-2.5 rounded-full"
        style={{ background: e.is_own_goal ? RED : ink(1), boxShadow: `0 0 0 3px ${ink(0.12)}` }}
      />
    );
  }
  if (e.kind === "c") {
    if (e.card_type === "SecondYellow") {
      return (
        <span role="img" aria-label="Second yellow card" className="relative h-[15px] w-[13px]">
          <span className="absolute left-0 top-0 h-[13px] w-[9px] rounded-[2px]" style={{ background: YELLOW }} />
          <span className="absolute left-1 top-0.5 h-[13px] w-[9px] rounded-[2px]" style={{ background: RED }} />
        </span>
      );
    }
    const red = e.card_type === "Red";
    return <span role="img" aria-label={red ? "Red card" : "Yellow card"} className="h-[13px] w-[9px] rounded-[2px]" style={{ background: red ? RED : YELLOW }} />;
  }
  return <span role="img" aria-label="Substitution"><SubOnGlyph /></span>;
}
