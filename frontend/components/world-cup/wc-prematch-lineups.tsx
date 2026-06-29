"use client";

import { useEffect, useId, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { placeLineup } from "@/lib/wc/lineup-layout";

/**
 * Confirmed starting XIs on the pre-match page. BSD publishes the lineups ~90 min
 * before kickoff (the live relay captures them into wc_raw_bsd_lineups); this
 * reads them via get_wc_predict_lineup — the SAME source the predict page uses —
 * so the announced XI shows here too. Client-side + realtime (like the odds/live
 * islands) so the cached page shell still lights up the moment lineups drop;
 * renders nothing until they do.
 */

interface LP {
  id: string;
  name: string;
  pos: string | null;
  jersey: number | null;
}

interface LineupRpcRow {
  is_home: boolean;
  jersey: number | null;
  pos: string | null;
  formation: string | null;
  player_id: string;
  name: string;
}

interface Lineups {
  home: LP[];
  away: LP[];
  homeFormation: string | null;
  awayFormation: string | null;
}

// SVG pitch geometry (per team, stacked full-width for legibility).
const W = 320;
const H = 236;
const PAD_X = 28;
const PAD_TOP = 26;
const PAD_BOTTOM = 30;

function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : name;
}

function TeamPitch({
  name,
  color,
  players,
  formation,
}: {
  name: string;
  color: string;
  players: LP[];
  formation: string | null;
}) {
  const gid = useId().replace(/:/g, "");
  const placed = placeLineup(players, formation);

  return (
    <div className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/[0.05] bg-white/[0.012] p-3">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[12px] font-semibold" style={{ color }}>
          {name}
        </span>
        {formation && (
          <span className="rounded-full border border-white/[0.08] bg-white/[0.02] px-2 py-0.5 font-mono text-[11px] tracking-wider text-white/45">
            {formation}
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${name} starting eleven`}>
        <defs>
          <radialGradient id={`wash-${gid}`} cx="50%" cy="40%" r="75%">
            <stop offset="0%" stopColor={color} stopOpacity={0.1} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </radialGradient>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill={`url(#wash-${gid})`} />
        {/* halfway + attacking box, faint */}
        <line x1={8} y1={H / 2} x2={W - 8} y2={H / 2} stroke="rgba(255,255,255,0.05)" />
        <rect x={W / 2 - 46} y={6} width={92} height={30} rx={2} fill="none" stroke="rgba(255,255,255,0.05)" />
        {placed.map(({ player: p, x: xf, y: yf }) => {
          const cx = PAD_X + xf * (W - 2 * PAD_X);
          const cy = PAD_TOP + (1 - yf) * (H - PAD_TOP - PAD_BOTTOM); // yf=1 (attack) → top
          return (
            <g key={p.id}>
              <circle cx={cx} cy={cy} r={12} fill="#211d1e" stroke={color} strokeWidth={1.5} />
              <text
                x={cx}
                y={cy}
                textAnchor="middle"
                dominantBaseline="central"
                style={{ fontSize: 11, fontWeight: 700 }}
                className="fill-white/90"
              >
                {p.jersey ?? ""}
              </text>
              <text x={cx} y={cy + 21} textAnchor="middle" style={{ fontSize: 10 }} className="fill-white/65">
                {surname(p.name)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function WcPrematchLineups({
  matchNo,
  homeName,
  awayName,
  homeColour,
  awayColour,
}: {
  matchNo: number;
  homeName: string;
  awayName: string;
  homeColour: string;
  awayColour: string;
}) {
  const [data, setData] = useState<Lineups | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function fetchLineup(eid: number) {
      const { data: rows } = await supabase.rpc("get_wc_predict_lineup", { p_event_id: eid });
      if (cancelled || !rows) return;
      const home: LP[] = [];
      const away: LP[] = [];
      let homeFormation: string | null = null;
      let awayFormation: string | null = null;
      for (const r of rows as LineupRpcRow[]) {
        if (!r.name) continue;
        const p: LP = { id: r.player_id, name: r.name, pos: r.pos, jersey: r.jersey };
        if (r.is_home) {
          home.push(p);
          homeFormation = r.formation;
        } else {
          away.push(p);
          awayFormation = r.formation;
        }
      }
      if (home.length > 0 || away.length > 0) {
        setData({ home, away, homeFormation, awayFormation });
      }
    }

    (async () => {
      const { data: m } = await supabase
        .from("wc_matches")
        .select("bsd_event_id")
        .eq("match_no", matchNo)
        .maybeSingle<{ bsd_event_id: number | null }>();
      const eid = m?.bsd_event_id ?? null;
      if (eid == null || cancelled) return;
      await fetchLineup(eid);
      // Lineups land ~90 min pre-KO — refetch when rows appear/change.
      channel = supabase
        .channel(`wc-lineup-${eid}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "wc_raw_bsd_lineups", filter: `bsd_event_id=eq.${eid}` },
          () => fetchLineup(eid),
        )
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [matchNo]);

  if (!data || (data.home.length === 0 && data.away.length === 0)) return null;

  return (
    <section className="rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-5">
      <div className="mb-4 flex items-center justify-between">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[2px] text-white/45">
          Confirmed XI
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wide text-white/25">
          Starting lineups
        </span>
      </div>
      <div className="flex flex-col gap-4">
        {data.home.length > 0 && (
          <TeamPitch name={homeName} color={homeColour} players={data.home} formation={data.homeFormation} />
        )}
        {data.away.length > 0 && (
          <TeamPitch name={awayName} color={awayColour} players={data.away} formation={data.awayFormation} />
        )}
      </div>
    </section>
  );
}
