"use client";

import { VenueIcon } from "./venue-icon";
import {
  ACTION,
  LOST,
  PH,
  PW,
  PX,
  PY,
  VB_H,
  VB_W,
  WON,
  pct,
  sx,
  sy,
  zoneName,
  type DefensiveMapModel,
  type Item,
} from "./use-defensive-map-model";

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;

/* ─── One action symbol, in its own −8…8 box ─── */
export function ActionSymbol({
  path,
  rot,
  fill,
  stroke = "none",
  strokeWidth = 0,
  size,
}: {
  path: string;
  rot: string;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  size: number;
}) {
  return (
    <svg width={size} height={size} viewBox="-8 -8 16 16" className="shrink-0 overflow-visible">
      <path d={path} transform={rot} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  );
}

/** Filled when won, a tinted outline when lost — the map's one outcome code. */
function shapeFor(a: Item, scale: number) {
  const t = ACTION[a.type];
  return {
    d: t.path,
    transform: `translate(${sx(a.x).toFixed(1)} ${sy(a.y).toFixed(1)}) scale(${scale}) ${t.rot}`,
    fill: a.ok ? t.col : `${t.col}1f`,
    stroke: a.ok ? "rgba(0,0,0,0.55)" : t.col,
    strokeWidth: (a.ok ? 1 : 1.6) / scale,
  };
}

/* ─── Full pitch with every action, plus the selection / hover callouts ─── */
export function DefensivePitch({ model }: { model: DefensiveMapModel }) {
  const { list, selected, hovered, select, setHovId } = model;

  const callout = (a: Item, gap: number, hint: string, desktopOnly: boolean) => {
    const t = ACTION[a.type];
    const x = sx(a.x);
    const y = sy(a.y);
    const flip = x > 470;
    const ty = y < 40 ? "0%" : y > 400 ? "-100%" : "-50%";
    return (
      <div
        key={`${a.id}-${gap}`}
        className={`${desktopOnly ? "hidden lg:flex" : "flex"} absolute pointer-events-none items-center gap-2 px-2.5 py-[7px] rounded-lg whitespace-nowrap z-[2]`}
        style={{
          left: `${(x / VB_W) * 100}%`,
          top: `${(y / VB_H) * 100}%`,
          transform: `translate(${flip ? `calc(-100% - ${gap}px)` : `${gap}px`},${ty})`,
          background: "rgba(12,12,18,0.88)",
          backdropFilter: "blur(20px)",
          border: "1px solid rgba(255,255,255,0.08)",
          boxShadow: "0 6px 20px rgba(0,0,0,0.4)",
        }}
      >
        <ActionSymbol
          path={t.path}
          rot={t.rot}
          size={11}
          fill={a.ok ? t.col : "none"}
          stroke={t.col}
          strokeWidth={a.ok ? 0 : 1.6}
        />
        <span className="text-[11.5px] font-bold leading-none text-white/[0.92]">{t.one}</span>
        <span className="font-mono font-extrabold text-[11px] leading-none text-white/60">{a.minute}&apos;</span>
        {hint && (
          <span className="text-[10.5px] font-medium leading-none text-white/40 pl-2 border-l border-white/10">
            {hint}
          </span>
        )}
      </div>
    );
  };

  const sel = selected ? { x: sx(selected.x), y: sy(selected.y), col: ACTION[selected.type].col } : null;

  return (
    <div
      className="relative rounded-[10px] overflow-hidden"
      style={{ aspectRatio: `${VB_W} / ${VB_H}`, background: "#0a0a0a", border: "1px solid rgba(255,255,255,0.06)" }}
    >
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className="absolute inset-0 w-full h-full block"
        onClick={() => selected && select(null)}
      >
        <g pointerEvents="none" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={1.2}>
          <rect x={PX} y={PY} width={PW} height={PH} rx={2} />
          <line x1={340} y1={PY} x2={340} y2={PY + PH} />
          <circle cx={340} cy={221.6} r={58.6} />
          <circle cx={340} cy={221.6} r={1.8} fill="rgba(255,255,255,0.12)" />
          <rect x={4} y={92.6} width={105.6} height={258} />
          <rect x={4} y={163} width={35.2} height={117.2} />
          <rect x={570.4} y={92.6} width={105.6} height={258} />
          <rect x={640.8} y={163} width={35.2} height={117.2} />
          {/* Thirds, faintly — the rail's "By third" bar splits on these. */}
          <line x1={228} y1={PY} x2={228} y2={PY + PH} stroke="rgba(255,255,255,0.035)" strokeDasharray="3 6" />
          <line x1={452} y1={PY} x2={452} y2={PY + PH} stroke="rgba(255,255,255,0.035)" strokeDasharray="3 6" />
        </g>

        {sel && (
          <g pointerEvents="none">
            <line x1={sel.x} y1={PY} x2={sel.x} y2={PY + PH} stroke={sel.col} strokeOpacity={0.25} strokeDasharray="2 4" />
            <line x1={PX} y1={sel.y} x2={PX + PW} y2={sel.y} stroke={sel.col} strokeOpacity={0.25} strokeDasharray="2 4" />
          </g>
        )}

        {list.map((a) => {
          if (a === selected) return null;
          const s = shapeFor(a, a === hovered ? 1.35 : 1);
          return (
            <g
              key={a.id}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                select(a.id);
              }}
              onMouseEnter={() => setHovId(a.id)}
              onMouseLeave={() => setHovId(null)}
            >
              {/* Bigger hit target on touch, where the pitch renders small. */}
              <circle cx={sx(a.x)} cy={sy(a.y)} r={20} fill="transparent" className="lg:hidden" />
              <circle cx={sx(a.x)} cy={sy(a.y)} r={12} fill="transparent" className="hidden lg:inline" />
              <path
                {...s}
                strokeLinejoin="round"
                opacity={selected ? 0.3 : a.ok ? 1 : 0.9}
                pointerEvents="none"
                style={{ transition: "opacity 300ms ease" }}
              />
            </g>
          );
        })}

        {selected && sel && (
          <g pointerEvents="none">
            <circle cx={sel.x} cy={sel.y} r={19} fill={`${sel.col}1a`} stroke={sel.col} strokeWidth={1.5} />
            <circle cx={sel.x} cy={sel.y} r={19} fill="none" stroke={sel.col} strokeWidth={1.2}>
              <animate attributeName="r" values="19;30" dur="2s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.6;0" dur="2s" repeatCount="indefinite" />
            </circle>
            <path {...shapeFor(selected, 1.7)} strokeLinejoin="round" />
          </g>
        )}
      </svg>

      {selected && callout(selected, 28, selected.ok ? "Won" : "Lost", false)}
      {hovered && hovered !== selected && callout(hovered, 16, selected ? "" : "Click for details", true)}
    </div>
  );
}

/* ─── Symbol key: win-rate rings for contested actions, counts for the rest ───
 * Only tackles and aerials can be lost (ACTION[k].contested). Interceptions,
 * clearances and recoveries are always recorded as won, so a ring for them
 * would read 100% forever; they get a plain count tile instead. All five stay
 * in the key — it is the only place the pitch's symbols are explained — and
 * all five still filter the pitch on click. */
const RING_C = 2 * Math.PI * 16;

export function KeyRings({ model }: { model: DefensiveMapModel }) {
  const { rings, setType } = model;
  const contested = rings.filter((k) => k.contested);
  const uncontested = rings.filter((k) => !k.contested);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        {contested.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setType(k.on ? "all" : k.id)}
            className="flex flex-col items-center gap-2 pt-3 pb-2.5 px-2 rounded-[10px] cursor-pointer transition-all duration-300 hover:bg-[rgba(var(--fs-ink-rgb),0.03)]"
            style={{
              background: k.on ? ink(0.05) : "transparent",
              border: `1px solid ${k.on ? `${k.col}60` : ink(0.04)}`,
            }}
          >
            <div className="relative w-16 h-16">
              <svg width={64} height={64} viewBox="0 0 40 40" className="-rotate-90">
                <circle cx={20} cy={20} r={16} fill="none" stroke={ink(0.06)} strokeWidth={3.2} />
                <circle
                  cx={20}
                  cy={20}
                  r={16}
                  fill="none"
                  stroke={k.col}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                  strokeDasharray={`${(k.frac * RING_C).toFixed(1)} ${RING_C.toFixed(1)}`}
                  style={{ transition: "stroke-dasharray 600ms ease" }}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="font-mono font-black text-[14px]" style={{ color: ink(0.95) }}>
                  {k.pct}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <ActionSymbol path={k.path} rot={k.rot} fill={k.col} size={10} />
              <span className="text-[11.5px] font-semibold leading-none" style={{ color: ink(0.85) }}>
                {k.label}
              </span>
            </div>
            <span className="font-mono text-[9.5px]" style={{ color: ink(0.4) }}>
              {k.n ? `${k.won}/${k.n} won` : "none"}
            </span>
          </button>
        ))}
      </div>

      {/* Three tiles across on a phone; in the 300px desktop rail three tiles
            truncate the names, so they become full-width rows there. */}
        <div className="grid grid-cols-3 lg:grid-cols-1 gap-1.5">
        {uncontested.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setType(k.on ? "all" : k.id)}
            className="flex flex-col items-center gap-1.5 pt-2.5 pb-2 px-1.5 lg:flex-row lg:justify-between lg:gap-2 lg:px-3 lg:py-2 rounded-[10px] min-w-0 cursor-pointer transition-all duration-300 hover:bg-[rgba(var(--fs-ink-rgb),0.03)]"
            style={{
              background: k.on ? ink(0.05) : "transparent",
              border: `1px solid ${k.on ? `${k.col}60` : ink(0.04)}`,
            }}
          >
            <span className="font-mono font-black text-[16px] lg:text-[14px] leading-none tabular-nums lg:order-last" style={{ color: ink(0.95) }}>
              {k.n}
            </span>
            <span className="flex items-center gap-1 max-w-full min-w-0">
              <ActionSymbol path={k.path} rot={k.rot} fill={k.col} size={10} />
              <span className="text-[11px] font-semibold leading-none truncate" style={{ color: ink(0.85) }}>
                {k.label}
              </span>
            </span>
          </button>
        ))}
      </div>

      <span className="text-[10px] leading-snug" style={{ color: ink(0.35) }}>
        Interceptions, clearances and recoveries always count as won, so they show a count, not a win rate.
      </span>
    </div>
  );
}

/* ─── Share of the drawn actions in each third ─── */
export function ThirdsBar({ model }: { model: DefensiveMapModel }) {
  const shades = [0.06, 0.11, 0.18];
  return (
    <div className="flex flex-col gap-2 pt-3" style={{ borderTop: `1px solid ${ink(0.05)}` }}>
      <span className="font-mono text-[9.5px] tracking-[0.2em] uppercase" style={{ color: ink(0.3) }}>
        By third
      </span>
      <div className="flex h-[22px] rounded-md overflow-hidden gap-0.5">
        {model.thirds.map((z, i) => (
          <div
            key={i}
            className="grow-0 shrink-0 min-w-7 flex items-center justify-center transition-all duration-500"
            style={{ flexBasis: z.w, background: ink(shades[i]) }}
          >
            <span className="font-mono font-extrabold text-[10px]" style={{ color: ink(0.85) }}>
              {z.n}
            </span>
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] leading-none" style={{ color: ink(0.35) }}>
        <span>Defensive</span>
        <span>Middle</span>
        <span>Attacking</span>
      </div>
    </div>
  );
}

/* ─── Selected action: card, same-match timeline, prev / next ─── */
export function ActionDetail({ model, action }: { model: DefensiveMapModel; action: Item }) {
  const { list, items, matchByKey, matchLabel, select, step, reveal } = model;
  const t = ACTION[action.type];
  const match = matchByKey.get(action.matchKey);

  const ofType = items.filter((a) => a.type === action.type);
  const sameMatch = items.filter((a) => a.matchKey === action.matchKey);
  const sameMatchOfType = sameMatch.filter((a) => a.type === action.type);
  const rows = [
    { k: "Zone", v: zoneName(action) },
    { k: `${t.label} · all matches`, v: `${pct(ofType.filter((a) => a.ok).length, ofType.length)} won` },
    { k: "Half", v: action.minute <= 45 ? "First half" : "Second half" },
    { k: `${t.label} · this match`, v: `${sameMatchOfType.filter((a) => a.ok).length}/${sameMatchOfType.length} won` },
  ];

  const navBtn =
    "flex-1 h-[34px] rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-300 hover:bg-[rgba(var(--fs-ink-rgb),0.03)]";

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => select(null)} className="flex items-center gap-1.5 cursor-pointer">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={ink(0.5)} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span className="font-mono text-[9.5px] tracking-[0.2em] uppercase" style={{ color: ink(0.4) }}>
            Symbol key
          </span>
        </button>
        <span className="font-mono text-[10px]" style={{ color: ink(0.4) }}>
          {list.indexOf(action) + 1} of {list.length}
        </span>
      </div>

      <div
        className="rounded-xl p-3.5 flex flex-col gap-3"
        style={{
          border: `1px solid ${t.col}50`,
          background: `linear-gradient(160deg, ${t.col}1c, ${ink(0.015)} 60%)`,
          boxShadow: `inset 0 1px 0 ${ink(0.05)}, 0 0 20px ${t.col}15`,
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-[10px] flex items-center justify-center shrink-0"
            style={{ background: "rgba(0,0,0,0.35)", border: `1px solid ${t.col}50` }}
          >
            <ActionSymbol
              path={t.path}
              rot={t.rot}
              size={24}
              fill={action.ok ? t.col : `${t.col}1f`}
              stroke={t.col}
              strokeWidth={action.ok ? 0 : 1.4}
            />
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-[5px]">
            <span className="text-[16px] font-extrabold leading-none" style={{ color: ink(0.94) }}>
              {t.one}
            </span>
            <span
              className="self-start px-[7px] py-[3px] rounded-full font-mono font-bold text-[9.5px] leading-none tracking-[0.1em] uppercase"
              style={{ color: action.ok ? WON : LOST, background: `${action.ok ? WON : LOST}1f` }}
            >
              {action.ok ? "Won" : "Lost"}
            </span>
          </div>
          <span className="font-mono font-black text-[22px]" style={{ color: ink(0.9) }}>
            {action.minute}&apos;
          </span>
        </div>

        {match && (
          <div className="flex items-center gap-[7px]">
            {match.badgeUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={match.badgeUrl} alt="" width={16} height={16} crossOrigin="anonymous" className="w-4 h-4 object-contain shrink-0" />
            ) : (
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: ink(0.2) }} />
            )}
            <span className="flex-1 min-w-0 text-[11.5px] truncate" style={{ color: ink(0.55) }}>
              {matchLabel(match)} · {match.dateLabel}
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-x-3.5 gap-y-3 pt-[11px]" style={{ borderTop: `1px solid ${ink(0.06)}` }}>
          {rows.map((r) => (
            <div key={r.k} className="flex flex-col gap-1 min-w-0">
              <span className="font-mono text-[8.5px] tracking-[0.12em] uppercase" style={{ color: ink(0.3) }}>
                {r.k}
              </span>
              <span className="text-[12px] font-semibold leading-tight" style={{ color: ink(0.86) }}>
                {r.v}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="font-mono text-[9.5px] tracking-[0.2em] uppercase" style={{ color: ink(0.3) }}>
          Same match{match ? ` · vs ${match.opponentShort}` : ""}
        </span>
        <div className="relative h-[34px] rounded-lg" style={{ background: ink(0.025), border: `1px solid ${ink(0.05)}` }}>
          <div className="absolute left-1/2 top-1.5 bottom-1.5 w-px" style={{ background: ink(0.08) }} />
          {sameMatch.map((a) => {
            const at = ACTION[a.type];
            const on = a === action;
            const visible = list.includes(a);
            return (
              <button
                key={a.id}
                type="button"
                aria-label={`${at.one} ${a.minute}'`}
                onClick={() => reveal(a)}
                className="absolute top-1/2 w-[18px] h-[18px] -mt-[9px] -ml-[9px] flex items-center justify-center rounded-full cursor-pointer transition-all duration-300"
                style={{
                  left: `${3 + (Math.min(a.minute, 90) / 90) * 94}%`,
                  background: on ? `${at.col}33` : "transparent",
                  opacity: on ? 1 : visible ? 0.75 : 0.25,
                }}
              >
                <ActionSymbol path={at.path} rot={at.rot} size={11} fill={a.ok ? at.col : "none"} stroke={at.col} strokeWidth={a.ok ? 0 : 1.6} />
              </button>
            );
          })}
        </div>
        <div className="flex justify-between font-mono text-[9px]" style={{ color: ink(0.3) }}>
          <span>0&apos;</span>
          <span>HT</span>
          <span>90&apos;</span>
        </div>
      </div>

      <div className="flex items-center gap-2" style={{ color: ink(0.65) }}>
        <button type="button" onClick={() => step(-1)} className={navBtn} style={{ border: `1px solid ${ink(0.08)}` }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span className="text-[11px] font-semibold leading-none">Previous</span>
        </button>
        <button type="button" onClick={() => step(1)} className={navBtn} style={{ border: `1px solid ${ink(0.08)}` }}>
          <span className="text-[11px] font-semibold leading-none">Next</span>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </div>
    </div>
  );
}

/* ─── Fixture chips: crest, short name, venue ─── */
export function MatchChips({ model }: { model: DefensiveMapModel }) {
  const { matchOptions, matchSel, setMatch, neutralVenue } = model;

  const chip = (on: boolean) => ({
    background: on ? ink(0.1) : "transparent",
    border: `1px solid ${on ? ink(0.22) : ink(0.07)}`,
  });

  return (
    <>
      <button
        type="button"
        onClick={() => setMatch("all")}
        className="shrink-0 flex items-center px-2.5 py-1.5 rounded-full cursor-pointer transition-all duration-300"
        style={chip(matchSel === "all")}
      >
        <span className="text-[12px] font-semibold whitespace-nowrap" style={{ color: matchSel === "all" ? ink(0.95) : ink(0.5) }}>
          All matches
        </span>
      </button>
      {matchOptions.map((m) => {
        const on = matchSel === m.key;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => setMatch(on ? "all" : m.key)}
            className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full cursor-pointer transition-all duration-300"
            style={chip(on)}
          >
            {/* Crest 20×20, venue icon 16×16 — house sizes for filter chips. */}
            {m.badgeUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={m.badgeUrl} alt="" width={20} height={20} crossOrigin="anonymous" className="w-5 h-5 object-contain shrink-0" />
            ) : (
              <span className="w-5 h-5 rounded-full shrink-0" style={{ background: ink(0.1) }} />
            )}
            <span className="text-[12px] font-semibold whitespace-nowrap" style={{ color: on ? ink(0.95) : ink(0.6) }}>
              {m.opponentShort}
            </span>
            {!neutralVenue && <VenueIcon venue={m.venue} on={on} size={16} />}
            <span className="font-mono text-[10px] whitespace-nowrap" style={{ color: ink(0.3) }}>
              {m.dateLabel}
            </span>
          </button>
        );
      })}
    </>
  );
}
