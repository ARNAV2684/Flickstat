"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/browser";
import { lineupLines } from "@/lib/wc/lineup-layout";

/**
 * Confirmed starting XIs on the pre-match page. Reads get_wc_predict_lineup —
 * the SAME source the predict page uses — which only ever returns rows once
 * BSD's confirmed lineup lands (the scraper rejects BSD's earlier AI-predicted
 * lineup at ingestion, so there is nothing premature to filter here). Client-
 * side + realtime (like the odds/live islands) so the cached page shell still
 * lights up the moment the real XI drops; renders nothing until then.
 *
 * Visual language matches the post-match FormationDisplay (components/match)
 * for consistency — row-based flex layout, glass-sheen card, glowing shirt-
 * number circles. Row grouping still comes from lineupLines (formation-size
 * slicing), not FormationDisplay's precise position-code grouping: pre-match
 * BSD only gives a coarse G/D/M/F line per player, not WhoScored's granular
 * DL/DC/DR-style codes, so exact left/right ordering isn't derivable here.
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

function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : name;
}

/** White/near-white shirt-number circles need a dark digit, not white-on-white. */
function isWhiteColour(hex: string): boolean {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  const r = parseInt(full.substring(0, 2), 16);
  const g = parseInt(full.substring(2, 4), 16);
  const b = parseInt(full.substring(4, 6), 16);
  return r >= 240 && g >= 240 && b >= 240;
}

function TeamXI({
  name,
  badge,
  colour,
  players,
  formation,
}: {
  name: string;
  badge: string | null;
  colour: string;
  players: LP[];
  formation: string | null;
}) {
  // GK -> forwards, then reversed so forwards render at the top (attacking
  // upward) and the GK anchors the bottom — matches the post-match convention.
  const rows = [...lineupLines(players, formation)].reverse();

  return (
    <div>
      <div className="mb-3 flex items-center justify-center gap-2">
        {badge && (
          <Image src={badge} alt={name} width={20} height={20} className="object-contain" />
        )}
        <span className="text-[13px] font-semibold text-white/85">{name}</span>
        {formation && (
          <span className="font-mono text-[10px] font-bold text-white/45">{formation}</span>
        )}
      </div>
      <div className="rounded-lg border border-white/[0.04] bg-white/[0.015] px-2 py-4">
        <div className="flex flex-col gap-4">
          {rows.map((row, i) => (
            <div key={i} className="flex items-center justify-center gap-1">
              {row.map((p) => (
                <div key={p.id} className="flex w-[54px] shrink-0 flex-col items-center">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                      isWhiteColour(colour) ? "text-black/60" : "text-white/90"
                    }`}
                    style={{ background: `${colour}CC`, boxShadow: `0 0 8px ${colour}40` }}
                  >
                    {p.jersey ?? ""}
                  </div>
                  <span className="mt-1 w-full truncate text-center text-[10px] font-medium text-white/60">
                    {surname(p.name)}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function WcPrematchLineups({
  matchNo,
  homeName,
  awayName,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
}: {
  matchNo: number;
  homeName: string;
  awayName: string;
  homeBadge: string | null;
  awayBadge: string | null;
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
    <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] p-4">
      {/* Glass sheen — matches the post-match FormationDisplay card. */}
      <div className="pointer-events-none absolute bottom-1/2 left-0 right-1/2 top-0 rounded-tl-[var(--radius-card)] bg-gradient-to-br from-white/[0.012] to-transparent" />

      <p className="relative mb-4 font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35">
        Confirmed Lineups
      </p>

      <div className="relative space-y-6">
        {data.home.length > 0 && (
          <TeamXI name={homeName} badge={homeBadge} colour={homeColour} players={data.home} formation={data.homeFormation} />
        )}
        {data.away.length > 0 && (
          <TeamXI name={awayName} badge={awayBadge} colour={awayColour} players={data.away} formation={data.awayFormation} />
        )}
      </div>
    </section>
  );
}
