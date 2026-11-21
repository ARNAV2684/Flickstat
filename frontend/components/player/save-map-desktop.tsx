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
 * Goalkeeper save map — desktop card. Same layout as ShotMapDesktop (design
 * 3a): upright cropped pitch with dots at the shot's origin sized by xG, a
 * docked reader in the right rail (selection follows hover) so nothing covers
 * the pitch, and the filters + fixtures along the bottom.
 */
export function SaveMapDesktop(props: SaveMapModelInput & { playerName: string }) {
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
      {/* ── Header: identity, headline return, supporting stats ── */}
      <div
        className="px-[18px] pt-4 pb-3.5 flex items-end gap-5"
        style={{ borderBottom: "1px solid rgba(var(--fs-ink-rgb),0.05)" }}
      >
        <div className="flex flex-col gap-[3px] min-w-0">
          <span
            className="text-[17px] font-extrabold leading-tight truncate"
            style={{ color: "rgba(var(--fs-ink-rgb),0.92)" }}
          >
            {props.playerName}
          </span>
          <span className="text-[12px] truncate" style={{ color: "rgba(var(--fs-ink-rgb),0.35)" }}>
            Save map · {meta}
          </span>
        </div>

        <div className="flex-1" />

        <div
          className="flex items-baseline gap-2.5 px-3.5 py-2 rounded-[10px] shrink-0"
          style={{ background: `${accent}12`, border: `1px solid ${accent}38` }}
          title={summary.preventedTitle}
        >
          <span className="font-mono font-black text-[22px] leading-none tabular-nums" style={{ color: accent }}>
            {summary.saves}
          </span>
          <span className="text-[12px]" style={{ color: "rgba(var(--fs-ink-rgb),0.45)" }}>
            {summary.saveWord}
          </span>
          <span
            className="font-mono font-black text-[22px] leading-none tabular-nums"
            style={{ color: "rgba(var(--fs-ink-rgb),0.9)" }}
          >
            {summary.faced}
          </span>
          <span className="text-[12px]" style={{ color: "rgba(var(--fs-ink-rgb),0.45)" }}>
            on target · {summary.savePct}%
          </span>
          <span
            className="font-mono font-extrabold text-[12px] tabular-nums"
            style={{ color: summary.preventedColour }}
          >
            {summary.preventedLabel}
          </span>
          <span className="text-[12px]" style={{ color: "rgba(var(--fs-ink-rgb),0.45)" }}>
            vs {summary.preventedBase}
          </span>
        </div>

        <div className="flex gap-[18px] shrink-0">
          {summary.headStats.map((h) => (
            <div key={h.k} className="flex flex-col items-end gap-[3px]">
              <span
                className="font-mono font-black text-[19px] leading-none tabular-nums"
                style={{ color: "rgba(var(--fs-ink-rgb),0.85)" }}
              >
                {h.v}
              </span>
              <span
                className="font-mono text-[10px] uppercase tracking-[0.12em] whitespace-nowrap"
                style={{ color: "rgba(var(--fs-ink-rgb),0.3)" }}
              >
                {h.k}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Season ── */}
      {model.seasons.length > 1 && (
        <div
          className="px-[18px] py-2.5 flex items-center gap-3"
          style={{ borderBottom: "1px solid rgba(var(--fs-ink-rgb),0.05)" }}
        >
          <SeasonSelect model={model} id="save-map-season-desktop" />
        </div>
      )}

      {/* ── Pitch + docked rail ── */}
      <div className="grid" style={{ gridTemplateColumns: "1fr 372px" }}>
        <div className="pl-3.5 pr-1.5 py-3.5">
          <SavePitch model={model} onPick={setSelected} />

          <div className="flex items-center gap-4 pt-3 px-1 flex-wrap">
            <SaveOutcomeLegend model={model} chip={false} />
            <div className="flex-1" />
            <XgSizeKey model={model} />
          </div>
        </div>

        <div
          className="px-4 py-3.5 flex flex-col gap-3.5"
          style={{ borderLeft: "1px solid rgba(var(--fs-ink-rgb),0.05)" }}
        >
          <SaveReader
            shot={selected}
            accent={accent}
            emptyTitle="Hover a shot"
            match={model.matchForShot(selected)}
            neutralVenue={model.neutralVenue}
          />

          <div className="flex flex-col gap-2">
            <span
              className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]"
              style={{ color: "rgba(var(--fs-ink-rgb),0.3)" }}
            >
              Shots faced by zone · saved/faced
            </span>
            <SaveZoneRows model={model} />
          </div>
        </div>
      </div>

      {/* ── Filters + fixtures ── */}
      <div
        className="px-4 py-3 flex items-center gap-3"
        style={{ borderTop: "1px solid rgba(var(--fs-ink-rgb),0.05)" }}
      >
        <div className="flex gap-1.5 shrink-0">
          <SaveFilterPills model={model} />
        </div>

        {matchOptions.length > 1 && (
          <>
            <div className="w-px h-[22px] shrink-0" style={{ background: "rgba(var(--fs-ink-rgb),0.07)" }} />
            <ScrollFade className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto hide-scrollbar pb-0.5 mb-0">
              <MatchChips model={model} />
            </ScrollFade>
            {selectedMatch && <ClearMatch model={model} />}
          </>
        )}

        {list.length === 0 && (
          <span className="text-[12px] shrink-0" style={{ color: "rgba(var(--fs-ink-rgb),0.35)" }}>
            No shots faced in this selection
          </span>
        )}
      </div>
    </div>
  );
}
