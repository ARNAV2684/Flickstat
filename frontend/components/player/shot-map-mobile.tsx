"use client";

import { ScrollFade } from "@/components/ui/scroll-fade";
import {
  ClearMatch,
  FilterPills,
  MatchChips,
  OutcomeLegend,
  SeasonSelect,
  ShotPitch,
  ShotReader,
  XgSizeKey,
  ZoneRows,
} from "./shot-map-parts";
import { useShotMapModel, type ShotMapModelInput } from "./use-shot-map-model";

/**
 * Shot map — mobile card (design 4a, "same card, stacked").
 *
 * The desktop rail becomes a docked panel under the pitch, selection is by
 * tap rather than hover, and the filter / fixture rows each scroll
 * horizontally so nothing wraps into a wall of chips.
 *
 * Separate component from shot-map-desktop.tsx by design: the two share every
 * number through useShotMapModel, but their layouts have almost nothing in
 * common and expressing both in one tree made each harder to read.
 */
export function ShotMapMobile(props: ShotMapModelInput & { playerName: string }) {
  const model = useShotMapModel(props);
  const { accent, meta, summary, list, selected, setSelected, selectedMatch, matchOptions } = model;

  if (props.shots.length === 0) return null;

  return (
    <div
      className="rounded-[var(--radius-card)] overflow-hidden relative pb-12"
      style={{
        background: "rgba(var(--fs-ink-rgb),0.018)",
        border: "1px solid rgba(var(--fs-ink-rgb),0.05)",
        boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.05)",
      }}
    >
      {/* ── Header ── */}
      <div
        className="px-3.5 py-3 flex items-center gap-2.5"
        style={{ borderBottom: "1px solid rgba(var(--fs-ink-rgb),0.05)" }}
      >
        <div className="flex flex-col gap-0.5 min-w-0">
          <span
            className="text-[14px] font-extrabold leading-none truncate"
            style={{ color: "rgba(var(--fs-ink-rgb),0.92)" }}
          >
            {props.playerName}
          </span>
          <span className="text-[12px] truncate" style={{ color: "rgba(var(--fs-ink-rgb),0.35)" }}>
            Shot map · {meta}
          </span>
        </div>
      </div>

      {/* ── Season, headline return, supporting stats ── */}
      <div
        className="px-3.5 py-3 flex flex-col gap-2.5"
        style={{ borderBottom: "1px solid rgba(var(--fs-ink-rgb),0.05)" }}
      >
        <SeasonSelect model={model} id="shot-map-season-mobile" />

        <div
          className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
          style={{ background: `${accent}12`, border: `1px solid ${accent}38` }}
        >
          <span
            className="font-mono font-black text-[26px] leading-none tabular-nums"
            style={{ color: accent }}
          >
            {summary.goals}
          </span>
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[12px]" style={{ color: "rgba(var(--fs-ink-rgb),0.45)" }}>
              {summary.goalWord}
            </span>
            <span
              className="font-mono font-extrabold text-[14px] tabular-nums"
              style={{ color: "rgba(var(--fs-ink-rgb),0.9)" }}
            >
              {summary.totalXg.toFixed(1)} xG
            </span>
          </div>
          <div className="flex-1" />
          <span
            className="font-mono font-extrabold text-[14px] tabular-nums px-2.5 py-1.5 rounded-lg shrink-0"
            style={{ background: "rgba(0,0,0,0.3)", color: summary.diffColour }}
          >
            {summary.diffLabel}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {summary.headStats.map((h) => (
            <div
              key={h.k}
              className="flex flex-col items-center gap-1 py-2 px-1 rounded-[10px]"
              style={{
                background: "rgba(var(--fs-ink-rgb),0.018)",
                border: "1px solid rgba(var(--fs-ink-rgb),0.04)",
              }}
            >
              <span
                className="font-mono font-black text-[15px] leading-none tabular-nums"
                style={{ color: "rgba(var(--fs-ink-rgb),0.86)" }}
              >
                {h.v}
              </span>
              <span
                className="font-mono text-[10px] uppercase tracking-[0.06em] whitespace-nowrap"
                style={{ color: "rgba(var(--fs-ink-rgb),0.3)" }}
              >
                {h.k}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Pitch + legend ── */}
      <div className="px-3.5 pt-3 pb-2.5">
        <ShotPitch model={model} onPick={setSelected} />

        <div className="flex items-center gap-2 pt-2.5 flex-wrap">
          <OutcomeLegend model={model} chip />
        </div>

        <div className="pt-2.5">
          <XgSizeKey model={model} />
        </div>
      </div>

      {/* ── Docked reader ── */}
      <div className="px-3.5 pb-3">
        <ShotReader
          shot={selected}
          accent={accent}
          emptyTitle="Tap a shot"
          match={model.matchForShot(selected)}
          neutralVenue={model.neutralVenue}
        />
      </div>

      {/* ── Filters ── */}
      <ScrollFade className="px-3.5 pb-3 mb-0 flex gap-1.5 overflow-x-auto hide-scrollbar">
        <FilterPills model={model} />
      </ScrollFade>

      {/* ── Fixtures ── */}
      {matchOptions.length > 1 && (
        <div className="pb-3 flex flex-col gap-2">
          <div className="px-3.5 flex items-center gap-2">
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-[0.16em]"
              style={{ color: "rgba(var(--fs-ink-rgb),0.25)" }}
            >
              Tap to view a single match
            </span>
            <div className="flex-1" />
            {selectedMatch && <ClearMatch model={model} />}
          </div>
          <ScrollFade className="px-3.5 flex gap-1.5 overflow-x-auto hide-scrollbar pb-0.5 mb-0">
            <MatchChips model={model} />
          </ScrollFade>
        </div>
      )}

      {list.length === 0 && (
        <p className="px-3.5 pb-3 text-[12px]" style={{ color: "rgba(var(--fs-ink-rgb),0.35)" }}>
          No shots in this selection.
        </p>
      )}

      {/* ── Shot zones ── */}
      <div
        className="px-3.5 pt-3 pb-3.5 flex flex-col gap-1.5"
        style={{ borderTop: "1px solid rgba(var(--fs-ink-rgb),0.05)" }}
      >
        <span
          className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]"
          style={{ color: "rgba(var(--fs-ink-rgb),0.3)" }}
        >
          Shot zones
        </span>
        <ZoneRows model={model} />
      </div>

      <div
        className="h-0.5"
        style={{ background: `linear-gradient(90deg,transparent,${accent}59,transparent)` }}
      />
    </div>
  );
}
