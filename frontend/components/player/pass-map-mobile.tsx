"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  FAIL_COL,
  KEY_COL,
  LAYER_CHIP_PRESS,
  layerChipStyle,
  VERTICAL,
  colourOf,
  flowArrows,
  passShapes,
  ringFor,
  withAlpha,
  zoneRects,
} from "./pass-map-geometry";
import { usePassMapModel, type PassMapCardProps } from "./use-pass-map-model";
import type { MatchSelection } from "./match-filter-strip";
import { VenueIcon } from "./venue-icon";
import { ScrollFade } from "@/components/ui/scroll-fade";

/* ═══════════════════════════════════════════════════════════
   PASS MAP — mobile card (design 1c)

   1a's flow map, turned upright so the pitch fills the phone's width and
   attack runs up the screen.

   A single thin pass is too small to tap reliably, so the first tap picks a
   ZONE and a sheet slides up listing its passes as 44px rows. Tap a row or a
   stroke and the sheet switches to that pass's details with prev/next. The
   sheet only covers the bottom of the player's own half, so whatever you
   picked stays in view.
   ═══════════════════════════════════════════════════════════ */

const outfit = { fontFamily: "var(--font-outfit)" };

/** Phone tap target — every interactive row and button in the sheet. */
const TAP = 44;

export function PassMapMobile(props: PassMapCardProps) {
  const m = usePassMapModel({ ...props, variant: "mobile" });
  const { accent } = m;
  const proj = VERTICAL;

  const rects = useMemo(
    () => zoneRects(m.stats24, proj, accent, m.zone, null),
    [m.stats24, proj, accent, m.zone],
  );
  const arrows = useMemo(
    () => (m.mode === "flow" ? flowArrows(m.stats24, proj) : []),
    [m.stats24, proj, m.mode],
  );
  const shapes = useMemo(
    () => passShapes(m.shown, proj, accent, m.sel, true, false),
    [m.shown, proj, accent, m.sel],
  );
  const ring = useMemo(
    () => ringFor(m.selected, proj, accent),
    [m.selected, proj, accent],
  );

  const sheetOpen = m.inZone || m.selected !== null;
  const listMode = m.inZone && m.selected === null;

  const hint = m.inZone
    ? "Tap a pass or a row below"
    : m.few
      ? "Tap a pass"
      : "Tap a zone";

  /* The design's sheet lives at the bottom of a 390×844 phone frame, where it
   * is always on screen. Here the card is one section of a long page, so the
   * card's bottom edge — and with it the sheet — can sit below the fold when
   * you tap a zone high up the pitch. Nudge it into view on open; `nearest`
   * means it does nothing at all when the sheet is already visible. */
  const sheetRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (sheetOpen && !wasOpen.current) {
      sheetRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    wasOpen.current = sheetOpen;
  }, [sheetOpen]);

  const selColour = m.selected ? colourOf(m.selected, accent) : "rgba(255,255,255,0.15)";

  return (
    <div
      className="w-full overflow-hidden rounded-[12px] border border-white/[0.04] relative"
      style={{
        background: "rgba(255,255,255,0.018)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05)",
      }}
    >
      {/* ── Header ── */}
      <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-white/[0.05]">
        <div className="flex flex-col gap-[3px] min-w-0">
          <span
            className="text-[14px] font-extrabold leading-none text-white/[0.92] truncate"
            style={outfit}
          >
            {props.playerName}
          </span>
          <span className="text-[10px] leading-none text-white/35 truncate" style={outfit}>
            Pass map · {m.meta}
          </span>
        </div>
      </div>

      {/* ── Stats — four cards across ── */}
      <div className="grid grid-cols-4 gap-2 px-3.5 py-2.5">
        {m.stats.map((h) => (
          <div
            key={h.k}
            className="flex flex-col items-center gap-1 px-1 py-2 rounded-[10px] border border-white/[0.04]"
            style={{ background: "rgba(255,255,255,0.018)" }}
          >
            <span className="font-mono font-black text-[15px] leading-none text-white/[0.86] tabular-nums">
              {h.v}
            </span>
            <span className="font-mono text-[8px] tracking-[1px] uppercase text-white/30">
              {h.k}
            </span>
          </div>
        ))}
      </div>

      {/* ── Filter chips ── */}
      <ScrollFade className="flex gap-1.5 overflow-x-auto hide-scrollbar px-3.5 pb-2.5 mb-0">
        {m.chips.map((f) => {
          const on = m.filter === f.key;
          return (
            <button
              key={f.key}
              onClick={() => m.pickFilter(f.key)}
              className={`flex-none flex items-baseline gap-1.5 px-[13px] py-2.5 rounded-full border transition-all duration-300 ${LAYER_CHIP_PRESS}`}
              style={layerChipStyle(on)}
            >
              {/* Label and count share a baseline — see pass-map-desktop. */}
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

      {/* ── Match chips ── */}
      {m.matchOptions.length > 1 && (
        <ScrollFade className="flex gap-[5px] overflow-x-auto hide-scrollbar px-3.5 pb-2.5 mb-0">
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
                className="flex-none flex items-center gap-1.5 px-[11px] rounded-full border transition-all duration-[250ms]"
                style={{
                  height: 36,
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
                    // crossOrigin so html-to-image can serialize these badges
                    // into the shared PNG — without it the canvas is tainted
                    // and every crest drops out of the export.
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
          <div className="flex-none w-6" />
        </ScrollFade>
      )}

      {/* ── Pitch — upright, attack up ── */}
      <div className="px-3.5">
        <svg
          viewBox={`0 0 ${proj.vbW} ${proj.vbH}`}
          className="w-full block rounded-xl"
          style={{ background: "#0a0a0a" }}
        >
          {/* Zone cells — the primary tap target */}
          {rects.map((c) => (
            <rect
              key={c.i}
              x={c.x}
              y={c.y}
              width={c.w}
              height={c.h}
              fill={c.fill}
              stroke={c.stroke}
              strokeWidth={c.sw}
              style={{ cursor: c.n ? "pointer" : "default", transition: "fill 250ms ease" }}
              onClick={() => m.pickZone(c.i, c.n)}
            />
          ))}

          {/* Pitch markings + flow arrows */}
          <g style={{ pointerEvents: "none" }}>
            <rect x="4" y="4" width="435.2" height="672" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="1.5" />
            <line x1="4" y1="340" x2="439.2" y2="340" stroke="rgba(255,255,255,0.08)" />
            <circle cx="221.6" cy="340" r="58.6" fill="none" stroke="rgba(255,255,255,0.08)" />
            <rect x="92.6" y="4" width="258" height="105.6" fill="none" stroke="rgba(255,255,255,0.08)" />
            <rect x="163" y="4" width="117.2" height="35.2" fill="none" stroke="rgba(255,255,255,0.08)" />
            <rect x="92.6" y="570.4" width="258" height="105.6" fill="none" stroke="rgba(255,255,255,0.08)" />
            <rect x="163" y="640.8" width="117.2" height="35.2" fill="none" stroke="rgba(255,255,255,0.08)" />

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
              {/* 22 units ≈ a finger's width at phone scale */}
              <line
                x1={p.x1}
                y1={p.y1}
                x2={p.x2}
                y2={p.y2}
                stroke="rgba(0,0,0,0)"
                strokeWidth={22}
                style={{ pointerEvents: "stroke" }}
              />
              <polygon points={p.pts} fill={p.fill} opacity={p.op} style={{ pointerEvents: "none" }} />
              <circle cx={p.x2} cy={p.y2} r={p.er} fill={p.fill} opacity={p.op} style={{ pointerEvents: "none" }} />
            </g>
          ))}

          {/* Selection ring + destination label */}
          {ring && (
            <g style={{ pointerEvents: "none" }}>
              <circle cx={ring.x1} cy={ring.y1} r="6" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2" />
              <circle cx={ring.x2} cy={ring.y2} r="13" fill="none" stroke={ring.col} strokeWidth="2.5" />
              <text
                x={ring.tx}
                y={ring.ty}
                textAnchor={ring.anchor}
                fill="rgba(255,255,255,0.92)"
                style={{ font: "700 17px var(--font-outfit), sans-serif" }}
              >
                {ring.label}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* ── Hint row ──
          pb-12 reserves the bottom 48px of the card for Shareable's two
          absolutely-positioned overlays: the share button (bottom-3 right-3,
          36px tall) and, in the exported PNG only, the watermark at
          bottom-5 left-5. Without it the button sits on top of "Attack ▴"
          and the watermark covers the hint. */}
      <div className="flex items-center justify-between px-4 pt-2.5 pb-12">
        <span className="font-mono text-[10px] tracking-[1.2px] uppercase text-white/40">
          {hint}
        </span>
        <span className="font-mono text-[10px] tracking-[1.2px] uppercase text-white/40">
          Attack ▴
        </span>
      </div>

      {/* ── Bottom sheet ──
          pb-14 rather than the design's 20px: Shareable's share button
          (bottom-3 right-3, 36px) floats over this card at z-20, and at 20px
          it lands on the "Next" button / the last pass row. The extra strip
          keeps share reachable with a pass open, and gives the export
          watermark (bottom-5 left-5) somewhere empty to sit. */}
      {sheetOpen && (
        <div
          ref={sheetRef}
          className="absolute left-0 right-0 bottom-0 flex flex-col gap-2.5 px-4 pt-2 pb-14"
          style={{
            borderRadius: "20px 20px 0 0",
            background: "#242122",
            borderTop: "1px solid rgba(255,255,255,0.09)",
            boxShadow: "0 -18px 40px rgba(0,0,0,0.55)",
          }}
        >
          {/* Grab handle */}
          <div className="self-center w-[38px] h-1 rounded bg-white/[0.18]" />

          {/* ── Pass detail ── */}
          {m.selected && (
            <>
              <div className="flex items-center gap-2.5">
                <span
                  className="w-[11px] h-[11px] rounded-full shrink-0"
                  style={{ background: selColour }}
                />
                <div className="flex flex-col gap-[3px] min-w-0">
                  <span
                    className="text-[15px] font-extrabold leading-none text-white/[0.92] truncate"
                    style={outfit}
                  >
                    {m.selTitle} · {m.selected.raw.minute}&apos;
                  </span>
                  <span className="text-[11px] leading-none text-white/40 truncate" style={outfit}>
                    {m.selFixture}
                  </span>
                </div>
                <div className="flex-1" />
                <button
                  onClick={() => m.setSel(null)}
                  aria-label="Close pass details"
                  className="rounded-full flex items-center justify-center bg-black/30 shrink-0"
                  style={{ width: TAP, height: TAP }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div
                className="flex items-center gap-2 px-3 py-2.5 rounded-[10px]"
                style={{ background: "rgba(0,0,0,0.25)" }}
              >
                <span className="text-[12px] font-semibold leading-[1.2] text-white/[0.78]" style={outfit}>
                  {m.selected.from}
                </span>
                <span className="font-mono text-[12px]" style={{ color: selColour }}>
                  →
                </span>
                <span className="text-[12px] font-semibold leading-[1.2] text-white/[0.78]" style={outfit}>
                  {m.selected.to}
                </span>
              </div>

              {m.selReceiver && (
                <div className="flex items-baseline justify-between gap-3 px-0.5">
                  <span className="font-mono text-[9px] tracking-[1px] uppercase text-white/30 whitespace-nowrap">
                    Received by
                  </span>
                  <span
                    className="min-w-0 truncate text-[13px] font-bold leading-none text-white/90"
                    style={outfit}
                  >
                    {m.selReceiver}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-x-[18px] gap-y-2.5">
                {m.selRows.map((r) => (
                  <div key={r.k} className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-[9px] tracking-[1px] uppercase text-white/30">
                      {r.k}
                    </span>
                    <span className="text-[12.5px] font-semibold leading-none" style={{ ...outfit, color: r.fg }}>
                      {r.v}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  onClick={() => m.step(-1)}
                  className="flex-1 rounded-xl flex items-center justify-center gap-1.5 bg-white/[0.04] border border-white/[0.07]"
                  style={{ height: TAP }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                  <span className="text-[12px] font-semibold leading-none text-white/70" style={outfit}>
                    Prev
                  </span>
                </button>
                <span className="font-mono text-[10.5px] text-white/40 min-w-[48px] text-center">
                  {m.navIndex + 1} / {m.shown.length}
                </span>
                <button
                  onClick={() => m.step(1)}
                  className="flex-1 rounded-xl flex items-center justify-center gap-1.5 bg-white/[0.04] border border-white/[0.07]"
                  style={{ height: TAP }}
                >
                  <span className="text-[12px] font-semibold leading-none text-white/70" style={outfit}>
                    Next
                  </span>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              </div>
            </>
          )}

          {/* ── Zone pass list ── */}
          {listMode && m.zoneInfo && (
            <>
              <div className="flex items-center gap-2.5">
                <div className="flex flex-col gap-[3px] min-w-0">
                  <span
                    className="text-[15px] font-extrabold leading-none text-white/[0.92] truncate"
                    style={outfit}
                  >
                    From {m.zoneInfo.name}
                  </span>
                  <span className="font-mono text-[10px] text-white/40 truncate">
                    {m.zoneInfo.summary}
                  </span>
                </div>
                <div className="flex-1" />
                <button
                  onClick={m.clearZone}
                  aria-label="Close zone"
                  className="rounded-full flex items-center justify-center bg-black/30 shrink-0"
                  style={{ width: TAP, height: TAP }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="flex flex-col max-h-[228px] overflow-y-auto hide-scrollbar">
                {m.zoneRows.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => m.setSel(p.id)}
                    className="grid items-center gap-2.5 px-1.5 border-b border-white/[0.04] text-left"
                    style={{
                      gridTemplateColumns: "34px 1fr 42px 10px",
                      minHeight: TAP,
                    }}
                  >
                    <span className="font-mono text-[11px] text-white/40">
                      {p.raw.minute}&apos;
                    </span>
                    <span
                      className="text-[12.5px] font-semibold leading-[1.2] text-white/[0.78] truncate"
                      style={outfit}
                    >
                      {p.to}
                    </span>
                    <span className="font-mono text-[11px] text-right text-white/40">
                      {Math.round(p.dist)} m
                    </span>
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ background: p.keyP ? KEY_COL : p.ok ? accent : FAIL_COL }}
                    />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Accent hairline — team colour, closes the card */}
      {/* <div
        className="h-0.5"
        style={{
          background: `linear-gradient(90deg,transparent,${withAlpha(accent, 0.7)},transparent)`,
        }}
      /> */}
    </div>
  );
}
