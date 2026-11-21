"use client";

import Link from "next/link";
import type { ShotFaced } from "@/types/player";
import { classifyZone, SITUATION_LABELS, BODY_LABELS } from "@/lib/utils/shot-map";
import { shotX, shotY } from "@/lib/utils/shot-map-view";
import type { MatchOption } from "./match-filter-strip";
import { PitchLines, pitchViewBox } from "./shot-map-parts";
import {
  GOOD_COL,
  SAVE_FILTERS,
  saveFill,
  saveOutcomeOf,
  saveStroke,
  type SaveMapModel,
} from "./use-save-map-model";

/**
 * Pieces of the goalkeeper save map. Each one is the save-map twin of its
 * namesake in shot-map-parts.tsx: same markup and styling, retyped for the
 * shots a keeper faced. Season, match chips, Clear and the dot-size key are
 * reused from shot-map-parts directly.
 */

/* ─── Pitch: where every on-target shot he faced was taken from ─── */
export function SavePitch({
  model,
  onPick,
}: {
  model: SaveMapModel;
  onPick: (s: ShotFaced) => void;
}) {
  const { depth, accent, zoneRects, paintedDots, selected } = model;
  const marked = selected ? paintedDots.find((d) => d.s === selected) : undefined;

  return (
    <svg viewBox={pitchViewBox(depth)} className="w-full block rounded-[10px] bg-greys-950">
      <PitchLines depth={depth} />

      {zoneRects?.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          fill={`${accent}17`}
          stroke={`${accent}66`}
          strokeWidth={1.5}
        />
      ))}

      {paintedDots.map((d) => (
        <circle
          key={d.i}
          cx={shotX(d.s.y)}
          cy={shotY(d.s.x)}
          r={d.r}
          fill={d.fill}
          stroke={d.stroke}
          strokeWidth={1.5}
          opacity={d.op}
          style={{ cursor: "pointer", transition: "opacity 250ms ease" }}
          onMouseEnter={() => onPick(d.s)}
          onClick={() => onPick(d.s)}
        />
      ))}

      {marked && (
        <circle
          cx={shotX(marked.s.y)}
          cy={shotY(marked.s.x)}
          r={marked.r + 7}
          fill="none"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth={1.6}
          strokeDasharray="4 3"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}

/* ─── Docked reader: outcome, shooter, fixture, chance quality ─── */
export function SaveReader({
  shot,
  accent,
  emptyTitle,
  match,
  neutralVenue = false,
}: {
  shot: ShotFaced | null;
  accent: string;
  emptyTitle: string;
  match?: MatchOption | null;
  neutralVenue?: boolean;
}) {
  const base = "rounded-[10px] px-3.5 py-3 flex flex-col gap-2.5";

  if (!shot) {
    return (
      <div
        className={base}
        style={{
          minHeight: 150,
          border: "1px solid rgba(var(--fs-ink-rgb),0.05)",
          background: "rgba(var(--fs-ink-rgb),0.012)",
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{
              background: "rgba(var(--fs-ink-rgb),0.1)",
              border: "1.5px solid rgba(var(--fs-ink-rgb),0.2)",
            }}
          />
          <span className="text-[13px] font-extrabold" style={{ color: "rgba(var(--fs-ink-rgb),0.9)" }}>
            {emptyTitle}
          </span>
        </div>
        <span className="text-[12px]" style={{ color: "rgba(var(--fs-ink-rgb),0.4)" }}>
          See who shot, from where, and how big the chance was.
        </span>
      </div>
    );
  }

  const o = saveOutcomeOf(shot);
  const saved = o === "saved";
  const rows: { k: string; v: string }[] = [{ k: "xG", v: shot.xg.toFixed(2) }];
  if (shot.xgot != null) rows.push({ k: "xGOT", v: shot.xgot.toFixed(2) });
  rows.push(
    { k: "Zone", v: classifyZone(shot.x, shot.y) },
    { k: "Situation", v: SITUATION_LABELS[shot.situation] ?? (shot.situation || "—") },
    { k: "Body part", v: BODY_LABELS[shot.shot_type] ?? (shot.shot_type || "—") },
  );

  const shooter = shot.shooter_name ?? "Unknown player";

  return (
    <div
      className={base}
      style={{
        minHeight: 150,
        border: `1px solid ${saved ? `${accent}4d` : "rgba(var(--fs-ink-rgb),0.07)"}`,
        background: saved ? `${accent}0d` : "rgba(var(--fs-ink-rgb),0.015)",
      }}
    >
      <div className="flex items-center gap-2">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ background: saveFill(o, accent), border: `1.5px solid ${saveStroke(o)}` }}
        />
        <span className="text-[13px] font-extrabold" style={{ color: "rgba(var(--fs-ink-rgb),0.9)" }}>
          {saved ? "Saved" : "Conceded"}
        </span>
        <div className="flex-1" />
        <span className="font-mono text-[11px] tabular-nums" style={{ color: "rgba(var(--fs-ink-rgb),0.35)" }}>
          {shot.minute}&apos;
        </span>
      </div>

      {/* Shooter + their side. The crest is the opponent's, which is always
          the shooter's team on a keeper's map. */}
      <div className="flex flex-col gap-1 min-w-0">
        <span
          className="font-mono text-[10px] uppercase tracking-[0.1em]"
          style={{ color: "rgba(var(--fs-ink-rgb),0.28)" }}
        >
          Shot by
        </span>
        <div className="flex items-center gap-2 min-w-0">
          {match?.badgeUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={match.badgeUrl}
              alt=""
              width={20}
              height={20}
              crossOrigin="anonymous"
              className="w-5 h-5 object-contain shrink-0"
            />
          )}
          {shot.shooter_href ? (
            <Link
              href={shot.shooter_href}
              className="text-[14px] font-bold truncate hover:underline underline-offset-2"
              style={{ color: "rgba(var(--fs-ink-rgb),0.92)" }}
            >
              {shooter}
            </Link>
          ) : (
            <span className="text-[14px] font-bold truncate" style={{ color: "rgba(var(--fs-ink-rgb),0.92)" }}>
              {shooter}
            </span>
          )}
        </div>
        <span className="text-[12px] truncate" style={{ color: "rgba(var(--fs-ink-rgb),0.4)" }}>
          {match
            ? `vs ${match.opponent}${neutralVenue ? "" : ` (${match.venue})`} · ${match.dateLabel}`
            : `${shot.home_team} v ${shot.away_team}`}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-[7px] pt-0.5">
        {rows.map((r) => (
          <div key={r.k} className="flex items-baseline justify-between gap-2">
            <span
              className="font-mono text-[10px] uppercase tracking-[0.1em]"
              style={{ color: "rgba(var(--fs-ink-rgb),0.28)" }}
            >
              {r.k}
            </span>
            <span
              className="text-[12px] font-semibold text-right truncate"
              style={{ color: "rgba(var(--fs-ink-rgb),0.8)" }}
            >
              {r.v}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── Zone rows: saved / faced per zone ─── */
export function SaveZoneRows({ model }: { model: SaveMapModel }) {
  const { zoneRows, activeZone, pinnedZone, setPinnedZone, setHoverZone, accent } = model;

  return (
    <>
      {zoneRows.map((z) => {
        const on = activeZone === z.zone;
        return (
          <button
            key={z.zone}
            type="button"
            className="grid items-center gap-2.5 px-2 py-1.5 rounded-lg cursor-pointer text-left w-full"
            style={{
              gridTemplateColumns: "1fr 62px 46px",
              background: on ? "rgba(var(--fs-ink-rgb),0.04)" : "transparent",
              transition: "background 250ms ease",
            }}
            onMouseEnter={() => setHoverZone(z.zone)}
            onMouseLeave={() => setHoverZone(null)}
            onClick={() => setPinnedZone(pinnedZone === z.zone ? null : z.zone)}
          >
            <span
              className="text-[12px] font-semibold truncate"
              style={{ color: on ? "rgba(var(--fs-ink-rgb),0.95)" : "rgba(var(--fs-ink-rgb),0.62)" }}
            >
              {z.zone}
            </span>
            <div className="h-1 rounded-full overflow-hidden" style={{ background: "rgba(var(--fs-ink-rgb),0.055)" }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${z.width}%`,
                  background: on ? accent : `${accent}73`,
                  transition: "width 500ms ease",
                }}
              />
            </div>
            <span
              className="font-mono text-[11px] text-right tabular-nums"
              style={{ color: "rgba(var(--fs-ink-rgb),0.5)" }}
            >
              <span style={{ color: z.saved > 0 ? GOOD_COL : "rgba(var(--fs-ink-rgb),0.28)" }}>{z.saved}</span>
              /{z.faced}
            </span>
          </button>
        );
      })}
    </>
  );
}

/* ─── Outcome legend — tappable toggles ─── */
export function SaveOutcomeLegend({ model, chip }: { model: SaveMapModel; chip: boolean }) {
  const { legend, pinnedOutcome, setPinnedOutcome } = model;

  return (
    <>
      {legend.map((l) => {
        const on = pinnedOutcome === l.key;
        return (
          <button
            key={l.key}
            type="button"
            onClick={() => setPinnedOutcome(on ? null : l.key)}
            className={`flex items-center gap-1.5 cursor-pointer rounded-full ${chip ? "px-2 py-1.5" : ""}`}
            style={{
              background: on && chip ? "rgba(var(--fs-ink-rgb),0.08)" : "transparent",
              border: chip ? `1px solid ${on ? "rgba(var(--fs-ink-rgb),0.16)" : "transparent"}` : "none",
              transition: "all 200ms ease",
            }}
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: l.fill, border: `1.5px solid ${l.stroke}` }}
            />
            <span className="flex items-baseline gap-1.5">
              <span
                className="font-mono text-[12px] uppercase tracking-[0.08em]"
                style={{ color: on ? "rgba(var(--fs-ink-rgb),0.8)" : "rgba(var(--fs-ink-rgb),0.4)" }}
              >
                {l.label}
              </span>
              <span
                className="font-mono font-extrabold text-[10px] tabular-nums"
                style={{ color: "rgba(var(--fs-ink-rgb),0.55)" }}
              >
                {l.n}
              </span>
            </span>
          </button>
        );
      })}
    </>
  );
}

/* ─── Filter pills ─── */
export function SaveFilterPills({ model }: { model: SaveMapModel }) {
  const { filter, setFilter, clearSelection, accent } = model;

  return (
    <>
      {SAVE_FILTERS.map((f) => {
        const on = filter === f;
        return (
          <button
            key={f}
            type="button"
            onClick={() => {
              setFilter(f);
              clearSelection();
            }}
            className="shrink-0 font-mono text-[12px] font-bold uppercase tracking-[0.12em] px-3 py-1.5 rounded-full cursor-pointer whitespace-nowrap"
            style={{
              color: on ? "rgba(var(--fs-ink-rgb),0.95)" : "rgba(var(--fs-ink-rgb),0.35)",
              background: on ? "rgba(var(--fs-ink-rgb),0.1)" : "transparent",
              border: `1px solid ${on ? accent : "rgba(var(--fs-ink-rgb),0.06)"}`,
              boxShadow: on ? `0 0 20px ${accent}22` : "none",
              transition: "all 300ms ease",
            }}
          >
            {f}
          </button>
        );
      })}
    </>
  );
}
