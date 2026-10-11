"use client";

import { useMemo } from "react";
import {
  FAIL_COL,
  HORIZONTAL,
  KEY_COL,
  LAYER_CHIP_PRESS,
  layerChipStyle,
  flowArrows,
  passShapes,
  ringFor,
  withAlpha,
  zoneRects,
} from "./pass-map-geometry";
import {
  usePassMapModel,
  type PassMapCardProps,
  type ZoneOutcome,
} from "./use-pass-map-model";
import type { MatchSelection } from "./match-filter-strip";
import { VenueIcon } from "./venue-icon";
import { ScrollFade } from "@/components/ui/scroll-fade";

/* ═══════════════════════════════════════════════════════════
   PASS MAP — desktop card (design 1a)

   Flow first: the pitch is split into 24 zones and each gets ONE arrow —
   direction = where passes from there usually go, thickness = how many,
   opacity = how accurate. Individual passes only appear once you open a
   zone (or when the active layer is small enough to read raw).

   Selecting never covers the pitch: details land in the right rail.
   ═══════════════════════════════════════════════════════════ */

const outfit = { fontFamily: "var(--font-outfit)" };

export function PassMapDesktop(props: PassMapCardProps) {
  const m = usePassMapModel({ ...props, variant: "desktop" });
  const { accent } = m;
  const proj = HORIZONTAL;

  const rects = useMemo(
    () => zoneRects(m.stats24, proj, accent, m.zone, m.hoverZone),
    [m.stats24, proj, accent, m.zone, m.hoverZone],
  );
  const arrows = useMemo(
    () => (m.mode === "flow" ? flowArrows(m.stats24, proj) : []),
    [m.stats24, proj, m.mode],
  );
  const shapes = useMemo(
    () =>
      passShapes(
        m.shown,
        proj,
        accent,
        m.sel,
        false,
        !m.zonesOn && m.sel === null && m.shown.length > 60,
      ),
    [m.shown, proj, accent, m.sel, m.zonesOn],
  );
  const ring = useMemo(
    () => ringFor(m.selected, proj, accent),
    [m.selected, proj, accent],
  );

  const modeLabel = !m.zonesOn
    ? `All ${m.layer.length} passes · click one`
    : m.mode === "flow"
      ? `Flow · ${m.layer.length} passes in 24 zones · click a zone`
      : m.mode === "zone"
        ? `${m.zoneRows.length} passes from this zone · click one`
        : // Zones on, none open, and the layer is at or under RAW_LAYER_MAX:
          // the model drew each pass instead of the flow arrows. Say so, or the
          // card just looks different from match to match under the same toggle.
          m.layer.length === 0
          ? "No passes in this view"
          : `${m.layer.length} ${m.layer.length === 1 ? "pass" : "passes"} · too few for flow, showing each`;

  const selPrompt =
    m.mode === "flow"
      ? "Click any zone on the pitch to open its passes."
      : "Click any stroke — details land here, nothing covers the pitch.";

  return (
    <div
      className="w-full overflow-hidden rounded-[12px] border border-white/[0.04] relative"
      style={{
        background: "rgba(255,255,255,0.018)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05)",
      }}
    >
      {/* ── Header ── */}
      <div className="px-[18px] pt-4 pb-3.5 border-b border-white/[0.05] flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="flex flex-col gap-[3px] min-w-0">
          <span
            className="text-[17px] font-extrabold leading-[1.1] text-white/[0.92] truncate"
            style={outfit}
          >
            {props.playerName}
          </span>
          <span className="text-[11px] leading-none text-white/35" style={outfit}>
            Pass map · {m.meta}
          </span>
        </div>
        <div className="flex-1" />
        <div className="flex gap-5 justify-between">
          {m.stats.map((h) => (
            <div key={h.k} className="flex flex-col items-end gap-[3px]">
              <span className="font-mono font-black text-[19px] leading-none text-white/[0.88] tabular-nums">
                {h.v}
              </span>
              <span className="font-mono text-[10px] tracking-[1.2px] uppercase text-white/30">
                {h.k}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Filter + match chips ── */}
      <div className="px-[18px] py-[11px] border-b border-white/[0.05] flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <ScrollFade className="flex gap-1.5 max-w-full overflow-x-auto hide-scrollbar">
          {m.chips.map((f) => {
            const on = m.filter === f.key;
            return (
              <button
                key={f.key}
                onClick={() => m.pickFilter(f.key)}
                className={`flex-none flex items-baseline gap-[7px] px-[11px] py-1.5 rounded-full border transition-all duration-300 ${LAYER_CHIP_PRESS}`}
                style={layerChipStyle(on)}
              >
                {/* Label and count share a baseline — centred boxes left the
                    10px mono digits riding above the 12px label. The label's
                    15px line keeps the pill the height it was. */}
                <span
                  className="text-[12px] font-semibold leading-[15px] whitespace-nowrap"
                  style={{ ...outfit, color: on ? "#fff" : "rgba(255,255,255,0.4)" }}
                >
                  {f.label}
                </span>
                <span
                  className="font-mono text-[10px] font-extrabold leading-none"
                  style={{ color: on ? KEY_COL : "rgba(255,255,255,0.25)" }}
                >
                  {f.n}
                </span>
              </button>
            );
          })}
        </ScrollFade>

        {m.matchOptions.length > 1 && (
          <>
            <div className="w-px h-[22px] bg-white/[0.07]" />
            <ScrollFade className="flex-1 basis-[260px] min-w-0 flex gap-[5px] overflow-x-auto hide-scrollbar pr-6">
              {[
                {
                  key: "all" as MatchSelection,
                  label: "All matches",
                  sub: String(m.matchOptions.length),
                  badge: null as string | null,
                  initial: "",
                  venue: null as "H" | "A" | null,
                },
                ...m.matchOptions.map((o) => ({
                  key: o.key as MatchSelection,
                  label: o.opponentShort,
                  sub: o.dateLabel,
                  badge: o.badgeUrl,
                  initial: o.opponent.charAt(0),
                  // Neutral fixtures (World Cup) have no home side to mark.
                  venue: props.neutralVenue ? null : o.venue,
                })),
              ].map((o) => {
                const on = m.matchSel === o.key;
                return (
                  <button
                    key={String(o.key)}
                    onClick={() => m.pickMatch(on && o.key !== "all" ? "all" : o.key)}
                    className="flex-none flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border transition-all duration-[250ms]"
                    style={{
                      background: on ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.02)",
                      borderColor: on ? KEY_COL : "rgba(255,255,255,0.05)",
                    }}
                  >
                    {o.badge ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={o.badge}
                        alt=""
                        width={20}
                        height={20}
                        // crossOrigin so html-to-image can serialize these
                        // badges into the shared PNG — without it the canvas
                        // is tainted and every crest drops out of the export.
                        crossOrigin="anonymous"
                        className="w-5 h-5 object-contain shrink-0"
                      />
                    ) : o.initial ? (
                      // Letter fallback for an opponent with no crest. "All
                      // matches" has neither, so it gets no circle at all.
                      <span className="w-5 h-5 rounded-full shrink-0 bg-white/[0.15] flex items-center justify-center text-[7px] text-white/40">
                        {o.initial}
                      </span>
                    ) : null}
                    <span
                      className="text-[12px] font-semibold leading-none whitespace-nowrap"
                      style={{ ...outfit, color: on ? "#fff" : "rgba(255,255,255,0.6)" }}
                    >
                      {o.label}
                    </span>
                    {o.venue && <VenueIcon venue={o.venue} on={on} size={16} />}
                    <span
                      className="font-mono text-[10px] whitespace-nowrap"
                      style={{ color: on ? KEY_COL : "rgba(255,255,255,0.3)" }}
                    >
                      {o.sub}
                    </span>
                  </button>
                );
              })}
            </ScrollFade>
          </>
        )}
      </div>

      {/* ── Pitch + rail ── */}
      <div className="grid grid-cols-[minmax(0,1fr)_320px]">
        {/* ─── Pitch ─── */}
        <div className="flex flex-col gap-2.5 pt-3.5 pl-3.5 pr-2 pb-11">
          <svg
            viewBox={`0 0 ${proj.vbW} ${proj.vbH}`}
            className="w-full block rounded-[10px]"
            style={{ background: "#0a0a0a" }}
          >
            {/* Zone cells — the click targets when zones are on */}
            {rects.map((c) => (
              <rect
                key={c.i}
                x={c.x}
                y={c.y}
                width={c.w}
                height={c.h}
                fill={m.zonesOn ? c.fill : "rgba(0,0,0,0)"}
                stroke={m.zonesOn ? c.stroke : "rgba(0,0,0,0)"}
                strokeWidth={c.sw}
                style={{
                  cursor: m.zonesOn && c.n ? "pointer" : "default",
                  transition: "fill 250ms ease",
                  pointerEvents: m.zonesOn ? "auto" : "none",
                }}
                onClick={m.zonesOn ? () => m.pickZone(c.i, c.n) : undefined}
                onMouseEnter={m.zonesOn ? () => m.setHoverZone(c.i) : undefined}
                onMouseLeave={m.zonesOn ? () => m.setHoverZone(null) : undefined}
              />
            ))}

            {/* Pitch markings */}
            <g style={{ pointerEvents: "none" }}>
              <rect x="4" y="4" width="672" height="435.2" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="1.5" />
              <line x1="340" y1="4" x2="340" y2="439.2" stroke="rgba(255,255,255,0.08)" />
              <circle cx="340" cy="221.6" r="58.6" fill="none" stroke="rgba(255,255,255,0.08)" />
              <rect x="4" y="92.6" width="105.6" height="258" fill="none" stroke="rgba(255,255,255,0.08)" />
              <rect x="4" y="163" width="35.2" height="117.2" fill="none" stroke="rgba(255,255,255,0.08)" />
              <rect x="570.4" y="92.6" width="105.6" height="258" fill="none" stroke="rgba(255,255,255,0.08)" />
              <rect x="640.8" y="163" width="35.2" height="117.2" fill="none" stroke="rgba(255,255,255,0.08)" />
            </g>

            {/* Flow arrows — one per zone, summary mode only */}
            <g style={{ pointerEvents: "none" }}>
              {arrows.map((w) => (
                <g key={w.i}>
                  <polygon points={w.pts} fill={accent} opacity={w.op} />
                  <circle cx={w.ex} cy={w.ey} r={w.er} fill={accent} opacity={w.op} />
                </g>
              ))}
            </g>

            {/* Individual passes */}
            {shapes.map((p) => (
              <g
                key={p.id}
                style={{ cursor: "pointer" }}
                onClick={() => m.setSel(m.sel === p.id ? null : p.id)}
              >
                {/* Fat invisible stroke — a 1.4-unit wedge is far too thin to hit */}
                <line
                  x1={p.x1}
                  y1={p.y1}
                  x2={p.x2}
                  y2={p.y2}
                  stroke="rgba(0,0,0,0)"
                  strokeWidth={12}
                  style={{ pointerEvents: "stroke" }}
                />
                <polygon
                  points={p.pts}
                  fill={p.fill}
                  opacity={p.op}
                  style={{ pointerEvents: "none", transition: "opacity 250ms ease" }}
                />
                <circle
                  cx={p.x2}
                  cy={p.y2}
                  r={p.er}
                  fill={p.fill}
                  opacity={p.op}
                  style={{ pointerEvents: "none" }}
                />
              </g>
            ))}

            {/* Selection ring + destination label */}
            {ring && (
              <g style={{ pointerEvents: "none" }}>
                <circle cx={ring.x1} cy={ring.y1} r="5" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="1.5" />
                <circle cx={ring.x2} cy={ring.y2} r="11" fill="none" stroke={ring.col} strokeWidth="2" />
                <text
                  x={ring.tx}
                  y={ring.ty}
                  textAnchor={ring.anchor}
                  fill="rgba(255,255,255,0.9)"
                  style={{ font: "700 12px var(--font-outfit), sans-serif" }}
                >
                  {ring.label}
                </text>
              </g>
            )}
          </svg>

          {/* ── Mode bar ── */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
            <span className="font-mono text-[9px] tracking-[1.2px] uppercase text-white/35 flex-1 basis-[200px] min-w-0">
              {modeLabel}
            </span>

            <button
              role="switch"
              aria-checked={m.zonesOn}
              onClick={m.toggleZones}
              className="flex-none flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.07] hover:border-white/[0.14] transition-colors duration-300"
            >
              <span
                className="w-7 h-4 rounded-full relative transition-colors duration-300"
                style={{ background: m.zonesOn ? KEY_COL : "rgba(255,255,255,0.14)" }}
              >
                <span
                  className="absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all duration-300"
                  style={{ left: m.zonesOn ? "14px" : "2px" }}
                />
              </span>
              <span
                className="font-mono text-[9px] font-bold tracking-[1.2px] uppercase whitespace-nowrap"
                style={{ color: m.zonesOn ? "rgba(255,255,255,0.8)" : "rgba(255,255,255,0.4)" }}
              >
                Zones {m.zonesOn ? "on" : "off"}
              </span>
            </button>

            {m.inZone && (
              <button
                onClick={m.clearZone}
                className="flex-none flex items-center gap-1.5 px-2.5 py-[5px] rounded-full"
                style={{
                  background: "rgba(255,79,56,0.1)",
                  border: "1px solid rgba(255,79,56,0.3)",
                }}
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={KEY_COL} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m15 18-6-6 6-6" />
                </svg>
                <span className="text-[10.5px] font-semibold leading-none text-white whitespace-nowrap" style={outfit}>
                  Back to flow
                </span>
              </button>
            )}

            <span className="font-mono text-[12px] tracking-[1.2px] uppercase text-white/25 whitespace-nowrap">
              Attack ▸
            </span>
          </div>
        </div>

        {/* ─── Rail ─── */}
        <div className="border-l border-white/[0.05] px-4 py-3.5 pb-14 flex flex-col gap-3.5">
          {/* Selection card */}
          <div
            className="rounded-[10px] border px-[10px] py-3 flex flex-col gap-[9px] min-h-[170px]"
            style={{
              borderColor: m.selected
                ? m.selected.keyP
                  ? "rgba(255,79,56,0.3)"
                  : m.selected.ok
                    ? withAlpha(accent, 0.28)
                    : "rgba(255,255,255,0.08)"
                : "rgba(255,255,255,0.05)",
              background: m.selected
                ? m.selected.keyP
                  ? "rgba(255,79,56,0.05)"
                  : m.selected.ok
                    ? withAlpha(accent, 0.07)
                    : "rgba(255,255,255,0.015)"
                : "rgba(255,255,255,0.012)",
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  background: m.selected
                    ? m.selected.keyP
                      ? KEY_COL
                      : m.selected.ok
                        ? accent
                        : FAIL_COL
                    : "rgba(255,255,255,0.15)",
                }}
              />
              <span className="text-[13px] font-extrabold leading-none text-white/90" style={outfit}>
                {m.selTitle}
              </span>
              <div className="flex-1" />
              {m.selected && (
                <span className="font-mono text-[10px] text-white/40">
                  {m.selected.raw.minute}&apos;
                </span>
              )}
            </div>

            <span className="text-[11px] leading-[1.4] text-white/40" style={outfit}>
              {m.selected ? m.selFixture : selPrompt}
            </span>

            {m.selected && (
              <>
                <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg" style={{ background: "rgba(0,0,0,0.25)" }}>
                  <span className="text-[11px] font-semibold leading-[1.2] text-white/75" style={outfit}>
                    {m.selected.from}
                  </span>
                  <span
                    className="font-mono text-[11px]"
                    style={{
                      color: m.selected.keyP ? KEY_COL : m.selected.ok ? accent : FAIL_COL,
                    }}
                  >
                    →
                  </span>
                  <span className="text-[11px] font-semibold leading-[1.2] text-white/75" style={outfit}>
                    {m.selected.to}
                  </span>
                </div>

                {m.selReceiver && (
                  <div className="flex items-baseline justify-between gap-3 px-0.5">
                    <span className="font-mono text-[10px] tracking-[1px] uppercase text-white/[0.28] whitespace-nowrap">
                      Received by
                    </span>
                    <span
                      className="min-w-0 truncate text-[12px] font-bold leading-none text-white/90"
                      style={outfit}
                      title={m.selReceiver}
                    >
                      {m.selReceiver}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-x-3.5 gap-y-2">
                  {m.selRows.map((r) => (
                    <div key={r.k} className="flex items-baseline justify-between gap-2">
                      <span className="font-mono text-[9px] tracking-[1px] uppercase text-white/[0.28]">
                        {r.k}
                      </span>
                      <span className="text-[12px] font-semibold leading-none" style={{ ...outfit, color: r.fg }}>
                        {r.v}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    onClick={() => m.step(-1)}
                    aria-label="Previous pass"
                    className="w-7 h-7 rounded-full flex items-center justify-center bg-black/40 border border-white/[0.07] hover:border-white/[0.18] transition-colors"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                  </button>
                  <span className="font-mono text-[10px] text-white/40 min-w-[44px] text-center">
                    {m.navIndex + 1} / {m.shown.length}
                  </span>
                  <button
                    onClick={() => m.step(1)}
                    aria-label="Next pass"
                    className="w-7 h-7 rounded-full flex items-center justify-center bg-black/40 border border-white/[0.07] hover:border-white/[0.18] transition-colors"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Zone panel */}
          {m.inZone && m.zoneInfo && (
            <div className="flex flex-col gap-3 min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[9.5px] font-bold tracking-[2px] uppercase text-white/30">
                  From {m.zoneInfo.name}
                </span>
                <span className="font-mono text-[10px] text-white/45 whitespace-nowrap">
                  {m.zoneInfo.summary}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {m.zoneInfo.chips.map(([k, label, n, col]) => {
                  const on = m.zoneOutcome === k;
                  return (
                    <button
                      key={k}
                      onClick={() => {
                        m.setZoneOutcome(k as ZoneOutcome);
                        m.setSel(null);
                      }}
                      className="flex flex-col gap-1.5 px-[11px] py-2.5 rounded-lg border text-left transition-all duration-[250ms]"
                      style={{
                        background: on ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.015)",
                        borderColor: on ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.05)",
                      }}
                    >
                      <span
                        className="text-[20px] font-extrabold leading-none"
                        style={{
                          ...outfit,
                          color: on ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.28)",
                        }}
                      >
                        {n}
                      </span>
                      <span className="flex items-center gap-[5px] min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full flex-none" style={{ background: col }} />
                        <span
                          className="text-[10px] font-semibold leading-none truncate"
                          style={{ ...outfit, color: on ? "#fff" : "rgba(255,255,255,0.5)" }}
                        >
                          {label}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {m.zoneInfo.dest.length > 0 && (
                <div className="flex flex-col gap-1.5 pt-3 border-t border-white/[0.05]">
                  <span className="font-mono text-[9.5px] font-bold tracking-[2px] uppercase text-white/30">
                    Mostly to
                  </span>
                  {m.zoneInfo.dest.map((d) => (
                    <div key={d.name} className="flex items-baseline justify-between gap-2.5">
                      <span className="text-[11.5px] font-semibold leading-[1.3] text-white/80" style={outfit}>
                        {d.name}
                      </span>
                      <span className="font-mono text-[10.5px] font-bold" style={{ color: accent }}>
                        {d.pct}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Direction split + legend */}
          {!m.inZone && (
            <>
              <div className="flex flex-col gap-2.5">
                <span className="font-mono text-[9.5px] font-bold tracking-[2px] uppercase text-white/30">
                  Pass direction
                </span>
                <div className="flex h-2 rounded-lg overflow-hidden gap-0.5">
                  {m.dirSplit.map((d) => (
                    <div
                      key={d.k}
                      className="h-full transition-all duration-500"
                      style={{ flex: `${d.raw} ${d.raw} 0%`, background: d.bar }}
                    />
                  ))}
                </div>
                <div className="flex justify-between gap-2">
                  {m.dirSplit.map((d) => (
                    <div key={d.k} className="flex flex-col gap-[3px]">
                      <span className="font-mono font-extrabold text-[13px] text-white/85 tabular-nums">
                        {d.v}
                      </span>
                      <span className="font-mono text-[8.5px] tracking-[1px] uppercase text-white/30">
                        {d.k}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-[9px] pt-3 border-t border-white/[0.05]">
                <span className="font-mono text-[9.5px] font-bold tracking-[2px] uppercase text-white/30">
                  Reading the flow
                </span>
                <div className="flex items-center gap-2.5">
                  <svg width="34" height="14" viewBox="0 0 34 14" className="flex-none">
                    <polygon points="2,6.5 28,3 28,11 2,7.5" fill={accent} />
                  </svg>
                  <span className="text-[11px] leading-[1.3] text-white/50" style={outfit}>
                    Direction of passes from that zone
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <svg width="34" height="14" viewBox="0 0 34 14" className="flex-none">
                    <polygon points="2,6.5 16,5.5 16,8.5 2,7.5" fill={accent} />
                    <polygon points="18,6.5 32,1 32,13 18,7.5" fill={accent} />
                  </svg>
                  <span className="text-[11px] leading-[1.3] text-white/50" style={outfit}>
                    Thicker = more passes
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <svg width="34" height="14" viewBox="0 0 34 14" className="flex-none">
                    <polygon points="2,6.5 16,3.5 16,10.5 2,7.5" fill={accent} opacity="0.35" />
                    <polygon points="18,6.5 32,3.5 32,10.5 18,7.5" fill={accent} />
                  </svg>
                  <span className="text-[11px] leading-[1.3] text-white/50" style={outfit}>
                    Fainter = less accurate
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Accent hairline — team colour, closes the card */}
      <div
        className="h-0.5"
        style={{
          background: `linear-gradient(90deg,transparent,${withAlpha(accent, 0.7)},transparent)`,
        }}
      />
    </div>
  );
}
