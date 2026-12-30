"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { MatchShot, MatchLineupPlayer } from "@/types/match";
import { PinchZoom } from "@/components/ui/pinch-zoom";
import { XgSizeKey } from "@/components/player/shot-map-parts";
import {
  ARC_R,
  GOAL_DEPTH,
  GOAL_W,
  GOAL_X,
  MAX_DEPTH,
  MIN_DEPTH,
  OWN_GOAL_COL,
  PA_D,
  PA_W,
  PA_X,
  PEN_SPOT,
  PITCH_W,
  SY_D,
  SY_W,
  SY_X,
  UNIFORM_R,
  shotX,
  shotY,
} from "@/lib/utils/shot-map-view";
import { ShotDetails } from "./shot-details";
import {
  Glyph,
  clampX,
  clampY,
  dotPaint,
  ink,
  kindOf,
  outcomeText,
  tint,
  type Entry,
  type Kind,
  type Side,
} from "./shot-map-encoding";

interface Props {
  shots: MatchShot[];
  homeTeam: string;
  awayTeam: string;
  homeColour: string;
  awayColour: string;
  lineups?: MatchLineupPlayer[] | null;
  /** Open with these controls set (the viz API's embeds, lib/viz). The site
   *  never passes it, so its defaults are unchanged. */
  initial?: MatchShotMapInitial;
}

/** The card's controls on first render, in the card's own terms. */
export interface MatchShotMapInitial {
  team?: "all" | Side;
  /** A legend entry, pinned as tapping it does. */
  kind?: Kind | null;
  /** One shot, by its provider shot id. */
  shotId?: string | null;
  uniformSize?: boolean;
}

/**
 * Match shot map — the player-profile shot map's design (shot-map-desktop /
 * shot-map-mobile) carried over to a two-team match:
 *
 *   - the same upright pitch cropped to the attacking end, in real metres
 *     (lib/utils/shot-map-view.ts), with dots sized by xG and a switch to
 *     flatten them;
 *   - a DOCKED reader instead of a floating tooltip, so the details never
 *     cover the shots. Hover picks on a mouse, tap picks on touch, and the
 *     reader's arrows (or the arrow keys) step through the shots in match
 *     order — the one way to reach a dot buried in a six-yard-box cluster.
 *
 * Outcome encoding (fill, not colour) lives in shot-map-encoding.tsx.
 *
 * Both teams' Understat shots already face the same goal, so one pitch holds
 * both; the team blocks in the header double as the filter that separates
 * them. One component for every width — the rail docks beside the pitch once
 * the CARD (not the viewport) is wide enough, via a container query, because
 * the match page and the WC analysis tab give it different columns.
 */

/** Viewbox top: the goal sits in negative space behind the line. */
const VB_Y0 = -GOAL_DEPTH - 4;

/** PinchZoom scales the pitch; dots and the selection ring hold their
 *  on-screen size so a zoom separates a cluster instead of inflating it. */
const UNZOOM: CSSProperties = {
  transformBox: "fill-box",
  transformOrigin: "center",
  transform: "scale(calc(1 / var(--pz-scale, 1)))",
};

/** How close (CSS px) a pointer must land to a dot to pick it. Generous on
 *  touch, where a fingertip covers several dots at phone width. */
const HOVER_PX = 24;
const TAP_PX = 30;

const LEGEND_LABEL: Record<Kind, string> = {
  goal: "Goal",
  on: "Saved",
  off: "Missed",
  own: "Own goal",
};

export function ShotMap({ shots, homeTeam, awayTeam, homeColour, awayColour, lineups, initial }: Props) {
  const [team, setTeam] = useState<"all" | Side>(initial?.team ?? "all");
  const [pinnedKind, setPinnedKind] = useState<Kind | null>(initial?.kind ?? null);
  // Entry ids are positions in `shots`, so the shot id maps to its index.
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    if (!initial?.shotId) return null;
    const i = shots.findIndex((s) => s.shot_id === initial.shotId);
    return i >= 0 ? i : null;
  });
  /** Off = radius encodes xG (the default). On = every shot the same size. */
  const [uniformSize, setUniformSize] = useState(initial?.uniformSize ?? false);

  const svgRef = useRef<SVGSVGElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /** Where the last pick came from — the list only auto-scrolls when the
   *  pick happened somewhere else, or hovering it would chase the cursor. */
  const pickSource = useRef<"pitch" | "list" | "nav">("pitch");

  /* ─── Shots in match order, each with a stable id ─── */
  const chrono = useMemo<Entry[]>(
    () =>
      shots
        .map((s, id) => ({
          id,
          s,
          kind: kindOf(s),
          xg: Math.max(0, Number(s.xg) || 0),
          colour: s.side === "h" ? homeColour : awayColour,
          team: s.side === "h" ? homeTeam : awayTeam,
        }))
        .sort((a, b) => a.s.minute - b.s.minute || a.id - b.id),
    [shots, homeColour, awayColour, homeTeam, awayTeam],
  );

  const teamShots = useMemo(
    () => (team === "all" ? chrono : chrono.filter((e) => e.s.side === team)),
    [chrono, team],
  );

  /* ─── Legend: counts follow the team filter; empty kinds drop out ─── */
  const legend = useMemo(
    () =>
      (["goal", "own", "on", "off"] as Kind[])
        .map((k) => ({ k, n: teamShots.filter((e) => e.kind === k).length }))
        .filter((l) => l.n > 0),
    [teamShots],
  );
  // A pin whose kind the team filter just emptied would blank the pitch.
  const activeKind = pinnedKind && legend.some((l) => l.k === pinnedKind) ? pinnedKind : null;

  const visible = useMemo(
    () => (activeKind ? teamShots.filter((e) => e.kind === activeKind) : teamShots),
    [teamShots, activeKind],
  );

  const selected = visible.find((e) => e.id === selectedId) ?? null;
  const selIdx = selected ? visible.indexOf(selected) : -1;

  /* ─── Per-team totals. An own goal is not a shot its taker's side took. ─── */
  const totals = useMemo(() => {
    const t = (side: Side) => {
      const own = chrono.filter((e) => e.s.side === side && e.kind !== "own");
      return {
        shots: own.length,
        onTarget: own.filter((e) => e.kind === "goal" || e.kind === "on").length,
        xg: own.reduce((a, e) => a + e.xg, 0),
      };
    };
    return { h: t("h"), a: t("a") };
  }, [chrono]);

  /* ─── Crop depth: never hide a shot, stay tight when we can. Computed over
         every shot, not the filtered set, so a filter never resizes the pitch. */
  const depth = useMemo(() => {
    const deepest = chrono.reduce((m, e) => Math.max(m, shotY(clampX(e.s.x))), 0);
    return Math.min(MAX_DEPTH, Math.max(MIN_DEPTH, deepest + 24));
  }, [chrono]);
  const vbH = depth - VB_Y0;

  /* ─── Positioned dots, painted smallest-first so big chances sit on top ─── */
  const dots = useMemo(() => {
    const visibleIds = new Set(visible.map((e) => e.id));
    const rank = (k: Kind) => (k === "goal" || k === "own" ? 2 : k === "on" ? 1 : 0);
    return chrono
      .map((e) => {
        const shown = visibleIds.has(e.id);
        const isSel = e.id === selected?.id;
        let op = shown ? (e.kind === "off" ? 0.8 : 0.95) : 0.07;
        if (isSel) op = 1;
        const base = uniformSize ? UNIFORM_R : 6 + Math.sqrt(e.xg) * 20;
        return {
          e,
          shown,
          op,
          r: isSel ? base * 1.2 : base,
          cx: shotX(clampY(e.s.y)),
          cy: shotY(clampX(e.s.x)),
          ...dotPaint(e.kind, e.colour),
        };
      })
      .sort((a, b) => Number(a.shown) - Number(b.shown) || a.r - b.r || rank(a.e.kind) - rank(b.e.kind));
  }, [chrono, visible, selected, uniformSize]);

  const marked = selected ? dots.find((d) => d.e.id === selected.id) : undefined;

  /* ─── Picking: nearest visible dot to the pointer, measured on screen.
         getBoundingClientRect already includes PinchZoom's transform, so the
         same maths holds at any zoom. ─── */
  const pickAt = (clientX: number, clientY: number, maxPx: number): number | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const k = rect.width / PITCH_W;
    let best: number | null = null;
    let bestD = maxPx;
    for (const d of dots) {
      if (!d.shown) continue;
      const dist = Math.hypot(rect.left + d.cx * k - clientX, rect.top + (d.cy - VB_Y0) * k - clientY);
      if (dist < bestD) {
        bestD = dist;
        best = d.e.id;
      }
    }
    return best;
  };

  const pick = (id: number | null, from: "pitch" | "list" | "nav") => {
    if (id === null) return;
    pickSource.current = from;
    setSelectedId(id);
  };

  const step = (dir: 1 | -1) => {
    if (!visible.length) return;
    const next = selIdx < 0 ? (dir === 1 ? 0 : visible.length - 1) : selIdx + dir;
    if (next < 0 || next >= visible.length) return;
    pick(visible[next].id, "nav");
  };

  /* Keep the picked row in view inside the rail list (never the page). */
  useEffect(() => {
    if (pickSource.current === "list" || selected === null) return;
    const box = listRef.current;
    const row = box?.querySelector<HTMLElement>(`[data-shot="${selected.id}"]`);
    if (!box || !row || !box.clientHeight) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < box.scrollTop) box.scrollTo({ top: top - 4, behavior });
    else if (bottom > box.scrollTop + box.clientHeight)
      box.scrollTo({ top: bottom - box.clientHeight + 4, behavior });
  }, [selected]);

  const gkFor = (s: MatchShot) => {
    const opponent = s.side === "h" ? awayTeam : homeTeam;
    return lineups?.find((p) => p.team === opponent && p.position_ws === "GK" && p.is_starter)?.player_name ?? null;
  };

  const fromBsd = shots.length > 0 && shots.every((s) => s.source === "bsd");
  const summary = `Shot map. ${homeTeam}: ${totals.h.shots} shots, ${totals.h.xg.toFixed(2)} xG. ${awayTeam}: ${totals.a.shots} shots, ${totals.a.xg.toFixed(2)} xG. Arrow keys step through the shots.`;

  return (
    <div
      className="@container relative overflow-hidden rounded-[var(--radius-card)] pb-14"
      style={{
        background: ink(0.018),
        border: `1px solid ${ink(0.05)}`,
        boxShadow: `inset 0 1px 0 ${ink(0.05)}`,
      }}
      // Arrow keys step from anywhere in the card; Escape lets go.
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") step(1);
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") step(-1);
        else if (e.key === "Escape") setSelectedId(null);
        else return;
        e.preventDefault();
      }}
    >
      {/* ── Title + size key ── */}
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <p className="text-eyebrow text-text-primary/35">Shot Map</p>
      </div>

      {/* ── Team blocks: the headline numbers, and the team filter ── */}
      <div className="grid grid-cols-2 gap-2 px-4 pt-3">
        {(["h", "a"] as Side[]).map((side) => (
          <TeamBlock
            key={side}
            side={side}
            name={side === "h" ? homeTeam : awayTeam}
            colour={side === "h" ? homeColour : awayColour}
            totals={totals[side]}
            state={team === "all" ? "idle" : team === side ? "on" : "off"}
            onToggle={() => setTeam(team === side ? "all" : side)}
          />
        ))}
      </div>

      <div className="px-4 pt-3 @2xl:grid @2xl:grid-cols-[minmax(0,1fr)_300px] @2xl:gap-4">
        {/* ── Pitch + legend ── */}
        <div className="min-w-0">
          <PinchZoom
            className="relative overflow-hidden rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.025] dark:bg-black/30"
            style={{ aspectRatio: `${PITCH_W} / ${vbH}` }}
          >
            <svg
              ref={svgRef}
              viewBox={`0 ${VB_Y0} ${PITCH_W} ${vbH}`}
              className="absolute inset-0 block h-full w-full select-none rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-primary/30"
              role="img"
              tabIndex={0}
              aria-label={summary}
              onPointerMove={(e) => {
                if (e.pointerType === "mouse") pick(pickAt(e.clientX, e.clientY, HOVER_PX), "pitch");
              }}
              onClick={(e) => {
                const id = pickAt(e.clientX, e.clientY, TAP_PX);
                // A tap on open grass lets go of the current shot.
                if (id === null) setSelectedId(null);
                else pick(id, "pitch");
              }}
            >
              <PitchMarkings depth={depth} />

              {dots.map((d) => (
                <g key={d.e.id} style={{ opacity: d.op }} className="transition-opacity duration-200 motion-reduce:transition-none">
                  <circle
                    cx={d.cx}
                    cy={d.cy}
                    r={d.r}
                    strokeWidth={d.e.kind === "goal" || d.e.kind === "own" ? 2 : 1.75}
                    className="transition-[r] duration-200 motion-reduce:transition-none"
                    style={{
                      ...UNZOOM,
                      // `r` through style too, or the selection growth can't animate.
                      ...({ r: d.r } as CSSProperties),
                      fill: d.fill,
                      stroke: d.stroke,
                      cursor: d.shown ? "pointer" : "default",
                    }}
                  />
                  {d.e.kind === "own" && <OwnGoalCross cx={d.cx} cy={d.cy} r={d.r} />}
                </g>
              ))}

              {/* Dashed ring marking the shot the reader describes, so the
                  panel and the pitch are unambiguously about the same
                  attempt. Non-interactive so it never blocks a neighbour. */}
              {marked && (
                <circle
                  cx={marked.cx}
                  cy={marked.cy}
                  r={marked.r + 8}
                  fill="none"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  pointerEvents="none"
                  style={{ ...UNZOOM, stroke: ink(0.75) }}
                />
              )}
            </svg>
          </PinchZoom>

          <div className="@container/legend -ml-2 flex flex-wrap items-center gap-x-0.5 gap-y-1 pt-2">
            {legend.map((l) => {
              const on = activeKind === l.k;
              return (
                <button
                  key={l.k}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPinnedKind(on ? null : l.k)}
                  className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-1.5 outline-none transition-colors duration-200 hover:bg-text-primary/[0.04] focus-visible:ring-2 focus-visible:ring-text-primary/30 @md/legend:px-2.5"
                  style={{
                    background: on ? ink(0.08) : undefined,
                    border: `1px solid ${on ? ink(0.16) : "transparent"}`,
                  }}
                >
                  {/* Split glyph: the fill rule in BOTH team colours, so the
                      key can never be mistaken for one team's dots. */}
                  <Glyph kind={l.k} colours={l.k === "own" ? [OWN_GOAL_COL] : [homeColour, awayColour]} />
                  <span
                    className="text-eyebrow"
                    style={{ color: on ? ink(0.85) : ink(0.55) }}
                  >
                    {LEGEND_LABEL[l.k]}
                  </span>
                  <span className="text-stat-xs" style={{ color: ink(0.7) }}>
                    {l.n}
                  </span>
                </button>
              );
            })}
            {team !== "all" && (
              <button
                type="button"
                onClick={() => setTeam("all")}
                className="ml-1 flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 outline-none focus-visible:ring-2 focus-visible:ring-text-primary/30"
                style={{
                  background: tint(team === "h" ? homeColour : awayColour, 10),
                  border: `1px solid ${tint(team === "h" ? homeColour : awayColour, 30)}`,
                }}
              >
                <span className="whitespace-nowrap text-label-small text-text-primary/90">Both teams</span>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-text-primary/60" aria-hidden>
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
            {/* Dot-size toggle shares the legend's line. On a narrow row its
                label goes screen-reader-only and the sample dots carry it. */}
            <div className="ml-auto">
              <XgSizeKey
                model={{ uniformSize, setUniformSize }}
                labelClassName="sr-only @md/legend:not-sr-only"
              />
            </div>
          </div>
          {/* BSD and Understat use different xG models, so a match drawn from
              BSD says so: its xG would read differently from Understat's. */}
          {fromBsd && (
            <p className="mt-2 text-body-small text-text-primary/55">
              Shots and xG from BSD for this match.
            </p>
          )}
        </div>

        {/* ── Rail: reader (+ the full list once there is room for it) ── */}
        <div className="mt-3 @2xl:relative @2xl:mt-0 @2xl:min-h-[380px]">
          <div className="flex flex-col gap-3 @2xl:absolute @2xl:inset-0">
            <ShotDetails
              entry={selected}
              gk={selected ? gkFor(selected.s) : null}
              position={selIdx}
              count={visible.length}
              onStep={step}
            />

            <div className="hidden min-h-0 flex-1 flex-col gap-1 @2xl:flex">
              <div className="flex items-baseline justify-between px-2">
                <span className="text-eyebrow text-text-primary/50">
                  Every shot
                </span>
                <span className="text-stat-xs text-text-primary/50">xG</span>
              </div>
              <div
                ref={listRef}
                className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]"
              >
                {visible.map((e) => {
                  const on = e.id === selected?.id;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      data-shot={e.id}
                      aria-pressed={on}
                      onMouseEnter={() => pick(e.id, "list")}
                      onFocus={() => pick(e.id, "list")}
                      onClick={() => pick(e.id, "list")}
                      className="grid w-full cursor-pointer grid-cols-[30px_12px_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2 py-[7px] text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-primary/30"
                      style={{ background: on ? ink(0.06) : "transparent" }}
                    >
                      <span className="text-stat-xs text-text-primary/55">{e.s.minute}&apos;</span>
                      <Glyph kind={e.kind} colours={[e.kind === "own" ? OWN_GOAL_COL : e.colour]} />
                      <span
                        className="truncate text-label-small"
                        style={{ color: on ? ink(0.95) : ink(0.75) }}
                      >
                        {e.s.player_name || "Unknown player"}
                        <span className="sr-only">
                          , {e.team}, {outcomeText(e)}
                        </span>
                      </span>
                      <span
                        className="text-stat-xs"
                        style={{ color: e.kind === "goal" ? ink(0.9) : ink(0.6) }}
                      >
                        {e.xg.toFixed(2)}
                      </span>
                    </button>
                  );
                })}
                {visible.length === 0 && (
                  <p className="px-2 py-3 text-body-small text-text-primary/55">No shots in this selection.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Pitch markings — the profile's geometry, themed for light + dark ─── */
function PitchMarkings({ depth }: { depth: number }) {
  const line = (a: number): CSSProperties => ({ fill: "none", stroke: ink(a) });
  return (
    <g pointerEvents="none">
      <rect x={GOAL_X} y={-GOAL_DEPTH} width={GOAL_W} height={GOAL_DEPTH} strokeWidth={2.5} style={line(0.28)} />
      <line x1={0} y1={0} x2={PITCH_W} y2={0} strokeWidth={1.5} style={line(0.18)} />
      <line x1={2} y1={0} x2={2} y2={depth} style={line(0.1)} />
      <line x1={PITCH_W - 2} y1={0} x2={PITCH_W - 2} y2={depth} style={line(0.1)} />
      <rect x={PA_X} y={0} width={PA_W} height={PA_D} style={line(0.14)} />
      <rect x={SY_X} y={0} width={SY_W} height={SY_D} style={line(0.14)} />
      <circle cx={PITCH_W / 2} cy={PEN_SPOT} r={3} style={{ fill: ink(0.2) }} />
      <path
        d={`M ${PITCH_W / 2 - ARC_R * 0.8} ${PA_D} A ${ARC_R} ${ARC_R} 0 0 0 ${PITCH_W / 2 + ARC_R * 0.8} ${PA_D}`}
        style={line(0.14)}
      />
      {depth >= MAX_DEPTH - 1 && (
        <line x1={0} y1={MAX_DEPTH - 1} x2={PITCH_W} y2={MAX_DEPTH - 1} style={line(0.14)} />
      )}
    </g>
  );
}

/** The × inside an own-goal dot — shape, not just colour, so a red team's
 *  goal and an own goal can't be confused. */
function OwnGoalCross({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const k = r * 0.45;
  return (
    <path
      d={`M ${cx - k} ${cy - k} L ${cx + k} ${cy + k} M ${cx + k} ${cy - k} L ${cx - k} ${cy + k}`}
      strokeWidth={2}
      strokeLinecap="round"
      pointerEvents="none"
      style={{ ...UNZOOM, fill: "none", stroke: "#fff" }}
    />
  );
}

/* ─── Team block: headline numbers that double as the team filter ─── */
function TeamBlock({
  side,
  name,
  colour,
  totals,
  state,
  onToggle,
}: {
  side: Side;
  name: string;
  colour: string;
  totals: { shots: number; onTarget: number; xg: number };
  state: "idle" | "on" | "off";
  onToggle: () => void;
}) {
  const away = side === "a";
  const on = state === "on";
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={`flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-[10px] px-3 py-2.5 outline-none transition-[background-color,border-color,opacity] duration-200 focus-visible:ring-2 focus-visible:ring-text-primary/30 ${on ? "" : "bg-text-primary/[0.015] hover:bg-text-primary/[0.045]"} ${away ? "items-end text-right" : "items-start text-left"}`}
      style={{
        background: on ? tint(colour, 9) : undefined,
        border: `1px solid ${on ? tint(colour, 45) : ink(0.06)}`,
        opacity: state === "off" ? 0.5 : 1,
      }}
    >
      <span className={`flex w-full min-w-0 items-center gap-2 ${away ? "flex-row-reverse" : ""}`}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colour }} />
        <span className="truncate text-label-medium text-text-primary/90">{name}</span>
        {on && (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-text-primary/70" aria-hidden>
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
      <span className="flex items-baseline gap-1.5">
        <span className="text-stat-medium text-text-primary/90">
          {totals.xg.toFixed(2)}
        </span>
        <span className="text-body-small text-text-primary/60">xG</span>
      </span>
      <span className="text-stat-xs text-text-primary/60">
        {totals.shots} {totals.shots === 1 ? "shot" : "shots"} · {totals.onTarget} on target
      </span>
      <span className="sr-only">{on ? ", showing only this team" : ", show only this team's shots"}</span>
    </button>
  );
}
