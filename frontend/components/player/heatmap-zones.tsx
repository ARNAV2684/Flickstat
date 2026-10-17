"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { HeatmapFilter } from "@/types/player";
import { PinchZoom } from "@/components/ui/pinch-zoom";
import { ScrollFade } from "@/components/ui/scroll-fade";
import { useIsDesktop } from "@/components/ui/use-media-query";
import { paintTouches } from "./touch-heatmap";
import { VenueIcon } from "./venue-icon";
import {
  CAT_COLOUR,
  CAT_LABEL,
  CELL_H,
  CELL_W,
  PH,
  PW,
  PX,
  PY,
  VB_H,
  VB_W,
  useHeatmapModel,
  type HeatmapModelInput,
  type HeatmapModel,
  type Touch,
} from "./use-heatmap-model";

/* ═══════════════════════════════════════════════════════════
   HEATMAP — zone grid (design 1b), league player profile.

   One component for both widths, unlike the pass and shot maps. Those
   rotate or rebuild their pitch per device; 1b keeps the same horizontal
   pitch everywhere and only re-flows around it (header stacks, the rail
   drops below the pitch, a zone's touch list gives way to a tap-a-dot card
   and timeline). All of that is CSS at `lg`, the same seam as the other
   cards, so the right layout is painted in the first frame of this cached
   page.

   The one JS media query (useIsDesktop) sizes and dims the touch dots. That
   is safe here: dots only exist once a zone is open, which is always after
   hydration, so there is no first-paint guess to get wrong.

   The pitch pinch-zooms (ui/pinch-zoom.tsx) on every width.
   ═══════════════════════════════════════════════════════════ */

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;
const rule = `1px solid ${ink(0.05)}`;

/** Undo PinchZoom's scale on one element, so it keeps its on-screen size.
 *  Pair it with a transformOrigin at the point it is anchored by. */
const UNZOOM: CSSProperties = { transform: "scale(calc(1 / var(--pz-scale, 1)))" };

/* ─── Heat canvas ───
 * Drawn at 2× the viewBox. The painter's adaptive stamp radii are tuned for
 * TouchHeatmap's ~790px pitch; this pitch is 1344px wide in canvas pixels,
 * so they are scaled up to match and the heat reads the same. */
const CANVAS_W = VB_W * 2;
const CANVAS_H = VB_H * 2;
const PAINT_SCALE = (PW * 2) / (840 * (640 / 680));

/** Design 1b's ramp: green → lime → yellow → orange → red. Sparse heat stays
 *  translucent (alpha climbs 1.6× faster than colour) so the turf shows
 *  through the edges, as in the design. */
const RAMP: [number, [number, number, number]][] = [
  [0, [46, 139, 58]],
  [0.28, [140, 198, 63]],
  [0.52, [230, 226, 54]],
  [0.76, [243, 156, 30]],
  [1, [224, 32, 27]],
];
function rampColour(t: number): [number, number, number, number] {
  if (t * 255 < 10) return [0, 0, 0, 0];
  let i = 0;
  while (i < RAMP.length - 2 && t > RAMP[i + 1][0]) i++;
  const [t0, c0] = RAMP[i];
  const [t1, c1] = RAMP[i + 1];
  const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  return [
    Math.round(c0[0] + (c1[0] - c0[0]) * f),
    Math.round(c0[1] + (c1[1] - c0[1]) * f),
    Math.round(c0[2] + (c1[2] - c0[2]) * f),
    Math.round(Math.min(255, t * 255 * 1.6) * 0.9),
  ];
}

/** Neutral chip — the card's filter and match pills. */
const chip = (on: boolean) => ({
  background: on ? ink(0.1) : "transparent",
  border: `1px solid ${on ? ink(0.22) : ink(0.07)}`,
});

interface HeatmapZonesProps extends HeatmapModelInput {
  playerName: string;
}

export function HeatmapZones(props: HeatmapZonesProps) {
  const m = useHeatmapModel(props);
  const isDesktop = useIsDesktop() !== false;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    paintTouches(
      cv,
      m.visible.map((t) => t.raw),
      { pitch: { x: PX * 2, y: PY * 2, w: PW * 2, h: PH * 2 }, scale: PAINT_SCALE, colour: rampColour },
    );
  }, [m.visible]);

  if (props.touchEvents.length === 0) return null;

  return (
    <div>
      <h2 className="text-text-muted text-[12px] uppercase tracking-widest font-semibold mb-3">Heatmap</h2>

      <div
        className="rounded-[var(--radius-card)] overflow-hidden relative"
        style={{ background: ink(0.018), border: `1px solid ${ink(0.04)}`, boxShadow: `inset 0 1px 0 ${ink(0.05)}` }}
      >
        <Header m={m} playerName={props.playerName} />
        <Filters m={m} />

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px]">
          {/* ─── Pitch ───
              lg:pb-11 keeps Shareable's export watermark (bottom-5 left-5)
              clear of the legend on desktop, where this column is the card's
              bottom-left. */}
          <div className="flex flex-col gap-2.5 min-w-0 pt-3 px-3 pb-2.5 lg:pt-3.5 lg:pl-3.5 lg:pr-2 lg:pb-11">
            <Pitch m={m} canvasRef={canvasRef} isDesktop={isDesktop} />
            <Legend m={m} />
          </div>

          {/* ─── Rail ───
              pb-14 reserves the bottom-right corner for Shareable's share
              button (bottom-3 right-3, 36px) — and on mobile, where the rail
              is the card's last block, the watermark too. */}
          <div
            className="flex flex-col gap-3.5 min-w-0 p-3.5 pb-14 lg:px-4 lg:pt-3.5 border-t lg:border-t-0 lg:border-l"
            style={{ borderColor: ink(0.05) }}
          >
            {m.zSel ? <ZonePanel m={m} /> : <BusiestZones m={m} />}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Header ─── */
function Header({ m, playerName }: { m: HeatmapModel; playerName: string }) {
  return (
    <div
      className="flex flex-col items-start gap-3 px-3.5 pt-3.5 pb-3 lg:flex-row lg:items-end lg:gap-5 lg:px-[18px] lg:pt-4 lg:pb-3.5"
      style={{ borderBottom: rule }}
    >
      <div className="flex flex-col gap-1 min-w-0">
        <span className="text-[17px] font-extrabold leading-[1.1] truncate" style={{ color: ink(0.92) }}>
          {playerName}
        </span>
        <span className="text-[11px] leading-[1.3]" style={{ color: ink(0.35) }}>
          {m.meta}
        </span>
      </div>
      <div className="hidden lg:block flex-1" />
      <div className="flex gap-[22px]">
        {m.stats.map((h) => (
          <div key={h.k} className="flex flex-col items-start lg:items-end gap-[3px]">
            <span className="font-mono font-black text-[19px] leading-none tabular-nums" style={{ color: ink(0.88) }}>
              {h.v}
            </span>
            <span className="font-mono text-[10px] tracking-[1.2px] uppercase" style={{ color: ink(0.3) }}>
              {h.k}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── Filter + match chips ─── */
function Filters({ m }: { m: HeatmapModel }) {
  return (
    <div
      className="flex flex-col items-stretch gap-2 px-3.5 py-2.5 lg:flex-row lg:items-center lg:gap-3 lg:px-[18px] lg:py-[11px]"
      style={{ borderBottom: rule }}
    >
      <ScrollFade className="flex-none flex gap-1.5 overflow-x-auto hide-scrollbar max-w-full">
        {m.chips.map((f) => {
          const on = m.filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => m.pickFilter(f.key as HeatmapFilter)}
              className="shrink-0 flex items-baseline gap-[7px] px-[11px] py-1.5 rounded-full transition-all duration-300"
              style={chip(on)}
            >
              {/* Label and count share a baseline — centred boxes left the
                  10px mono digits riding above the 12px label. The label's
                  15px line keeps the pill the height it was. */}
              <span className="text-[12px] font-semibold leading-[15px] whitespace-nowrap" style={{ color: on ? ink(1) : ink(0.45) }}>
                {f.label}
              </span>
              <span className="font-mono text-[10px] font-extrabold leading-none" style={{ color: on ? ink(0.6) : ink(0.25) }}>
                {f.n}
              </span>
            </button>
          );
        })}
      </ScrollFade>

      {m.matchOptions.length > 1 && (
        <>
          <div className="hidden lg:block w-px h-[22px] shrink-0" style={{ background: ink(0.07) }} />
          <ScrollFade className="min-w-0 lg:flex-1 flex items-center gap-[5px] overflow-x-auto hide-scrollbar">
            <button
              type="button"
              onClick={() => m.pickMatch("all")}
              className="shrink-0 flex items-center px-2.5 py-1.5 rounded-full transition-all duration-300"
              style={chip(m.matchSel === "all")}
            >
              <span className="text-[12px] font-semibold leading-none whitespace-nowrap" style={{ color: m.matchSel === "all" ? ink(1) : ink(0.5) }}>
                All matches
              </span>
            </button>
            {m.matchOptions.map((o) => {
              const on = m.matchSel === o.key;
              return (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => m.pickMatch(on ? "all" : o.key)}
                  className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full transition-all duration-300"
                  style={chip(on)}
                >
                  {/* Crest 20×20, venue icon 16×16 — house sizes for filter chips. */}
                  {o.badgeUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={o.badgeUrl} alt="" width={20} height={20} crossOrigin="anonymous" className="w-5 h-5 object-contain shrink-0" />
                  ) : (
                    <span className="w-5 h-5 rounded-full shrink-0" style={{ background: ink(0.1) }} />
                  )}
                  <span className="text-[12px] font-semibold leading-none whitespace-nowrap" style={{ color: on ? ink(1) : ink(0.5) }}>
                    {o.opponentShort}
                  </span>
                  {!m.neutralVenue && <VenueIcon venue={o.venue} on={on} size={16} />}
                  <span className="font-mono text-[10px] whitespace-nowrap" style={{ color: ink(0.3) }}>
                    {o.dateLabel}
                  </span>
                </button>
              );
            })}
          </ScrollFade>
        </>
      )}
    </div>
  );
}

/* ─── Pitch: turf, heat, zone grid, labels, dots ───
 * Everything on the pitch is white-on-turf in both themes — the turf is a
 * fixed dark green, so it never needs the ink() treatment the chrome gets. */
function Pitch({
  m,
  canvasRef,
  isDesktop,
}: {
  m: HeatmapModel;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  isDesktop: boolean;
}) {
  const z = m.zSel;

  return (
    // Opening another zone or match puts the pitch back to 1× — the zoom was
    // for what you were looking at, and that just changed.
    <PinchZoom
      resetKey={`${m.zone}|${m.matchSel}`}
      className="relative overflow-hidden rounded-[10px]"
      style={{ aspectRatio: `${VB_W} / ${VB_H}`, background: "#173a26", border: "1px solid rgba(255,255,255,0.07)" }}
    >
      <canvas ref={canvasRef} width={CANVAS_W} height={CANVAS_H} className="absolute inset-0 w-full h-full" />

      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="absolute inset-0 w-full h-full block">
        {/* Markings */}
        <g style={{ pointerEvents: "none" }} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2">
          <rect x="4" y="4" width="672" height="435.2" />
          <line x1="340" y1="4" x2="340" y2="439.2" strokeDasharray="5 5" />
          <circle cx="340" cy="221.6" r="58.6" />
          <rect x="4" y="92.6" width="105.6" height="258" />
          <rect x="4" y="163" width="35.2" height="117.2" />
          <rect x="570.4" y="92.6" width="105.6" height="258" />
          <rect x="640.8" y="163" width="35.2" height="117.2" />
        </g>

        {/* Zone grid — every zone is a button-sized target */}
        {m.cells.map((c) => {
          const x = PX + c.col * CELL_W;
          const y = PY + c.row * CELL_H;
          const on = m.zone === c.i;
          const hv = m.hoverZone === c.i && !on;
          return (
            <g
              key={c.i}
              style={{ cursor: c.n ? "pointer" : "default" }}
              onClick={() => m.pickZone(c.i)}
              // Mouse only: on touch screens a tap fires pointerenter too, and
              // a hover highlight that sticks after the finger lifts reads as
              // a selection.
              onPointerEnter={(e) => e.pointerType === "mouse" && m.setHoverZone(c.i)}
              onPointerLeave={() => m.setHoverZone(null)}
            >
              <rect
                x={x}
                y={y}
                width={CELL_W}
                height={CELL_H}
                fill={z ? (on ? "rgba(0,0,0,0)" : "rgba(8,12,10,0.55)") : hv ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0)"}
                style={{ transition: "fill 250ms ease" }}
              />
              <rect
                x={x + 3}
                y={y + 3}
                width={CELL_W - 6}
                height={CELL_H - 6}
                rx={6}
                fill="none"
                stroke={on ? "rgba(255,255,255,0.9)" : hv ? "rgba(255,255,255,0.6)" : "rgba(255,255,255,0.10)"}
                strokeWidth={on || hv ? 1.6 : 1}
                strokeDasharray={on || hv ? undefined : "3 5"}
                style={{ pointerEvents: "none", transition: "stroke 250ms ease" }}
              />
            </g>
          );
        })}

        {/* Touch dots — only inside the open zone. Each one counter-scales
            against the pinch zoom, so zooming spreads a cluster apart instead
            of just inflating it; the hit area keeps its finger size too. */}
        {z &&
          z.pts.map((t) => {
            const on = m.selected?.id === t.id;
            const dim = !isDesktop && ((m.act !== null && t.cat !== m.act) || (m.openM !== null && t.mk !== m.openM));
            const cx = PX + (t.sx / 100) * PW;
            const cy = PY + (t.sy / 100) * PH;
            return (
              <g
                key={t.id}
                style={{ cursor: "pointer", ...UNZOOM, transformBox: "fill-box", transformOrigin: "center" }}
                onClick={() => (isDesktop ? m.setSel(t.id) : m.pickTouchMobile(t))}
              >
                {/* Invisible hit area — a 3.6-unit dot is far too small to hit,
                    and on a phone it shrinks to a couple of screen pixels. */}
                <circle cx={cx} cy={cy} r={isDesktop ? 9 : 18} fill="rgba(0,0,0,0)" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={on ? (isDesktop ? 6 : 8) : isDesktop ? 3.6 : 5.5}
                  fill={on ? CAT_COLOUR[t.cat] : "#fff"}
                  stroke={on ? "#fff" : "rgba(0,0,0,0.5)"}
                  strokeWidth={1.5}
                  opacity={dim ? 0.25 : 1}
                  style={{ pointerEvents: "none", transition: "opacity 250ms ease" }}
                />
              </g>
            );
          })}
      </svg>

      {/* Zone labels + hover pill, in HTML so the text stays crisp and
          doesn't scale with the SVG. */}
      <div className="absolute inset-0 pointer-events-none">
        {m.cells.map((c) => {
          const x = PX + c.col * CELL_W;
          const y = PY + c.row * CELL_H;
          const on = m.zone === c.i;
          const hv = m.hoverZone === c.i && !on && c.n > 0;
          return (
            <div key={c.i}>
              {c.n > 0 && (
                <span
                  className="absolute font-mono font-extrabold leading-none text-white text-[10px] lg:text-[12px]"
                  style={{
                    left: `${((x + 10) / VB_W) * 100}%`,
                    top: `${((y + 8) / VB_H) * 100}%`,
                    opacity: z && !on ? 0.2 : 0.35 + 0.6 * c.rel,
                    ...UNZOOM,
                    transformOrigin: "0 0",
                  }}
                >
                  {Math.round(c.share * 100)}%
                </span>
              )}
              {hv && !z && (
                <span
                  className="hidden lg:block absolute -translate-x-1/2 whitespace-nowrap rounded-full px-[11px] py-[5px] text-[10.5px] font-semibold leading-none text-white"
                  style={{
                    left: `${((x + CELL_W / 2) / VB_W) * 100}%`,
                    top: `${((y + CELL_H - 32) / VB_H) * 100}%`,
                    background: "rgba(12,12,18,0.9)",
                    border: "1px solid rgba(255,255,255,0.14)",
                    ...UNZOOM,
                    transformOrigin: "50% 0",
                  }}
                >
                  {c.n} {c.n === 1 ? "touch" : "touches"} ›
                </span>
              )}
            </div>
          );
        })}
      </div>
    </PinchZoom>
  );
}

/* ─── Legend + hint ─── */
function Legend({ m }: { m: HeatmapModel }) {
  const open = m.zSel !== null;
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 px-1">
      <span className="text-[10.5px] font-medium leading-none" style={{ color: ink(0.4) }}>Low</span>
      <span
        className="w-[70px] h-1.5 rounded-full"
        style={{ background: "linear-gradient(90deg,#2e8b3a,#8cc63f,#e6e236,#f39c1e,#e0201b)" }}
      />
      <span className="text-[10.5px] font-medium leading-none" style={{ color: ink(0.4) }}>High</span>
      <span className="hidden lg:block w-px h-3" style={{ background: ink(0.1) }} />
      {/* On a phone the hint wraps to its own line under the legend. */}
      <span className="order-last basis-full lg:order-none lg:basis-auto text-[10.5px] font-medium leading-[1.3]" style={{ color: ink(0.5) }}>
        <span className="lg:hidden">{open ? "Tap a dot to see that touch" : "Tap a zone to see its touches"}</span>
        <span className="hidden lg:inline">
          {open ? "Click a dot or a row to open that touch" : "Hover a zone · click to list its touches"}
        </span>
      </span>
      <div className="flex-1" />
      <span className="flex-none font-mono text-[12px] tracking-[1.2px] uppercase whitespace-nowrap" style={{ color: ink(0.25) }}>
        Attack ▸
      </span>
    </div>
  );
}

/* ─── Rail: nothing open — rank the busiest zones ─── */
function BusiestZones({ m }: { m: HeatmapModel }) {
  const total = m.visible.length || 1;
  const lead = m.top[0]?.n || 1;
  return (
    <div className="flex flex-col gap-3">
      <span className="font-mono text-[9.5px] tracking-[2px] uppercase" style={{ color: ink(0.3) }}>
        Busiest zones
      </span>
      <span className="text-[12px] leading-normal" style={{ color: ink(0.45) }}>
        Pick a zone here or on the pitch to see every touch inside it.
      </span>
      <div className="flex flex-col gap-1.5">
        {m.top.map((z) => (
          <button
            key={z.i}
            type="button"
            onClick={() => m.pickZone(z.i)}
            className="flex flex-col gap-[7px] px-3 py-2.5 rounded-[10px] text-left transition-all duration-300 hover:bg-[rgba(var(--fs-ink-rgb),0.03)]"
            style={{ border: `1px solid ${ink(0.06)}` }}
          >
            <span className="flex items-center gap-2 w-full">
              <span className="text-[12px] font-semibold leading-none" style={{ color: ink(0.85) }}>{z.name}</span>
              <span className="flex-1" />
              <span className="font-mono font-extrabold text-[11px]" style={{ color: ink(0.8) }}>
                {Math.round((z.n / total) * 100)}%
              </span>
              <span className="text-[12px] font-semibold leading-none" style={{ color: ink(0.3) }}>›</span>
            </span>
            <span className="block h-[3px] w-full rounded-full" style={{ background: ink(0.05) }}>
              <span className="block h-full rounded-full" style={{ width: `${Math.round((z.n / lead) * 100)}%`, background: ink(0.45) }} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ─── Rail: a zone is open ─── */
function ZonePanel({ m }: { m: HeatmapModel }) {
  const z = m.zSel!;
  const total = m.visible.length || 1;
  return (
    <div className="flex flex-col gap-3 min-w-0">
      <button type="button" onClick={m.backToZones} className="flex items-center gap-1.5 w-max">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ink(0.5)} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
        <span className="font-mono text-[9.5px] tracking-[2px] uppercase whitespace-nowrap" style={{ color: ink(0.4) }}>
          All zones
        </span>
      </button>

      <div className="flex items-baseline gap-2">
        <span className="text-[15px] font-extrabold leading-[1.2]" style={{ color: ink(0.92) }}>{z.name}</span>
        <span className="flex-1" />
        <span className="font-mono font-black text-[15px]" style={{ color: ink(0.88) }}>{z.n}</span>
        <span className="font-mono text-[9px]" style={{ color: ink(0.35) }}>
          {Math.round((z.n / total) * 100)}% of touches
        </span>
      </div>

      {/* A filter change keeps the zone open, so it can leave it empty
          (e.g. Shots in your own box). Say so instead of showing a bare list. */}
      {z.n === 0 && (
        <span className="text-[12px] leading-normal" style={{ color: ink(0.45) }}>
          No touches in this zone for the current filters.
        </span>
      )}

      {/* Phone: tap a dot, then walk a timeline. Desktop: one flat list. Both
          are mounted and the seam is CSS, as everywhere else on this page. */}
      <div className="lg:hidden">
        <ZoneTimeline m={m} />
      </div>
      <div className="hidden lg:flex flex-col gap-3 min-w-0">
        <ZoneList m={m} />
      </div>
    </div>
  );
}

function DetailRows({ rows }: { rows: { k: string; v: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
      {rows.map((r) => (
        <div key={r.k} className="flex flex-col gap-[3px] min-w-0">
          <span className="font-mono text-[8.5px] tracking-[1.2px] uppercase" style={{ color: ink(0.3) }}>{r.k}</span>
          <span className="text-[11.5px] font-semibold leading-[1.25]" style={{ color: ink(0.85) }}>{r.v}</span>
        </div>
      ))}
    </div>
  );
}

type Detail = NonNullable<ReturnType<HeatmapModel["detail"]>>;

/** The phone rail's card before a touch is picked: the same frame and rows as
 *  TouchCard, values dashed out, so the rail holds its height and picking a
 *  touch fills the card in instead of pushing the page down. */
const EMPTY_ROWS = ["Action", "Outcome", "Zone", "Match"].map((k) => ({ k, v: "—" }));

/** The open touch — title, minute, match, then its detail rows. `det: null`
 *  is the placeholder. */
function TouchCard({ det }: { det: Detail | null }) {
  return (
    <div
      className="rounded-[10px] p-3 flex flex-col gap-2.5"
      style={{ border: `1px ${det ? "solid" : "dashed"} ${ink(0.1)}`, background: det ? ink(0.035) : "transparent" }}
    >
      <div className="flex items-center gap-2">
        <span
          className="w-[9px] h-[9px] rounded-full"
          style={det ? { background: det.col } : { border: `1.5px solid ${ink(0.25)}` }}
        />
        <span className="text-[13.5px] font-extrabold leading-none" style={{ color: ink(det ? 0.92 : 0.6) }}>
          {det ? det.title : "Tap any touch on the pitch"}
        </span>
        <span className="flex-1" />
        <span className="font-mono font-black text-[13px]" style={{ color: ink(det ? 0.85 : 0.25) }}>
          {det ? det.min : "—"}
        </span>
      </div>
      <div className="flex items-center gap-[7px] min-h-4">
        {det?.badge && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={det.badge} alt="" width={16} height={16} crossOrigin="anonymous" className="w-4 h-4 object-contain shrink-0" />
        )}
        <span className="text-[11px] leading-none" style={{ color: ink(det ? 0.55 : 0.4) }}>
          {det ? det.match : "…or step through this zone with ‹ ›"}
        </span>
      </div>
      <div className="pt-[9px]" style={{ borderTop: rule }}>
        <DetailRows rows={det ? det.rows : EMPTY_ROWS} />
      </div>
    </div>
  );
}

/* "Same match" timeline — every touch in `pool` from the open touch's match,
 * laid on 0′–90′ (the defensive map's strip). The chevrons at either end walk
 * all of `pool`, newest match first, and cross into the next match when this
 * one runs out, so one tap — or none, › starts at the first touch — reads the
 * whole zone. `compact` is the desktop rail's smaller buttons. */
function SameMatchStrip({ m, pool, compact = false }: { m: HeatmapModel; pool: Touch[]; compact?: boolean }) {
  const nav = m.navIn(pool);
  const pts = m.openM ? pool.filter((t) => t.mk === m.openM) : [];
  const cols = compact ? "28px minmax(0,1fr) 28px" : "44px minmax(0,1fr) 44px";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2.5">
        <span className="min-w-0 truncate font-mono text-[9.5px] tracking-[0.2em] uppercase" style={{ color: ink(0.3) }}>
          Same match{m.openMatch ? ` · vs ${m.openMatch.opponentShort}` : ""}
        </span>
        <span className="flex-none font-mono text-[10px]" style={{ color: ink(0.45) }}>{nav.pos}</span>
      </div>

      <div className="grid items-center gap-1.5" style={{ gridTemplateColumns: cols }}>
        <NavButton dir={-1} onClick={() => nav.go(-1)} tall={!compact} />
        <div
          className={`relative rounded-lg ${compact ? "h-[34px]" : "h-10"}`}
          style={{ background: ink(0.025), border: `1px solid ${ink(0.05)}` }}
        >
          <div className="absolute left-1/2 top-1.5 bottom-1.5 w-px" style={{ background: ink(0.08) }} />
          {pts.map((t) => {
            const on = t.id === m.selected?.id;
            const col = CAT_COLOUR[t.cat];
            // Hollow for a failed touch, as the defensive map draws a lost duel.
            const failed = t.raw.outcome === "Unsuccessful";
            return (
              <button
                key={t.id}
                type="button"
                aria-label={`${m.rowLabel(t)} ${t.raw.minute}'`}
                onClick={() => m.setSel(t.id)}
                className="absolute top-1/2 w-6 h-6 -mt-3 -ml-3 flex items-center justify-center rounded-full transition-all duration-300"
                style={{
                  left: `${3 + (Math.min(t.raw.minute, 90) / 90) * 94}%`,
                  background: on ? `${col}33` : "transparent",
                  boxShadow: on ? `0 0 0 1px ${col}80` : undefined,
                  opacity: on ? 1 : 0.75,
                  zIndex: on ? 1 : undefined,
                }}
              >
                <span
                  className="rounded-full"
                  style={{
                    width: on ? 10 : 8,
                    height: on ? 10 : 8,
                    background: failed ? "transparent" : col,
                    border: failed ? `1.5px solid ${col}` : undefined,
                  }}
                />
              </button>
            );
          })}
        </div>
        <NavButton dir={1} onClick={() => nav.go(1)} tall={!compact} />
      </div>

      <div className="grid gap-1.5" style={{ gridTemplateColumns: cols }}>
        <span />
        <div className="flex justify-between font-mono text-[9px]" style={{ color: ink(0.3) }}>
          <span>0&apos;</span>
          <span>HT</span>
          <span>90&apos;</span>
        </div>
        <span />
      </div>
    </div>
  );
}

/* Desktop zone rail — category mix, the open touch over its match timeline,
 * then every touch. */
function ZoneList({ m }: { m: HeatmapModel }) {
  const det = m.detail(m.selected);
  return (
    <>
      {!det && (
        <div className="flex flex-wrap gap-[5px]">
          {m.mix.map(([cat, n]) => (
            <span key={cat} className="flex items-center gap-[5px] px-2 py-1 rounded-full" style={{ background: ink(0.04) }}>
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: CAT_COLOUR[cat] }} />
              <span className="text-[10.5px] font-medium leading-none" style={{ color: ink(0.6) }}>{CAT_LABEL[cat]}</span>
              <span className="font-mono text-[9.5px] font-extrabold" style={{ color: ink(0.8) }}>{n}</span>
            </span>
          ))}
        </div>
      )}

      {det && (
        <>
          <TouchCard det={det} />
          <SameMatchStrip m={m} pool={m.zoneRows} compact />
        </>
      )}

      <div
        className="flex flex-col overflow-y-auto transition-[max-height] duration-[250ms]"
        style={{ maxHeight: det ? 150 : 260, borderTop: rule, scrollbarWidth: "thin" }}
      >
        {m.zoneRows.map((t) => {
          const on = m.selected?.id === t.id;
          const opp = m.matchOptions.find((o) => o.key === t.mk);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => m.setSel(t.id)}
              className="flex items-center gap-[9px] px-1.5 py-2 rounded-md text-left hover:bg-[rgba(var(--fs-ink-rgb),0.03)]"
              style={{ borderBottom: `1px solid ${ink(0.035)}`, background: on ? ink(0.06) : undefined }}
            >
              <span className="w-7 font-mono font-extrabold text-[10.5px]" style={{ color: ink(0.7) }}>{t.raw.minute}&apos;</span>
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: CAT_COLOUR[t.cat] }} />
              <span className="flex-1 min-w-0 text-[11.5px] font-semibold leading-none truncate" style={{ color: ink(0.8) }}>
                {m.rowLabel(t)}
              </span>
              {opp && (
                <span className="text-[10.5px] leading-none whitespace-nowrap" style={{ color: ink(0.35) }}>
                  vs {opp.opponentShort}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}

/* Phone zone rail — action chips, then the touch card over its match
 * timeline. Both are always there: before a dot is tapped the card is a
 * dashed placeholder and the timeline is empty, its › ready to start the walk.
 * This replaced a list grouped by match, which grew a row per fixture all
 * season. */
function ZoneTimeline({ m }: { m: HeatmapModel }) {
  const acts: [Touch["cat"] | null, number][] = [
    [null, m.zoneRows.length],
    ...m.mix,
  ];

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <ScrollFade className="flex gap-[5px] overflow-x-auto hide-scrollbar">
        {acts.map(([cat, n]) => {
          const on = m.act === cat;
          return (
            <button
              key={cat ?? "all"}
              type="button"
              onClick={() => m.pickAct(cat)}
              className="shrink-0 flex items-center gap-1.5 h-[34px] px-3 rounded-full transition-all duration-[250ms]"
              style={chip(on)}
            >
              {cat && <span className="w-1.5 h-1.5 rounded-full" style={{ background: CAT_COLOUR[cat] }} />}
              {/* Baseline-aligned pair; the dot stays centred on the pill. */}
              <span className="flex items-baseline gap-1.5">
                <span className="text-[12px] font-semibold leading-none whitespace-nowrap" style={{ color: on ? ink(1) : ink(0.5) }}>
                  {cat ? CAT_LABEL[cat] : "All"}
                </span>
                <span className="font-mono text-[10px] font-extrabold leading-none" style={{ color: on ? ink(0.6) : ink(0.25) }}>{n}</span>
              </span>
            </button>
          );
        })}
      </ScrollFade>

      {/* An empty zone already says so in ZonePanel. */}
      {m.actPool.length > 0 && (
        <>
          <TouchCard det={m.detail(m.selected)} />
          <SameMatchStrip m={m} pool={m.actPool} />
        </>
      )}
    </div>
  );
}

function NavButton({ dir, onClick, tall = false }: { dir: -1 | 1; onClick: () => void; tall?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir < 0 ? "Previous touch" : "Next touch"}
      className={`flex items-center justify-center rounded-lg ${tall ? "h-10 w-11" : "h-7 w-7"}`}
      style={{ background: ink(0.05) }}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={ink(0.7)} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={dir < 0 ? "m15 18-6-6 6-6" : "m9 6 6 6-6 6"} />
      </svg>
    </button>
  );
}
