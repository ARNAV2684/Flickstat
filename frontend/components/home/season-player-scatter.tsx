"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { SeasonScatterPlayer } from "@/types/player";
import { LeagueBadge } from "@/components/home/league-badge";
import { useHubScope } from "@/lib/home/hub-route";
import { lightenIfVisible } from "@/lib/utils/match-colors";

/* The home page's Season Player Comparison: every player in the league on
   two metrics of the reader's choosing, with story presets, totals or per
   90, position and minutes filters, and a club to pick out. The standout
   players (the ones furthest up and right) are drawn as their club's crest
   and labelled; everyone else is a dot. A side panel describes the chosen
   player and lists the top five on the vertical metric.

   The population arrives scoped to the hub's league; switching league
   navigates, so the club pick and selection reset when `routeLeague`
   changes (see the "adjusting state when a prop changes" block).

   Data: get_season_player_scatter (shots, progressive passes and carries,
   tackles and interceptions from migration 0167). */

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;
/** greys-500, for a club with no colour on record. A hex, not the class,
 *  because it goes through lightenIfVisible and SVG fill. */
const NEUTRAL_HEX = "#727272";
const GOLD = "rgba(245,197,66,";

type Key = "npxg" | "npg" | "goals" | "xa" | "ast" | "sh" | "kp" | "pp" | "pc" | "ti";

const METRICS: { key: Key; label: string; decimals: boolean }[] = [
  { key: "npxg", label: "Non-pen xG", decimals: true },
  { key: "npg", label: "Non-pen goals", decimals: false },
  { key: "goals", label: "Goals", decimals: false },
  { key: "xa", label: "xA", decimals: true },
  { key: "ast", label: "Assists", decimals: false },
  { key: "sh", label: "Shots", decimals: false },
  { key: "kp", label: "Key passes", decimals: false },
  { key: "pp", label: "Progressive passes", decimals: false },
  { key: "pc", label: "Progressive carries", decimals: false },
  { key: "ti", label: "Tackles + interceptions", decimals: false },
];
const metric = (k: Key) => METRICS.find((m) => m.key === k)!;

function raw(p: SeasonScatterPlayer, k: Key): number {
  switch (k) {
    case "npxg": return Number(p.npxg_us ?? 0);
    case "npg": return Number(p.npg_us ?? 0);
    case "goals": return Number(p.goals_us ?? 0);
    case "xa": return Number(p.xa_us ?? 0);
    case "ast": return Number(p.assists_us ?? 0);
    case "sh": return Number(p.shots ?? 0);
    case "kp": return Number(p.key_passes_us ?? 0);
    case "pp": return Number(p.prog_passes ?? 0);
    case "pc": return Number(p.prog_carries ?? 0);
    case "ti": return Number(p.tackles_won ?? 0) + Number(p.interceptions ?? 0);
  }
}

const PRESETS: { id: string; label: string; x: Key; y: Key; question: string; corner: string; diagonal: string | null }[] = [
  { id: "fin", label: "Finishing", x: "npxg", y: "npg", question: "Who is scoring more than their chances suggest?", corner: "OUTSCORING xG", diagonal: "Goals = xG" },
  { id: "cre", label: "Creators", x: "xa", y: "ast", question: "Who creates the best chances, and is it paying off?", corner: "ELITE CREATORS", diagonal: "Assists = xA" },
  { id: "prg", label: "Ball progression", x: "pp", y: "pc", question: "Who moves the ball forward, by pass or carry?", corner: "DUAL THREATS", diagonal: null },
  { id: "def", label: "Ball winners", x: "ti", y: "pp", question: "Who wins it back and then moves it on?", corner: "WIN IT + MOVE IT", diagonal: null },
];

type Pos = "ALL" | "FWD" | "MID" | "DEF" | "GK";

/** Round axis maxima to friendly steps. */
function niceScale(max: number): { step: number; top: number } {
  if (max <= 0) return { step: 1, top: 1 };
  const raw = max / 5;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  return { step, top: Math.ceil(max / step - 1e-9) * step };
}

interface Props {
  /** Every player in the league the route is for, already scoped server-side. */
  players: SeasonScatterPlayer[];
  /** Season being shown, e.g. "2026/27". */
  seasonLabel?: string;
}

export function SeasonPlayerScatter({ players, seasonLabel = "2026/27" }: Props) {
  const { routeLeague: league } = useHubScope();

  // The slider's ceiling grows with the season: one notch is half a match.
  const ceiling = useMemo(() => {
    const top = players.reduce((a, p) => Math.max(a, Number(p.minutes_us ?? 0)), 0);
    return Math.max(90, Math.ceil(top / 90) * 90);
  }, [players]);
  // Default floor: about a third of the most-played player's minutes, so
  // early in a season it does not hide the league.
  const defaultFloor = Math.min(270, Math.floor((ceiling * 0.3) / 45) * 45);

  const [x, setX] = useState<Key>("npxg");
  const [y, setY] = useState<Key>("npg");
  const [per90, setPer90] = useState(false);
  const [pos, setPos] = useState<Pos>("ALL");
  const [club, setClub] = useState<string | null>(null);
  const [minMinutes, setMinMinutes] = useState(defaultFloor);
  const [sel, setSel] = useState<string | null>(null);
  const [hov, setHov] = useState<string | null>(null);

  // Switching league replaces the population: drop picks that point at it.
  const [prevLeague, setPrevLeague] = useState(league);
  if (prevLeague !== league) {
    setPrevLeague(league);
    setClub(null);
    setSel(null);
    if (minMinutes > ceiling) setMinMinutes(defaultFloor);
  }

  // The plot's coordinate space differs on a phone, so the card's width is
  // read rather than left to CSS.
  const cardRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const check = () => setNarrow(el.clientWidth < 576);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const preset = PRESETS.find((p) => p.x === x && p.y === y) ?? null;
  const mx = metric(x);
  const my = metric(y);
  const val = (p: SeasonScatterPlayer, k: Key) => {
    const v = raw(p, k);
    const m = Number(p.minutes_us ?? 0);
    return per90 ? (m > 0 ? (v / m) * 90 : 0) : v;
  };
  const fmt = (k: Key, v: number) => (per90 || metric(k).decimals ? v.toFixed(2) : String(Math.round(v)));

  const clubs = useMemo(() => {
    const seen = new Map<string, { name: string; badge: string | null; colour: string }>();
    for (const p of players) {
      if (!p.team_name || seen.has(p.team_name)) continue;
      seen.set(p.team_name, {
        name: p.team_name,
        badge: p.badge_url ?? p.logo_url,
        colour: lightenIfVisible(p.colour_primary ?? NEUTRAL_HEX),
      });
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [players]);
  const clubOf = (p: SeasonScatterPlayer) => clubs.find((c) => c.name === p.team_name);

  const pool = useMemo(
    () =>
      players.filter(
        (p) =>
          Number(p.minutes_us ?? 0) >= Math.max(minMinutes, per90 ? 90 : 0) &&
          (pos === "ALL" || p.position_cat === pos),
      ),
    [players, minMinutes, per90, pos],
  );

  /* ── Plot geometry ── */
  const VW = narrow ? 340 : 640;
  const VH = narrow ? 340 : 430;
  const pl = narrow ? 36 : 46;
  const pr = VW - 12;
  const pt = 26;
  const pb = VH - 34;
  const xs = pool.map((p) => val(p, x));
  const ys = pool.map((p) => val(p, y));
  const sx = niceScale(Math.max(0.01, ...xs));
  const sy = niceScale(Math.max(0.01, ...ys));
  const X = (v: number) => pl + (v / sx.top) * (pr - pl);
  const Y = (v: number) => pb - (v / sy.top) * (pb - pt);
  const avgX = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  const avgY = ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 0;
  const pct = (px: number, py: number) => ({ left: `${(px / VW) * 100}%`, top: `${(py / VH) * 100}%` });

  // Standouts: furthest up and right on the two scaled axes.
  const ranked = [...pool].sort((a, b) => val(b, x) / sx.top + val(b, y) / sy.top - (val(a, x) / sx.top + val(a, y) / sy.top));
  const standout = new Set(ranked.slice(0, narrow ? 18 : 32).map((p) => p.lens_player_id));
  if (club) for (const p of pool) if (p.team_name === club) standout.add(p.lens_player_id);
  const focus = hov ?? sel;
  if (focus) standout.add(focus);

  const labelled: SeasonScatterPlayer[] = club ? ranked.filter((p) => p.team_name === club).slice(0, 6) : ranked.slice(0, narrow ? 5 : 8);
  const focusPlayer = focus ? players.find((p) => p.lens_player_id === focus) : undefined;
  if (focusPlayer && !labelled.includes(focusPlayer)) labelled.push(focusPlayer);
  const placed: [number, number][] = [];
  const labels = labelled.flatMap((p) => {
    const px = X(val(p, x));
    const py = Y(val(p, y)) - (narrow ? 14 : 16);
    const right = px > pr - 80;
    const lx = right ? px - 4 : px + 4;
    if (p.lens_player_id !== focus && placed.some(([qx, qy]) => Math.abs(qx - lx) < 56 && Math.abs(qy - py) < 12)) return [];
    placed.push([lx, py]);
    return [{ p, ...pct(lx, py), right }];
  });

  const ticks = (s: { step: number; top: number }) => {
    const out: number[] = [];
    for (let v = 0; v <= s.top + 1e-9; v += s.step) out.push(v);
    return out;
  };
  const tickText = (k: Key, v: number) => fmt(k, v).replace(/\.00$/, "");

  const selected = (sel && pool.find((p) => p.lens_player_id === sel)) || ranked[0];
  const rankOf = (p: SeasonScatterPlayer, k: Key) => [...pool].sort((a, b) => val(b, k) - val(a, k)).findIndex((q) => q.lens_player_id === p.lens_player_id) + 1;
  const pctile = (p: SeasonScatterPlayer, k: Key) => {
    const v = val(p, k);
    return pool.length ? Math.round((pool.filter((q) => val(q, k) < v).length / pool.length) * 100) : 0;
  };
  const board = [...pool].sort((a, b) => val(b, y) - val(a, y)).slice(0, 5);

  const suffix = per90 ? " / 90" : "";
  const question = preset ? preset.question : `${mx.label} against ${my.label.toLowerCase()}`;
  // The parity line (goals = xG, assists = xA) holds in totals and per 90 alike.
  const diagonal = preset?.diagonal
    ? (() => {
        const m = Math.min(sx.top, sy.top);
        return { x1: X(0), y1: Y(0), x2: X(m), y2: Y(m), label: preset.diagonal };
      })()
    : null;

  if (!players.length) return null;

  return (
    <div
      ref={cardRef}
      className="@container relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] shadow-[inset_0_1px_0_rgba(var(--fs-ink-rgb),0.05)]"
    >
      {/* ── Title ── */}
      <div className="flex min-w-0 flex-col gap-[5px] border-b border-text-primary/[0.05] px-[18px] pb-3.5 pt-[18px]">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <LeagueBadge />
          <span className="font-mono text-[10px] uppercase tracking-[1.5px] text-text-primary/35 @xl:tracking-[2px]">{seasonLabel}</span>
        </div>
        <h2 className="text-[18px] font-extrabold leading-[1.1] text-text-primary/90">Season Player Comparison</h2>
        <p className="text-[12px] leading-[1.3] text-text-primary/40">
          {pool.length} of {players.length} players · {per90 ? "per 90 minutes" : "season totals"} · xG and goals exclude penalties
        </p>
      </div>

      {/* ── Controls ── */}
      <div className="flex flex-col gap-3 border-b border-text-primary/[0.05] px-3 pb-3.5 pt-3 @xl:px-[18px] @xl:pt-3.5">
        <div className="flex flex-nowrap gap-1.5 overflow-x-auto [scrollbar-width:none] @xl:flex-wrap">
          {PRESETS.map((p) => {
            const on = preset?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setX(p.x);
                  setY(p.y);
                  setSel(null);
                }}
                className="flex-none whitespace-nowrap rounded-full border px-[13px] py-2 text-[12px] font-semibold leading-none transition-colors duration-300"
                style={{ background: on ? ink(0.08) : "transparent", borderColor: on ? ink(0.16) : ink(0.06), color: on ? ink(1) : ink(0.55) }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 items-end gap-2 @xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <AxisPicker label="Across (X)" value={x} onChange={(v) => { setX(v); setSel(null); }} />
          <AxisPicker label="Up (Y)" value={y} onChange={(v) => { setY(v); setSel(null); }} />
          <div className="col-span-2 grid grid-cols-2 rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.03] p-[3px] @xl:col-span-1 dark:bg-black/35">
            {([false, true] as const).map((v) => (
              <button
                key={String(v)}
                type="button"
                aria-pressed={per90 === v}
                onClick={() => setPer90(v)}
                className="whitespace-nowrap rounded-md px-3 py-2 text-center text-[12px] font-semibold leading-none transition-colors duration-300"
                style={{ background: per90 === v ? ink(0.09) : "transparent", color: per90 === v ? ink(1) : ink(0.5) }}
              >
                {v ? "Per 90" : "Totals"}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <div className="flex rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.03] p-[3px] dark:bg-black/35">
            {(["ALL", "FWD", "MID", "DEF", "GK"] as const).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={pos === p}
                onClick={() => {
                  setPos(p);
                  setSel(null);
                }}
                className="whitespace-nowrap rounded-md px-[11px] py-[7px] text-[12px] font-semibold leading-none transition-colors duration-300"
                style={{ background: pos === p ? ink(0.09) : "transparent", color: pos === p ? ink(1) : ink(0.5) }}
              >
                {p === "ALL" ? "All" : p}
              </button>
            ))}
          </div>
          <label className="flex min-w-0 flex-[1_1_200px] items-center gap-2.5">
            <span className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[1.4px] text-text-primary/40">Min minutes</span>
            <input
              type="range"
              min={0}
              max={ceiling}
              step={45}
              value={Math.min(minMinutes, ceiling)}
              onChange={(e) => {
                setMinMinutes(Number(e.target.value));
                setSel(null);
              }}
              className="min-w-[60px] flex-1 cursor-pointer accent-[rgba(var(--fs-ink-rgb),0.8)]"
              aria-label="Minimum minutes played"
            />
            <span className="min-w-[38px] text-right font-mono text-[12px] font-bold text-text-primary">{minMinutes}&apos;</span>
          </label>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-[1.4px] text-text-primary/40">Highlight a club</span>
          <div className="flex gap-[5px] overflow-x-auto pb-0.5 [scrollbar-width:none]">
            <button
              type="button"
              aria-pressed={club === null}
              onClick={() => setClub(null)}
              className="flex h-8 flex-none items-center rounded-lg border px-3 text-[12px] font-bold leading-none transition-colors duration-200"
              style={{ background: club === null ? ink(0.09) : "transparent", borderColor: club === null ? ink(0.18) : ink(0.06), color: club === null ? ink(1) : ink(0.5) }}
            >
              All
            </button>
            {clubs.map((c) => {
              const on = club === c.name;
              return (
                <button
                  key={c.name}
                  type="button"
                  title={c.name}
                  aria-label={c.name}
                  aria-pressed={on}
                  onClick={() => {
                    setClub(on ? null : c.name);
                    setSel(null);
                  }}
                  className="flex h-8 w-8 flex-none items-center justify-center rounded-lg border transition-[opacity,background-color,border-color] duration-200"
                  style={{ background: on ? ink(0.09) : ink(0.02), borderColor: on ? ink(0.3) : ink(0.06), opacity: club === null || on ? 1 : 0.45 }}
                >
                  <Crest src={c.badge} colour={c.colour} size={20} />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Plot and side panel ── */}
      <div className="flex flex-wrap gap-4 px-3 pb-3 pt-3.5 @xl:px-[18px] @xl:pt-4">
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-2.5">
          <p className="text-[14px] font-bold leading-[1.3] text-text-primary @xl:text-[16px]">{question}</p>
          <div
            className="relative overflow-hidden rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.025] dark:bg-black/30"
            onClick={() => setSel(null)}
          >
            <svg viewBox={`0 0 ${VW} ${VH}`} className="block h-auto w-full" aria-hidden>
              <rect x={X(avgX)} y={pt} width={Math.max(0, pr - X(avgX))} height={Math.max(0, Y(avgY) - pt)} fill={ink(0.03)} />
              {ticks(sx).map((v) => <line key={`gx${v}`} x1={X(v)} y1={pt} x2={X(v)} y2={pb} stroke={ink(0.05)} />)}
              {ticks(sy).map((v) => <line key={`gy${v}`} x1={pl} y1={Y(v)} x2={pr} y2={Y(v)} stroke={ink(0.05)} />)}
              <line x1={X(avgX)} y1={pt} x2={X(avgX)} y2={pb} stroke={ink(0.22)} strokeDasharray="3 4" />
              <line x1={pl} y1={Y(avgY)} x2={pr} y2={Y(avgY)} stroke={ink(0.22)} strokeDasharray="3 4" />
              {diagonal && (
                <line x1={diagonal.x1} y1={diagonal.y1} x2={diagonal.x2} y2={diagonal.y2} stroke={`${GOLD}0.45)`} strokeWidth="1.5" strokeDasharray="6 5" />
              )}
              {pool.map((p) => {
                if (standout.has(p.lens_player_id)) return null;
                const c = clubOf(p);
                const dim = club !== null && p.team_name !== club;
                return (
                  <circle
                    key={p.lens_player_id}
                    cx={X(val(p, x))}
                    cy={Y(val(p, y))}
                    r={narrow ? 2.6 : 3}
                    fill={c?.colour ?? NEUTRAL_HEX}
                    fillOpacity={dim ? 0.12 : 0.45}
                  />
                );
              })}
            </svg>

            {/* Axis text sits in HTML so it does not stretch with the SVG. */}
            {ticks(sx).slice(0, -1).map((v) => (
              <AxisText key={`tx${v}`} {...pct(X(v), pb + 12)} center>{tickText(x, v)}</AxisText>
            ))}
            {ticks(sy).map((v) => (
              <AxisText key={`ty${v}`} {...pct(pl - 6, Y(v))} right>{tickText(y, v)}</AxisText>
            ))}
            <AxisText {...pct(pr - 6, Y(avgY) - 9)} right strong>{preset?.corner ?? "ABOVE AVERAGE ON BOTH"}</AxisText>
            <AxisText {...pct(pr, VH - 6)} right strong>{`${mx.label.toUpperCase()}${suffix} →`}</AxisText>
            <AxisText {...pct(pl + 4, 13)} strong>{`↑ ${my.label.toUpperCase()}${suffix}`}</AxisText>

            {pool.map((p) => {
              if (!standout.has(p.lens_player_id)) return null;
              const c = clubOf(p);
              const on = focus === p.lens_player_id;
              const dim = club !== null && p.team_name !== club;
              const size = on ? (narrow ? 24 : 28) : narrow ? 17 : 21;
              const at = pct(X(val(p, x)), Y(val(p, y)));
              return (
                <button
                  key={p.lens_player_id}
                  type="button"
                  aria-label={`${p.name}, ${p.team_name}: ${mx.label} ${fmt(x, val(p, x))}, ${my.label} ${fmt(y, val(p, y))}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSel(sel === p.lens_player_id ? null : p.lens_player_id);
                  }}
                  onMouseEnter={() => setHov(p.lens_player_id)}
                  onMouseLeave={() => setHov(null)}
                  className="absolute flex items-center justify-center rounded-full bg-bg-card transition-[opacity,box-shadow] duration-200"
                  style={{
                    ...at,
                    width: size,
                    height: size,
                    margin: `${-size / 2}px 0 0 ${-size / 2}px`,
                    boxShadow: on ? `0 0 0 2px ${ink(0.9)}, 0 4px 14px rgba(0,0,0,0.45)` : `0 0 0 1.5px ${c?.colour ?? NEUTRAL_HEX}`,
                    opacity: dim ? 0.15 : focus && !on ? 0.55 : 1,
                    zIndex: on ? 5 : 2,
                  }}
                >
                  <Crest src={c?.badge ?? null} colour={c?.colour ?? NEUTRAL_HEX} size={Math.round(size * 0.72)} />
                </button>
              );
            })}
            {labels.map((l) => (
              <span
                key={l.p.lens_player_id}
                className="pointer-events-none absolute z-[6] whitespace-nowrap text-[10px] font-bold leading-none @xl:text-[12px]"
                style={{
                  left: l.left,
                  top: l.top,
                  transform: l.right ? "translate(-100%,-50%)" : "translate(-20%,-50%)",
                  color: l.p.lens_player_id === focus ? ink(1) : ink(0.82),
                  textShadow: "0 0 3px var(--color-bg-primary), 0 0 3px var(--color-bg-primary), 0 0 4px var(--color-bg-primary)",
                }}
              >
                {shortName(l.p.name)}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[12px] leading-none text-text-primary/45">
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-3 w-3 rounded-full" style={{ boxShadow: `0 0 0 1.5px ${ink(0.4)}` }} />
              Standout players (club crest)
            </span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: ink(0.35) }} />
              Everyone else
            </span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-3.5 border-t border-dashed" style={{ borderColor: ink(0.4) }} />
              League average
            </span>
            {diagonal && (
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-3.5 border-t-[1.5px] border-dashed" style={{ borderColor: `${GOLD}0.7)` }} />
                {diagonal.label}
              </span>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-2.5 self-start">
          {selected && (
            <div className="flex flex-col gap-3 rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.02] p-3.5">
              <div className="flex items-center gap-2.5">
                <div className="relative h-11 w-11 flex-none">
                  {selected.cutout_url || selected.photo_url ? (
                    <Image
                      src={(selected.cutout_url || selected.photo_url)!}
                      alt=""
                      width={44}
                      height={44}
                      className="h-11 w-11 rounded-full object-cover object-top"
                      style={{ background: `color-mix(in srgb, ${clubOf(selected)?.colour ?? NEUTRAL_HEX} 20%, transparent)` }}
                    />
                  ) : (
                    <span className="block h-11 w-11 rounded-full" style={{ background: ink(0.06) }} />
                  )}
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-bg-card">
                    <Crest src={clubOf(selected)?.badge ?? null} colour={clubOf(selected)?.colour ?? NEUTRAL_HEX} size={14} />
                  </span>
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  {selected.slug ? (
                    <Link href={`/player/${selected.slug}`} className="truncate text-[15px] font-extrabold leading-[1.1] text-text-primary hover:underline">
                      {selected.name}
                    </Link>
                  ) : (
                    <span className="truncate text-[15px] font-extrabold leading-[1.1] text-text-primary">{selected.name}</span>
                  )}
                  <span className="truncate font-mono text-[10px] uppercase tracking-[1px] text-text-primary/40">
                    {selected.team_name} · {selected.position_cat} · {selected.minutes_us ?? 0}&apos;
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[x, y].map((k, i) => {
                  const r = rankOf(selected, k);
                  const pc = pctile(selected, k);
                  return (
                    <div key={`${k}${i}`} className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-text-primary/[0.03] p-2.5 dark:bg-black/30">
                      <span className="truncate font-mono text-[10px] uppercase tracking-[1px] text-text-primary/40">{metric(k).label}{suffix}</span>
                      <span className="font-mono text-[20px] font-black leading-none text-text-primary">{fmt(k, val(selected, k))}</span>
                      <div className="flex flex-col gap-1">
                        <div className="h-[3px] rounded-sm" style={{ background: ink(0.08) }}>
                          <div className="h-full rounded-sm" style={{ width: `${pc}%`, background: clubOf(selected)?.colour ?? ink(0.6) }} />
                        </div>
                        <span className="text-[11px] leading-none" style={{ color: r > 0 && r <= 10 ? ink(0.85) : ink(0.4) }}>
                          {r > 0 ? `#${r} of ${pool.length} · top ${Math.max(1, 100 - pc)}%` : "Filtered out"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-1 rounded-[10px] border border-text-primary/[0.05] bg-text-primary/[0.02] p-3">
            <span className="pb-1 font-mono text-[10px] uppercase tracking-[1.3px] text-text-primary/40">
              Top 5 · {my.label}{suffix}
            </span>
            {board.map((p, k) => (
              <button
                key={p.lens_player_id}
                type="button"
                onClick={() => setSel(p.lens_player_id)}
                onMouseEnter={() => setHov(p.lens_player_id)}
                onMouseLeave={() => setHov(null)}
                className="grid grid-cols-[16px_20px_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1 py-1.5 text-left transition-colors hover:bg-text-primary/[0.04]"
                style={{ background: focus === p.lens_player_id ? ink(0.05) : undefined }}
              >
                <span className="font-mono text-[11px] text-text-primary/35">{k + 1}</span>
                <Crest src={clubOf(p)?.badge ?? null} colour={clubOf(p)?.colour ?? NEUTRAL_HEX} size={18} />
                <span className="truncate text-[12px] font-semibold leading-none text-text-primary/90">{p.name}</span>
                <span className="font-mono text-[12px] font-extrabold text-text-primary">{fmt(y, val(p, y))}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Footnote. The right padding and minimum height keep a clear strip
          for the Shareable button, which sits in the card's bottom-right. */}
      <p className="min-h-[60px] border-t border-text-primary/[0.05] py-3 pl-3.5 pr-[60px] text-[12px] leading-[1.45] text-text-primary/40 @xl:pl-[18px]">
        Progressive carries are worked out from where a player received the ball and where his next action began. Tap a
        crest for the player, or the plot to clear.
      </p>
    </div>
  );
}

function AxisPicker({ label, value, onChange }: { label: string; value: Key; onChange: (v: Key) => void }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="font-mono text-[10px] uppercase tracking-[1.4px] text-text-primary/40">{label}</span>
      <span className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as Key)}
          className="w-full cursor-pointer appearance-none rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.03] py-[9px] pl-3 pr-8 text-[12px] font-semibold leading-tight text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30 dark:bg-black/35"
        >
          {METRICS.map((m) => (
            <option key={m.key} value={m.key} className="bg-bg-card">
              {m.label}
            </option>
          ))}
        </select>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={ink(0.5)} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute right-[11px] top-1/2 -mt-1.5" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </span>
    </label>
  );
}

function AxisText({
  left, top, children, center, right, strong,
}: {
  left: string; top: string; children: React.ReactNode; center?: boolean; right?: boolean; strong?: boolean;
}) {
  return (
    <span
      className="pointer-events-none absolute whitespace-nowrap font-mono text-[9px] leading-none"
      style={{
        left,
        top,
        transform: center ? "translate(-50%,-50%)" : right ? "translate(-100%,-50%)" : "translate(0,-50%)",
        color: strong ? ink(0.5) : ink(0.35),
        fontWeight: strong ? 600 : 400,
        letterSpacing: strong ? "1px" : undefined,
      }}
    >
      {children}
    </span>
  );
}

function Crest({ src, colour, size }: { src: string | null; colour: string; size: number }) {
  return src ? (
    <Image src={src} alt="" width={size} height={size} className="shrink-0 object-contain" style={{ width: size, height: size }} />
  ) : (
    <span className="shrink-0 rounded-full" style={{ width: size, height: size, background: colour }} />
  );
}

/** "Lamine Yamal" is "Yamal", "Pedri" stays: plot labels are surnames. */
function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts.slice(-1)[0] : name;
}
