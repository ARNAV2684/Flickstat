"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Info } from "lucide-react";
import type { AttackRoute, AttackRoutesSide, MatchAttackRoutes } from "@/types/match";

/* The club match page's "How They Attacked" card. For each side, where its
   attacks came from: one of three channels into the final third, or the
   ball won up there. Shots and xG are credited to the route the attack came
   in by, not where the shot was taken, and each share is set against the
   side's season so far. Data and method: get_match_attack_routes (0165).

   Wide, both sides sit next to each other; on a phone one side at a time,
   picked with the tabs. Each side's pitch is drawn from its own point of
   view, attacking up the screen, so "left" is the side's left. */

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;
const mix = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;

type Route = "left" | "centre" | "right" | "won_high";
const ROUTES: Route[] = ["left", "centre", "right", "won_high"];
const ROUTE_NAME: Record<Route, string> = { left: "Left", centre: "Centre", right: "Right", won_high: "Won high" };
type Metric = "attacks" | "shots" | "xg";
const METRICS: { id: Metric; label: string; row: string }[] = [
  { id: "attacks", label: "attacks", row: "Attacks" },
  { id: "shots", label: "shots", row: "Shots" },
  { id: "xg", label: "xG", row: "xG" },
];

/* Understat's last action before each open-play shot, folded into the
   handful of ways a chance gets made. */
const HOW: { label: string; colour: string; from: string[] }[] = [
  { label: "Pass", colour: "#3D8BE8", from: ["Pass", "HeadPass", "LayOff", "Chipped"] },
  { label: "Through ball", colour: "#8FBDF2", from: ["Throughball"] },
  { label: "Cross", colour: "#F5C542", from: ["Cross"] },
  { label: "Take-on", colour: "#3DBE74", from: ["TakeOn"] },
  { label: "Rebound", colour: "rgba(var(--fs-ink-rgb),0.55)", from: ["Rebound"] },
];

interface Side {
  name: string;
  short: string;
  badge: string | null;
  /** Clash-resolved and lifted for legibility. */
  colour: string;
}

interface Props {
  routes: MatchAttackRoutes;
  home: Side;
  away: Side;
  score: { home: number; away: number };
  matchweek: number | null;
  /** Open with these controls set (the viz API's embeds, lib/viz). The site
   *  never passes it, so its defaults are unchanged. */
  initial?: AttackRoutesInitial;
}

/** The card's controls on first render, in the card's own terms. */
export interface AttackRoutesInitial {
  metric?: Metric;
  /** The phone layout's side tabs. */
  tab?: "home" | "away";
  /** One route spotlighted on one side, as tapping it does. */
  spot?: { side: "home" | "away"; route: Route } | null;
}

const EMPTY: AttackRoute = { attacks: 0, by_pass: 0, by_carry: 0, shots: 0, xg: 0 };

function shares(r: AttackRoutesSide["routes"], m: Metric): Record<Route, number> {
  const v = (k: Route) => (r[k] ?? EMPTY)[m];
  const total = ROUTES.reduce((s, k) => s + v(k), 0);
  return Object.fromEntries(ROUTES.map((k) => [k, total > 0 ? (v(k) / total) * 100 : 0])) as Record<Route, number>;
}

export function MatchAttackRoutes({ routes, home, away, score, matchweek, initial }: Props) {
  const [metric, setMetric] = useState<Metric>(initial?.metric ?? "attacks");
  const [tab, setTab] = useState<"home" | "away">(initial?.tab ?? "home");
  const [hov, setHov] = useState<{ side: "home" | "away"; route: Route } | null>(initial?.spot ?? null);
  const [info, setInfo] = useState(false);
  const infoBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  // The explainer: focus moves into it on open, Escape closes it, and focus
  // goes back to the "i" it came from.
  useEffect(() => {
    if (!info) return;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInfo(false);
        infoBtn.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [info]);
  const closeInfo = () => {
    setInfo(false);
    infoBtn.current?.focus();
  };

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
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (!routes.home || !routes.away) return null;
  const data = { home: routes.home, away: routes.away };
  const sides = { home, away };
  const setPiece = (k: "home" | "away") => `${sides[k].short} ${data[k].set_pieces.shots} ${data[k].set_pieces.shots === 1 ? "shot" : "shots"} (${data[k].set_pieces.xg.toFixed(2)} xG)`;

  return (
    <div
      ref={ref}
      className="@container relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] shadow-[inset_0_1px_0_rgba(var(--fs-ink-rgb),0.05)]"
    >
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
        <div className="flex items-center gap-2">
          <h2 className="text-title-medium text-text-primary/90">How They Attacked</h2>
          {/* A standard info glyph: no ring of its own, a 28px tap target. */}
          <button
            ref={infoBtn}
            type="button"
            onClick={() => setInfo(true)}
            aria-label="What this card shows"
            aria-expanded={info}
            aria-controls="attack-routes-info"
            title="What this card shows"
            className="-m-1 flex h-7 w-7 flex-none items-center justify-center rounded-full text-text-primary/40 transition-colors hover:bg-text-primary/[0.06] hover:text-text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30"
          >
            <Info size={16} strokeWidth={2} aria-hidden />
          </button>
        </div>
        <p className="text-body-small text-text-primary/40">
          <span className="@xl:hidden">Where each attack started. Shots and xG are credited to the route, not the shot spot.</span>
          <span className="hidden @xl:inline">
            Where each attack started: one of three channels into the final third, or the ball won up there. Shots and xG are
            credited to the route the attack took, not where the shot was taken.
          </span>
        </p>
      </div>

      {/* ── Controls ── */}
      <div className="flex flex-col gap-2.5 px-3 pb-1 pt-3 @xl:px-[18px] @xl:pt-3.5">
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {METRICS.map((m) => {
            const on = metric === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={on}
                onClick={() => setMetric(m.id)}
                className="flex-none whitespace-nowrap rounded-full border px-3 py-2 text-label-small @xl:px-3.5 transition-colors duration-300"
                style={{ background: on ? ink(0.08) : "transparent", borderColor: on ? ink(0.16) : ink(0.06), color: on ? ink(1) : ink(0.55) }}
              >
                <span className="hidden @xl:inline">Share of </span>
                <span className="@xl:hidden">% </span>
                {m.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.03] p-[3px] @xl:hidden dark:bg-black/30">
          {(["home", "away"] as const).map((k) => {
            const on = tab === k;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => setTab(k)}
                className="flex items-center justify-center gap-2 rounded-lg py-2 transition-colors duration-300"
                style={{ background: on ? ink(0.08) : "transparent" }}
              >
                <Crest side={sides[k]} size={16} />
                <span className="text-label-small" style={{ color: on ? ink(1) : ink(0.5) }}>{sides[k].short}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Sides ── */}
      <div className="grid grid-cols-1 gap-[18px] px-3 pb-3.5 pt-2 @xl:grid-cols-2 @xl:px-[18px] @xl:pb-[18px] @xl:pt-2.5">
        {(["home", "away"] as const).map((k) => (
          <div key={k} className={tab === k ? "" : "hidden @xl:block"}>
            <SidePanel
              side={sides[k]}
              d={data[k]}
              metric={metric}
              go={go}
              hov={hov?.side === k ? hov.route : null}
              setHov={(r) => setHov(r ? { side: k, route: r } : null)}
            />
          </div>
        ))}
      </div>

      {/* ── Footnote ── */}
      {/* The right padding and minimum height keep a clear strip for the
          Shareable button, which sits in the card's bottom-right corner. */}
      <div className="flex min-h-[60px] flex-wrap content-center gap-x-4 gap-y-1.5 border-t border-text-primary/[0.05] py-3 pl-3.5 pr-[60px] text-body-small text-text-primary/40 @xl:pl-[18px]">
        <span>Open play only. Set pieces and penalties are left out.</span>
        <span>Set pieces and penalties: {setPiece("home")} · {setPiece("away")}</span>
      </div>

      {info && <InfoOverlay closeRef={closeBtn} onClose={closeInfo} colour={home.colour} />}
    </div>
  );
}

/** What the card shows, in plain words, laid over the card. */
function InfoOverlay({
  closeRef, onClose, colour,
}: {
  closeRef: React.RefObject<HTMLButtonElement | null>; onClose: () => void; colour: string;
}) {
  const items: { glyph: React.ReactNode; title: string; body: string }[] = [
    {
      glyph: <span className="h-3 w-3 rounded-[3px]" style={{ background: mix(colour, 85) }} />,
      title: "Left, centre, right",
      body: "The team moved the ball into the final third, the third of the pitch nearest the opponent's goal, down that channel. Left and right are the team's own, as if you were watching it attack up the screen.",
    },
    {
      glyph: <span className="h-3.5 w-3.5 rounded-full border-[1.5px] border-dashed" style={{ borderColor: mix(colour, 85), background: mix(colour, 20) }} />,
      title: "Won high",
      body: "The attack began with the ball already in the final third: a tackle, an interception or a loose ball won near the opponent's box. It is what pressing produces.",
    },
    {
      glyph: <span className="text-stat-xs text-text-primary/80">xG</span>,
      title: "Shots and xG follow the attack",
      body: "Each open-play shot is credited to the route its attack came in by, not to where it was taken. A shot after a run down the left counts for the left, even if it was hit from the middle.",
    },
    {
      glyph: <span className="h-[3px] w-4 rounded-sm" style={{ background: `linear-gradient(90deg, ${mix(colour, 70)} 60%, ${ink(0.18)} 60%)` }} />,
      title: "Pass or carry",
      body: "How the ball got in: passed over the line, or carried over it by a player running with it.",
    },
    {
      glyph: <span className="text-stat-xs text-green-400">▲</span>,
      title: "Against the season",
      body: "The change, in percentage points, from the team's share in its earlier matches this season. Green and red mark moves of 3 points or more.",
    },
    {
      glyph: <span className="h-2.5 w-2.5 rounded-full" style={{ background: ink(0.35) }} />,
      title: "Open play only",
      body: "Corners, free kicks and penalties are left out; their shots and xG are listed at the bottom of the card.",
    },
  ];
  return (
    <div
      id="attack-routes-info"
      role="dialog"
      aria-modal="false"
      aria-labelledby="attack-routes-info-title"
      className="absolute inset-0 z-20 flex flex-col overflow-y-auto bg-bg-card/95 backdrop-blur-sm"
    >
      <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-text-primary/[0.06] bg-bg-card/95 px-[18px] py-3.5">
        <h3 id="attack-routes-info-title" className="text-title-xs text-text-primary/90">Reading this card</h3>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-text-primary/[0.1] text-text-primary/65 transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden>
            <path d="M2 2l8 8M10 2l-8 8" />
          </svg>
        </button>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 px-[18px] py-4 @xl:grid-cols-2">
        {items.map((it) => (
          <div key={it.title} className="flex gap-3">
            <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center">{it.glyph}</span>
            <div className="flex min-w-0 flex-col gap-1">
              <dt className="text-label-medium text-text-primary/90">{it.title}</dt>
              <dd className="text-body-small text-text-primary/60">{it.body}</dd>
            </div>
          </div>
        ))}
      </dl>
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

function SidePanel({
  side, d, metric, go, hov, setHov,
}: {
  side: Side; d: AttackRoutesSide; metric: Metric; go: boolean;
  hov: Route | null; setHov: (r: Route | null) => void;
}) {
  const r = (k: Route | "none") => d.routes[k] ?? EMPTY;
  const now = shares(d.routes, metric);
  const hasSeason = d.season_matches > 0;
  const before = shares(d.season, metric);
  const top = Math.max(...ROUTES.map((k) => now[k]));
  const totalAttacks = ROUTES.reduce((s, k) => s + r(k).attacks, 0);
  const totalShots = ROUTES.reduce((s, k) => s + r(k).shots, 0) + r("none").shots;
  const totalXg = ROUTES.reduce((s, k) => s + r(k).xg, 0) + r("none").xg;

  const delta = (k: Route) => {
    if (!hasSeason) return null;
    const v = Math.round(now[k] - before[k]);
    return { v, text: `${v > 0 ? "▲" : v < 0 ? "▼" : ""}${Math.abs(v)}` };
  };

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Crest side={side} size={22} />
          <span className="truncate text-label-medium text-text-primary">
            <span className="@xl:hidden">{side.short}</span>
            <span className="hidden @xl:inline">{side.name}</span>
          </span>
        </div>
        <span className="whitespace-nowrap text-stat-xs text-text-primary/40">
          {totalAttacks} attacks · {totalShots} shots · {totalXg.toFixed(2)} xG
        </span>
      </div>

      {/* The final third from this side's point of view, attacking up. */}
      <div className="relative aspect-[680/525] overflow-hidden rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.025] dark:bg-black/30">
        <div className="absolute inset-x-0 top-0 h-[66.7%]" style={{ background: `linear-gradient(180deg, ${ink(0.035)}, ${ink(0.01)})` }} />
        <svg viewBox="0 0 680 525" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
          <g fill="none" stroke={ink(0.09)} strokeWidth="2">
            <rect x="4" y="4" width="672" height="517" />
            <rect x="138" y="4" width="404" height="165" />
            <rect x="248" y="4" width="184" height="55" />
            <path d="M 258 169 A 91.5 91.5 0 0 0 422 169" />
          </g>
          <rect x="304" y="0" width="72" height="5" fill={ink(0.35)} />
          <line x1="4" y1="350" x2="676" y2="350" stroke={ink(0.28)} strokeWidth="1.5" strokeDasharray="8 7" />
          <g stroke={ink(0.06)} strokeWidth="1.5" strokeDasharray="4 8">
            <line x1="226.7" y1="350" x2="226.7" y2="521" />
            <line x1="453.3" y1="350" x2="453.3" y2="521" />
          </g>
        </svg>
        <span className="absolute left-2 top-[calc(66.7%+6px)] whitespace-nowrap text-eyebrow text-text-primary/35">FINAL THIRD</span>

        {(["left", "centre", "right"] as const).map((k, i) => {
          const dim = hov != null && hov !== k;
          const dl = delta(k);
          const share = now[k];
          return (
            <div key={k}>
              <div
                role="img"
                aria-label={`${ROUTE_NAME[k]}: ${Math.round(share)}%`}
                onMouseEnter={() => setHov(k)}
                onMouseLeave={() => setHov(null)}
                onClick={() => setHov(k)}
                className="absolute bottom-0 -translate-x-1/2 cursor-pointer transition-[width,height,opacity] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
                style={{
                  left: `${16.67 + i * 33.33}%`,
                  width: `${6 + (go ? share / 100 : 0) * 44}%`,
                  height: go ? "calc(33.3% + 22px)" : "0%",
                  clipPath: "polygon(50% 0, 100% 22px, 100% 100%, 0 100%, 0 22px)",
                  background: `linear-gradient(0deg, ${mix(side.colour, 8)}, ${mix(side.colour, share === top ? 90 : 50)})`,
                  opacity: dim ? 0.3 : 1,
                }}
              />
              <div
                className="pointer-events-none absolute top-[calc(66.7%-46px)] flex -translate-x-1/2 flex-col items-center gap-1 transition-opacity duration-200 @xl:top-[calc(66.7%-52px)]"
                style={{ left: `${16.67 + i * 33.33}%`, opacity: dim ? 0.3 : 1 }}
              >
                <span
                  className="text-stat-small @xl:text-stat-medium"
                  style={{ color: share === top ? ink(1) : ink(0.8) }}
                >
                  {Math.round(share)}%
                </span>
                {dl && <DeltaChip v={dl.v} text={dl.text} />}
              </div>
            </div>
          );
        })}

        {(() => {
          const share = now.won_high;
          const dim = hov != null && hov !== "won_high";
          const dl = delta("won_high");
          // Smaller on a phone so a big share cannot reach the lane labels.
          const grow = go ? share / 100 : 0;
          const sizes = { "--s": `${36 + grow * 44}px`, "--l": `${40 + grow * 70}px` } as React.CSSProperties;
          return (
            <div
              role="img"
              aria-label={`Won high: ${Math.round(share)}%`}
              onMouseEnter={() => setHov("won_high")}
              onMouseLeave={() => setHov(null)}
              onClick={() => setHov("won_high")}
              className="absolute left-1/2 top-[27%] flex -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center gap-[5px] transition-opacity duration-200"
              style={{ opacity: dim ? 0.3 : 1 }}
            >
              <div
                className="flex h-[var(--s)] w-[var(--s)] items-center justify-center rounded-full border-[1.5px] border-dashed transition-all duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none @xl:h-[var(--l)] @xl:w-[var(--l)]"
                style={{ ...sizes, background: mix(side.colour, share === top ? 28 : 14), borderColor: mix(side.colour, 70) }}
              >
                <span className="text-stat-small @xl:text-stat-medium text-text-primary">{Math.round(share)}%</span>
              </div>
              {dl && <DeltaChip v={dl.v} text={dl.text} />}
            </div>
          );
        })()}
      </div>

      {/* ── Per-route numbers ── */}
      <div className="grid grid-cols-2 gap-1.5 @xl:grid-cols-4">
        {ROUTES.map((k) => {
          const v = r(k);
          const on = hov === k;
          const channel = k !== "won_high";
          return (
            <div
              key={k}
              onMouseEnter={() => setHov(k)}
              onMouseLeave={() => setHov(null)}
              className="flex min-w-0 flex-col gap-[7px] rounded-lg border px-[9px] py-2.5 transition-colors duration-200"
              style={{ background: on ? ink(0.05) : ink(0.02), borderColor: on ? ink(0.16) : ink(0.05) }}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={channel ? "h-[7px] w-[7px] flex-none rounded-[2px]" : "h-[7px] w-[7px] flex-none rounded-full border border-dashed"}
                  style={channel ? { background: mix(side.colour, 85) } : { borderColor: mix(side.colour, 85) }}
                />
                <span className="truncate text-eyebrow text-text-primary/60">{ROUTE_NAME[k]}</span>
              </div>
              {METRICS.map((m) => (
                <div key={m.id} className="flex items-baseline justify-between gap-1">
                  <span className="whitespace-nowrap text-body-small text-text-primary/40">{m.row}</span>
                  <span
                    className="whitespace-nowrap text-stat-xs"
                    style={{ fontWeight: m.id === metric ? 800 : 500, color: m.id === metric ? ink(1) : ink(0.55) }}
                  >
                    {m.id === "xg" ? v.xg.toFixed(2) : v[m.id]}
                  </span>
                </div>
              ))}
              <div className="mt-0.5 flex flex-col gap-1">
                <div className="flex h-[3px] gap-0.5">
                  {channel ? (
                    <>
                      <div className="rounded-sm" style={{ width: `${v.attacks ? (v.by_pass / v.attacks) * 100 : 0}%`, background: mix(side.colour, 70) }} />
                      <div className="flex-1 rounded-sm" style={{ background: ink(0.18) }} />
                    </>
                  ) : (
                    <div className="flex-1 rounded-sm" style={{ background: "rgba(245,197,66,0.6)" }} />
                  )}
                </div>
                <span className="truncate text-body-small text-text-primary/35">
                  {channel ? `${v.by_pass} pass · ${v.by_carry} carry` : "High regains, loose balls"}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <ChanceMaking d={d} />

      <p className="flex items-start gap-2 px-0.5 text-body-small text-text-primary/70">
        <span className="mt-[5px] h-1.5 w-1.5 flex-none rounded-full" style={{ background: side.colour }} />
        <span>{insight(side, d)}</span>
      </p>
    </div>
  );
}

function DeltaChip({ v, text }: { v: number; text: string }) {
  const up = v >= 3;
  const down = v <= -3;
  return (
    <span
      title="Points against this side's share in its earlier matches this season"
      className={`whitespace-nowrap rounded-full px-[5px] py-0.5 text-stat-xs ${up ? "text-green-400" : down ? "text-red-400" : "text-text-primary/60"}`}
      style={{ background: up ? "rgba(61,190,116,0.16)" : down ? "rgba(229,72,77,0.16)" : ink(0.08) }}
    >
      {text}
      <span className="hidden @xl:inline"> vs season</span>
    </span>
  );
}

function ChanceMaking({ d }: { d: AttackRoutesSide }) {
  const head = (right: string) => (
    <div className="flex items-baseline justify-between gap-2">
      <span className="whitespace-nowrap text-eyebrow text-text-primary/45">How the chances were made</span>
      <span className="whitespace-nowrap text-stat-xs text-text-primary/30">{right}</span>
    </div>
  );
  const box = "flex flex-col gap-2 rounded-lg bg-text-primary/[0.03] px-3 py-[11px] dark:bg-black/30";

  if (!d.last_actions) {
    return (
      <div className={box}>
        {head("")}
        <p className="text-body-small text-text-primary/40">Not recorded for this match: its shots come from our backup shot feed, which does not log the action before each shot.</p>
      </div>
    );
  }
  const counts = HOW.map((h) => ({ ...h, n: d.last_actions!.filter((a) => h.from.includes(a.action)).reduce((s, a) => s + a.n, 0) }));
  const known = new Set(HOW.flatMap((h) => h.from));
  const other = d.last_actions.filter((a) => !known.has(a.action)).reduce((s, a) => s + a.n, 0);
  const parts = [...counts, { label: "Other", colour: ink(0.25), from: [], n: other }].filter((p) => p.n > 0);
  const total = parts.reduce((s, p) => s + p.n, 0);

  return (
    <div className={box}>
      {head(`${total} open-play ${total === 1 ? "shot" : "shots"}`)}
      {total === 0 ? (
        <p className="text-body-small text-text-primary/40">No open-play shots.</p>
      ) : (
        <>
          <div className="flex h-2 gap-0.5">
            {parts.map((p) => (
              <div key={p.label} className="rounded-sm" style={{ width: `calc(${(p.n / total) * 100}% - 2px)`, background: p.colour }} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5">
            {parts.map((p) => (
              <span key={p.label} className="flex items-center gap-[5px] whitespace-nowrap text-body-small text-text-primary/55">
                <span className="h-[7px] w-[7px] rounded-sm" style={{ background: p.colour }} />
                {p.label} <span className="text-stat-xs text-text-primary/80">{p.n}</span>
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** One line on what stood out: the biggest shift in where attacks came
 *  from against the season, or the main route when there is no season yet. */
function insight(side: Side, d: AttackRoutesSide): string {
  const now = shares(d.routes, "attacks");
  const did = (k: Route) =>
    k === "won_high" ? "won the ball high" : k === "centre" ? "went through the centre" : `attacked down the ${k}`;
  const by = (k: Route) => (k === "won_high" ? "by winning it high" : k === "centre" ? "through the centre" : `down the ${k}`);
  if (d.season_matches === 0) {
    const top = ROUTES.reduce((a, b) => (now[b] > now[a] ? b : a));
    return `${side.short} attacked most ${by(top)} (${Math.round(now[top])}% of attacks).`;
  }
  const before = shares(d.season, "attacks");
  const diff = ROUTES.map((k) => ({ k, d: now[k] - before[k] }));
  const up = diff.reduce((a, b) => (b.d > a.d ? b : a));
  const down = diff.reduce((a, b) => (b.d < a.d ? b : a));
  if (up.d < 5) return `${side.short} attacked much as they usually do: no route moved more than 5 points from their season average.`;
  const first = `${side.short} ${did(up.k)} far more than usual (${Math.round(now[up.k])}% of attacks against ${Math.round(before[up.k])}% this season)`;
  return down.d <= -5
    ? `${first}, and attacked less ${by(down.k)} (${Math.round(now[down.k])}% against ${Math.round(before[down.k])}%).`
    : `${first}.`;
}
