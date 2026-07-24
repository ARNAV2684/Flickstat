"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/browser";
import { lineupLines } from "@/lib/wc/lineup-layout";

/**
 * Confirmed starting XIs on the pre-match page, rendered as a single continuous
 * vertical pitch. Away team GK anchors the top; home team GK anchors the bottom.
 * This makes tactical matchups (e.g. Mané vs Castagne) immediately legible.
 *
 * Data source: get_wc_predict_lineup — only fires once BSD's confirmed XI lands
 * (AI-predicted lineups are rejected at ingestion), so there is nothing premature
 * to filter. Client-side + realtime so the cached page shell lights up the moment
 * the real XI drops.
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

function isWhiteColour(hex: string): boolean {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  const r = parseInt(full.substring(0, 2), 16);
  const g = parseInt(full.substring(2, 4), 16);
  const b = parseInt(full.substring(4, 6), 16);
  return r >= 240 && g >= 240 && b >= 240;
}

function TeamHeader({
  name,
  badge,
  formation,
}: {
  name: string;
  badge: string | null;
  formation: string | null;
}) {
  return (
    <div className="flex items-center justify-center gap-2">
      {badge && (
        <Image src={badge} alt={name} width={20} height={20} className="object-contain" />
      )}
      <span className="text-[13px] font-semibold text-text-primary/85">{name}</span>
      {formation && (
        <span className="font-mono text-[10px] font-bold text-text-primary/45">{formation}</span>
      )}
    </div>
  );
}

/**
 * Renders one team's rows on the shared pitch — no surrounding card or header.
 * lineupLines returns [GK, DEF, …, FWD], each line in raw BSD `lineup_index`
 * order (which runs opposite to screen left→right).
 *   gkAtTop=true  → away team: GK at top, attacking DOWN. Raw order already reads
 *                   correctly left→right for this orientation.
 *   gkAtTop=false → home team: GK at bottom, attacking UP — the opposite
 *                   orientation, so rotate 180°: reverse the row order (GK to the
 *                   bottom) AND reverse each row's contents (LB back to the left).
 *                   Reversing rows only would be a mirror image and swap LB↔RB.
 */
function PitchRows({
  players,
  formation,
  colour,
  gkAtTop,
}: {
  players: LP[];
  formation: string | null;
  colour: string;
  gkAtTop: boolean;
}) {
  const rawRows = lineupLines(players, formation);
  const rows = gkAtTop
    ? rawRows
    : [...rawRows].reverse().map((row) => [...row].reverse());

  return (
    <div className="flex flex-col gap-4">
      {rows.map((row, i) => (
        <div key={i} className="flex items-center justify-center gap-1">
          {row.map((p) => (
            <div key={p.id} className="flex w-[54px] shrink-0 flex-col items-center">
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  isWhiteColour(colour) ? "text-black/60" : "text-text-primary/90"
                }`}
                style={{ background: `${colour}CC`, boxShadow: `0 0 8px ${colour}40` }}
              >
                {p.jersey ?? ""}
              </div>
              <span className="mt-1 w-full truncate text-center text-[10px] font-medium text-text-primary/60">
                {surname(p.name)}
              </span>
            </div>
          ))}
        </div>
      ))}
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

  const hasBoth = data.away.length > 0 && data.home.length > 0;

  return (
    <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-4">
      {/* Glass sheen */}
      <div className="pointer-events-none absolute bottom-1/2 left-0 right-1/2 top-0 rounded-tl-[var(--radius-card)] bg-gradient-to-br from-text-primary/[0.012] to-transparent" />

      <p className="relative mb-4 font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
        Confirmed Lineups
      </p>

      {/* Single continuous pitch */}
      <div className="relative rounded-lg border border-text-primary/[0.04] bg-text-primary/[0.015] px-3 py-5">

        {/* Away team — GK anchors the top */}
        {data.away.length > 0 && (
          <>
            <TeamHeader name={awayName} badge={awayBadge} formation={data.awayFormation} />
            <div className="mt-4">
              <PitchRows
                players={data.away}
                formation={data.awayFormation}
                colour={awayColour}
                gkAtTop
              />
            </div>
          </>
        )}

        {/* Centre-line — dashed with a centre-circle dot */}
        {hasBoth && (
          <div className="relative my-5 flex items-center">
            <div className="h-px flex-1 border-t border-dashed border-text-primary/[0.1]" />
            <div className="mx-3 h-4 w-4 shrink-0 rounded-full border border-dashed border-text-primary/[0.1]" />
            <div className="h-px flex-1 border-t border-dashed border-text-primary/[0.1]" />
          </div>
        )}

        {/* Home team — GK anchors the bottom */}
        {data.home.length > 0 && (
          <>
            <PitchRows
              players={data.home}
              formation={data.homeFormation}
              colour={homeColour}
              gkAtTop={false}
            />
            <div className="mt-4">
              <TeamHeader name={homeName} badge={homeBadge} formation={data.homeFormation} />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
