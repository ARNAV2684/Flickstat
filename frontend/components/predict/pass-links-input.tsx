"use client";

import { useId, useState } from "react";
import type { LineupPlayer, PassLinksPayload } from "@/types/prediction";

interface TeamInfo {
  name: string;
  color: string;
  players: LineupPlayer[];
  formation?: string | null;
}

const MAX_PAIRS = 3;

// SVG pitch geometry (per team).
const W = 320;
const H = 248;
const PAD_X = 30;
const PAD_TOP = 30;
const PAD_BOTTOM = 38;

/** Coarse line → vertical band (0 = forwards at top, 3 = GK at bottom). */
function band(pos?: string): number {
  switch ((pos ?? "M").toUpperCase()) {
    case "F": return 0;
    case "M": return 1;
    case "D": return 2;
    case "G": return 3;
    default: return 1;
  }
}

function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : name;
}

/** Sorted-lowercase key so a pair is order-independent (matches scoring). */
function pairKey(a: string, b: string): string {
  return [a, b].map((s) => s.trim().toLowerCase()).sort().join("|");
}

export function PassLinksInput({
  value,
  onChange,
  home,
  away,
}: {
  value: PassLinksPayload;
  onChange: (v: PassLinksPayload) => void;
  home: TeamInfo;
  away: TeamInfo;
}) {
  const haveLineups = home.players.length > 0 && away.players.length > 0;

  if (!haveLineups) {
    return (
      <p className="rounded-lg border border-dashed border-white/[0.08] bg-white/[0.01] p-3 text-[12px] text-white/45">
        The starting XIs aren&apos;t announced yet. This opens once lineups drop
        (about an hour before kickoff).
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-[12px] text-white/50">
        Tap two players to draw a passing link — pick up to {MAX_PAIRS} per team.
      </p>
      <TeamPitch
        team={home}
        pairs={value.home}
        onChange={(pairs) => onChange({ ...value, home: pairs })}
      />
      <TeamPitch
        team={away}
        pairs={value.away}
        onChange={(pairs) => onChange({ ...value, away: pairs })}
      />
    </div>
  );
}

function TeamPitch({
  team,
  pairs,
  onChange,
}: {
  team: TeamInfo;
  pairs: [string, string][];
  onChange: (pairs: [string, string][]) => void;
}) {
  const [armed, setArmed] = useState<string | null>(null);
  const gid = useId().replace(/[:]/g, "");
  const c = team.color;

  // Layout: group by band, spread each band across the width.
  const byBand = new Map<number, LineupPlayer[]>();
  for (const p of team.players) {
    const b = band(p.pos);
    if (!byBand.has(b)) byBand.set(b, []);
    byBand.get(b)!.push(p);
  }
  const bands = [...byBand.keys()].sort((a, b) => a - b);
  const nodes = new Map<string, { x: number; y: number; p: LineupPlayer }>();
  const byName = new Map<string, { x: number; y: number; p: LineupPlayer }>();
  bands.forEach((b, bi) => {
    const row = byBand.get(b)!;
    const y =
      PAD_TOP +
      (bands.length === 1 ? 0.5 : bi / (bands.length - 1)) * (H - PAD_TOP - PAD_BOTTOM);
    row.forEach((p, i) => {
      const x = PAD_X + ((i + 0.5) / row.length) * (W - 2 * PAD_X);
      const node = { x, y, p };
      nodes.set(p.id, node);
      byName.set(p.name, node);
    });
  });

  const armedName = armed ? nodes.get(armed)?.p.name ?? null : null;
  const isLinked = (id: string) => {
    const name = nodes.get(id)?.p.name;
    return name ? pairs.some((pr) => pr.includes(name)) : false;
  };

  function tap(p: LineupPlayer) {
    if (armed === null) return setArmed(p.id);
    if (armed === p.id) return setArmed(null);
    const a = nodes.get(armed)?.p.name;
    const b = p.name;
    setArmed(null);
    if (!a || a === b) return;
    if (pairs.some((pr) => pairKey(pr[0], pr[1]) === pairKey(a, b))) return;
    if (pairs.length >= MAX_PAIRS) return;
    onChange([...pairs, [a, b]]);
  }

  function removePair(pr: [string, string]) {
    onChange(pairs.filter((x) => pairKey(x[0], x[1]) !== pairKey(pr[0], pr[1])));
  }

  return (
    <div className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/[0.05] bg-white/[0.012] p-3">
      {/* nation-colour glow wash */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full blur-3xl"
        style={{ background: c, opacity: 0.08 }}
      />

      <div className="relative mb-2 flex items-center justify-between">
        <span className="text-[13px] font-semibold" style={{ color: c }}>
          {team.name}
        </span>
        <div className="flex items-center gap-2">
          {team.formation && (
            <span className="rounded-full border border-white/[0.08] bg-white/[0.02] px-2 py-0.5 font-mono text-[10px] tracking-wider text-white/45">
              {team.formation}
            </span>
          )}
          <span className="font-mono text-[11px] text-white/40">{pairs.length}/{MAX_PAIRS}</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="relative w-full touch-manipulation"
      >
        <defs>
          <radialGradient id={`wash-${gid}`} cx="50%" cy="38%" r="75%">
            <stop offset="0%" stopColor={c} stopOpacity={0.1} />
            <stop offset="100%" stopColor={c} stopOpacity={0} />
          </radialGradient>
        </defs>

        {/* pitch surface + markings */}
        <rect x={6} y={6} width={W - 12} height={H - 12} rx={10} fill={`url(#wash-${gid})`} />
        <rect x={6} y={6} width={W - 12} height={H - 12} rx={10} fill="none" stroke="rgba(255,255,255,0.06)" />
        <line x1={6} y1={H / 2} x2={W - 6} y2={H / 2} stroke="rgba(255,255,255,0.05)" />
        <circle cx={W / 2} cy={H / 2} r={28} fill="none" stroke="rgba(255,255,255,0.05)" />
        {/* attacking penalty box (top) */}
        <rect x={W / 2 - 52} y={6} width={104} height={34} fill="none" stroke="rgba(255,255,255,0.05)" />
        <rect x={W / 2 - 22} y={6} width={44} height={14} fill="none" stroke="rgba(255,255,255,0.05)" />

        {/* links — glow underlay + crisp line */}
        {pairs.map((pr, i) => {
          const a = byName.get(pr[0]);
          const b = byName.get(pr[1]);
          if (!a || !b) return null;
          return (
            <g key={i} className="cursor-pointer" onClick={() => removePair(pr)}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c} strokeWidth={7} opacity={0.18} strokeLinecap="round" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c} strokeWidth={2.5} opacity={0.95} strokeLinecap="round" />
            </g>
          );
        })}

        {/* player nodes */}
        {[...nodes.values()].map(({ x, y, p }) => {
          const active = armed === p.id;
          const linked = isLinked(p.id);
          const glow = active || linked;
          return (
            <g key={p.id} onClick={() => tap(p)} className="cursor-pointer">
              <circle cx={x} cy={y} r={19} fill="transparent" />
              {glow && <circle cx={x} cy={y} r={16} fill={c} opacity={active ? 0.3 : 0.16} />}
              <circle
                cx={x} cy={y} r={11.5}
                fill={active ? c : linked ? `${c}40` : "rgba(255,255,255,0.07)"}
                stroke={glow ? c : "rgba(255,255,255,0.22)"}
                strokeWidth={active ? 2.5 : 1.5}
              />
              <text x={x} y={y + 3.5} textAnchor="middle" className="select-none" fontSize={9.5} fontWeight={800}
                fill={active ? "#1A1819" : "rgba(255,255,255,0.9)"}>
                {p.jersey ?? ""}
              </text>
              <text x={x} y={y + 22} textAnchor="middle" className="select-none" fontSize={8.5}
                fill={glow ? `${c}` : "rgba(255,255,255,0.5)"} fontWeight={glow ? 700 : 400}>
                {surname(p.name)}
              </text>
            </g>
          );
        })}
      </svg>

      {/* picked pairs as removable chips */}
      <div className="relative mt-2 flex flex-wrap gap-1.5">
        {pairs.length === 0 ? (
          <span className="text-[12px] text-white/35">
            {armedName ? `${surname(armedName)} selected — tap a partner` : "No links picked yet"}
          </span>
        ) : (
          pairs.map((pr, i) => (
            <button
              key={i}
              type="button"
              onClick={() => removePair(pr)}
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] text-white/75 transition hover:border-red-400/40 hover:text-red-300"
              style={{ borderColor: `${c}44`, background: `${c}12` }}
            >
              {surname(pr[0])} <span style={{ color: c }}>↔</span> {surname(pr[1])}
              <span className="text-white/35">×</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
