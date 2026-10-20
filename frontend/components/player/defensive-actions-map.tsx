"use client";

import { ScrollFade } from "@/components/ui/scroll-fade";
import type { DefensiveAction } from "@/types/player";
import type { TeamBadge } from "./match-filter-strip";
import {
  ActionDetail,
  ActionSymbol,
  DefensivePitch,
  KeyRings,
  MatchChips,
  ThirdsBar,
} from "./defensive-map-parts";
import { LOST, WON, useDefensiveMapModel } from "./use-defensive-map-model";

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;
const rule = `1px solid ${ink(0.05)}`;

interface DefensiveActionsMapProps {
  actions: DefensiveAction[];
  playerName: string;
  teamName: string | null;
  teams?: TeamBadge[];
  /** No-match-selected subtitle (default EPL). WC passes "World Cup 2026". */
  competitionLabel?: string;
  /** Hide the home/away icon — WC fixtures are neutral single-legs. */
  neutralVenue?: boolean;
}

/**
 * Defensive actions — every tackle, interception, recovery, aerial and
 * clearance on a full pitch, one symbol per action type, filled when won and
 * outlined when lost.
 *
 * One card for both breakpoints: on lg+ the symbol key / detail sits in a
 * right rail beside the pitch, below that it stacks under it. Counts are taken
 * from the events themselves, so the tiles, rings and pitch always agree.
 */
export function DefensiveActionsMap(props: DefensiveActionsMapProps) {
  const model = useDefensiveMapModel(props);
  const { meta, tiles, outcomes, setType, setOut, matchOptions, selected, list } = model;

  if (props.actions.length === 0) return null;

  return (
    <div>
      <h2 className="text-text-muted text-[12px] uppercase tracking-widest font-semibold mb-3">
        Defensive Actions Map
      </h2>

      <div
        // pb-12 reserves the bottom strip for Shareable's share button
        // (right) and the capture-only watermark (left).
        className="rounded-[var(--radius-card)] overflow-hidden relative pb-12"
        style={{
          background: ink(0.018),
          border: `1px solid ${ink(0.04)}`,
          boxShadow: `inset 0 1px 0 ${ink(0.05)}`,
        }}
      >
        {/* ── Header ── */}
        <div className="px-[18px] pt-[18px] pb-3.5 flex flex-col gap-[5px]" style={{ borderBottom: rule }}>
          <span className="text-[18px] font-extrabold leading-tight truncate" style={{ color: ink(0.92) }}>
            {props.playerName}
          </span>
          <span className="text-[11px] leading-none truncate" style={{ color: ink(0.35) }}>
            {meta}
          </span>
        </div>

        {/* ── Type tiles: count + win rate; pick one to isolate it ── */}
        {/* The divider lives on this wrapper, not the scroller: the scroller's
            edge fade is a mask, and on the same element it would fade the
            ends of the rule too. */}
        <div style={{ borderBottom: rule }}>
        <ScrollFade className="px-[18px] py-3 my-0 grid grid-flow-col auto-cols-[112px] gap-2 overflow-x-auto hide-scrollbar lg:grid-flow-row lg:auto-cols-auto lg:grid-cols-[repeat(auto-fit,minmax(128px,1fr))]">
          {tiles.map((t) => {
            const dim = model.type !== "all" && !t.on;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setType(t.id)}
                className="flex flex-col gap-2 px-3 py-2.5 rounded-[10px] text-left cursor-pointer transition-all duration-300 hover:border-[rgba(var(--fs-ink-rgb),0.15)]"
                style={{
                  background: t.on ? ink(0.07) : ink(0.015),
                  border: `1px solid ${t.on ? (t.col ? `${t.col}80` : ink(0.22)) : ink(0.05)}`,
                  boxShadow: t.on && t.col ? `0 0 20px ${t.col}22` : "none",
                  opacity: dim ? 0.55 : 1,
                }}
              >
                <div className="flex items-center gap-[7px] min-w-0">
                  <ActionSymbol
                    path={t.path}
                    rot={t.rot}
                    size={14}
                    fill={t.col ?? ink(0.8)}
                    stroke="rgba(0,0,0,0.4)"
                    strokeWidth={0.8}
                  />
                  <span
                    className="font-mono text-[8.5px] tracking-[0.07em] uppercase whitespace-nowrap truncate"
                    style={{ color: t.on ? ink(0.75) : ink(0.4) }}
                  >
                    {t.label}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span
                    className="font-mono font-black text-[22px] leading-none tabular-nums"
                    style={{ color: t.on ? ink(1) : ink(0.85) }}
                  >
                    {t.n}
                  </span>
                  <span className="font-mono text-[9.5px]" style={{ color: ink(0.35) }}>
                    {t.rate}
                  </span>
                </div>
              </button>
            );
          })}
        </ScrollFade>
        </div>

        {/* ── Outcome switch + fixtures ── */}
        <div className="px-[18px] py-3 flex flex-wrap lg:flex-nowrap items-center gap-2" style={{ borderBottom: rule }}>
          <div
            className="shrink-0 flex p-1 rounded-xl"
            style={{
              background: "rgba(0,0,0,0.35)",
              border: `1px solid ${ink(0.08)}`,
              boxShadow: `inset 0 1px 0 ${ink(0.04)}`,
            }}
          >
            {outcomes.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setOut(o.id)}
                className="flex items-center gap-[7px] px-3.5 py-2 rounded-[9px] cursor-pointer transition-all duration-300"
                style={{
                  background: o.on ? ink(0.1) : "transparent",
                  border: `1px solid ${o.on ? ink(0.14) : "transparent"}`,
                  boxShadow: o.on ? `0 2px 10px rgba(0,0,0,0.35), inset 0 1px 0 ${ink(0.08)}` : "none",
                }}
              >
                {o.id === "won" && <span className="w-[9px] h-[9px] rounded-full" style={{ background: WON }} />}
                {o.id === "lost" && (
                  <span className="w-[9px] h-[9px] rounded-full box-border" style={{ border: `1.5px solid ${LOST}` }} />
                )}
                {/* Baseline-aligned pair; the dot stays centred on the pill. */}
                <span className="flex items-baseline gap-[7px]">
                  <span className="text-[12px] font-bold leading-none" style={{ color: o.on ? ink(1) : ink(0.45) }}>
                    {o.label}
                  </span>
                  <span
                    className="font-mono font-extrabold text-[10px] leading-none tabular-nums"
                    style={{ color: o.on ? ink(0.75) : ink(0.3) }}
                  >
                    {o.n}
                  </span>
                </span>
              </button>
            ))}
          </div>

          {matchOptions.length > 1 && (
            <>
              <div className="hidden lg:block flex-1 min-w-0" />
              <ScrollFade className="basis-full lg:basis-auto lg:shrink min-w-0 flex gap-[5px] overflow-x-auto hide-scrollbar">
                <MatchChips model={model} />
              </ScrollFade>
            </>
          )}
        </div>

        {/* ── Pitch + rail ── */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="p-3 pb-2.5 lg:pl-3.5 lg:pr-2.5 lg:py-3.5 flex flex-col gap-2.5 min-w-0">
            <DefensivePitch model={model} />

            <div className="flex items-center gap-3.5 px-1 flex-wrap text-[10.5px] font-medium leading-none">
              <div className="flex items-center gap-1.5">
                <ActionSymbol path="M0,-7L7,0L0,7L-7,0Z" rot="" size={12} fill={ink(0.8)} />
                <span style={{ color: ink(0.5) }}>Filled = won</span>
              </div>
              <div className="flex items-center gap-1.5">
                <ActionSymbol path="M0,-6L6,0L0,6L-6,0Z" rot="" size={12} fill="none" stroke={ink(0.7)} strokeWidth={1.6} />
                <span style={{ color: ink(0.5) }}>Outline = lost</span>
              </div>
              <span className="lg:hidden" style={{ color: ink(0.35) }}>
                Tap a symbol for details
              </span>
              <span className="hidden lg:inline" style={{ color: ink(0.35) }}>
                Shape = action type · click any symbol for details
              </span>
              <div className="flex-1" />
              <span className="font-mono text-[12px] tracking-[0.12em] uppercase" style={{ color: ink(0.25) }}>
                Attack ▸
              </span>
            </div>

            {list.length === 0 && (
              <span className="px-1 text-[12px]" style={{ color: ink(0.35) }}>
                No actions in this selection
              </span>
            )}
          </div>

          <div
            className="px-4 py-3.5 flex flex-col gap-3.5 min-w-0 border-t lg:border-t-0 lg:border-l"
            style={{ borderColor: ink(0.05) }}
          >
            {selected ? (
              <ActionDetail model={model} action={selected} />
            ) : (
              <>
                <span className="font-mono text-[9.5px] tracking-[0.2em] uppercase" style={{ color: ink(0.3) }}>
                  Symbol key · win rate
                </span>
                <KeyRings model={model} />
                <ThirdsBar model={model} />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
