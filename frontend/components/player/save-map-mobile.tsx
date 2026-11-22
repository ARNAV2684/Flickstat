"use client";

import { ScrollFade } from "@/components/ui/scroll-fade";
import { ClearMatch, MatchChips, SeasonSelect, XgSizeKey } from "./shot-map-parts";
import {
  SaveFilterPills,
  SaveOutcomeLegend,
  SavePitch,
  SaveReader,
  SaveZoneRows,
} from "./save-map-parts";
import { useSaveMapModel, type SaveMapModelInput } from "./use-save-map-model";

/**
 * Goalkeeper save map — mobile card. Same layout as ShotMapMobile (design
 * 4a): the desktop rail becomes a docked reader under the pitch, selection is
 * by tap, and the filter / fixture rows scroll sideways instead of wrapping.
 */
export function SaveMapMobile(props: SaveMapModelInput & { playerName: string }) {
  const model = useSaveMapModel(props);
  const { accent, meta, summary, list, selected, setSelected, selectedMatch, matchOptions } = model;

  if (props.shotsFaced.length === 0) return null;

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
            Save map · {meta}
          </span>
        </div>
      </div>

      {/* ── Season, headline return, supporting stats ── */}
      <div
        className="px-3.5 py-3 flex flex-col gap-2.5"
        style={{ borderBottom: "1px solid rgba(var(--fs-ink-rgb),0.05)" }}
      >
        <SeasonSelect model={model} id="save-map-season-mobile" />

        <div
          className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
          style={{ background: `${accent}12`, border: `1px solid ${accent}38` }}
          title={summary.preventedTitle}
        >
          <span
            className="font-mono font-black text-[26px] leading-none tabular-nums"
            style={{ color: accent }}
          >
            {summary.saves}
          </span>
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[12px]" style={{ color: "rgba(var(--fs-ink-rgb),0.45)" }}>
              {summary.saveWord} {summary.faced} on target
            </span>
            <span
              className="font-mono font-extrabold text-[14px] tabular-nums"
              style={{ color: "rgba(var(--fs-ink-rgb),0.9)" }}
            >
              {summary.savePct}% saved
            </span>
          </div>
          <div className="flex-1" />
          <span
            className="flex flex-col items-end gap-0.5 px-2.5 py-1.5 rounded-lg shrink-0"
            style={{ background: "rgba(0,0,0,0.3)" }}
          >
            <span
              className="font-mono font-extrabold text-[14px] leading-none tabular-nums"
              style={{ color: summary.preventedColour }}
            >
              {summary.preventedLabel}
            </span>
            <span
              className="font-mono text-[10px] uppercase tracking-[0.06em] whitespace-nowrap"
              style={{ color: "rgba(var(--fs-ink-rgb),0.35)" }}
            >
              vs {summary.preventedBase}
            </span>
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
        <SavePitch model={model} onPick={setSelected} />

        <div className="flex items-center gap-2 pt-2.5 flex-wrap">
          <SaveOutcomeLegend model={model} chip />
        </div>

        <div className="pt-2.5">
          <XgSizeKey model={model} />
        </div>
      </div>

      {/* ── Docked reader ── */}
      <div className="px-3.5 pb-3">
        <SaveReader
          shot={selected}
          accent={accent}
          emptyTitle="Tap a shot"
          match={model.matchForShot(selected)}
          neutralVenue={model.neutralVenue}
        />
      </div>

      {/* ── Filters ── */}
      <ScrollFade className="px-3.5 pb-3 mb-0 flex gap-1.5 overflow-x-auto hide-scrollbar">
        <SaveFilterPills model={model} />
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
          No shots faced in this selection.
        </p>
      )}

      {/* ── Zones ── */}
      <div
        className="px-3.5 pt-3 pb-3.5 flex flex-col gap-1.5"
        style={{ borderTop: "1px solid rgba(var(--fs-ink-rgb),0.05)" }}
      >
        <span
          className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]"
          style={{ color: "rgba(var(--fs-ink-rgb),0.3)" }}
        >
          Shots faced by zone · saved/faced
        </span>
        <SaveZoneRows model={model} />
      </div>

      <div
        className="h-0.5"
        style={{ background: `linear-gradient(90deg,transparent,${accent}59,transparent)` }}
      />
    </div>
  );
}
