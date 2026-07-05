"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { wcMatchHref, WC_THEME } from "@/lib/constants/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import type { WcFeatured } from "@/lib/queries/wc/landing";
import type { WcFixtureRow } from "@/types/wc";
import { KickoffTime } from "./kickoff-time";

/**
 * The match pinned at the very top of the hub — the first thing a visitor
 * sees. The server picks WHICH match leads (live → last result → next kickoff,
 * see getWcFeaturedMatch) plus a ≤2-deep predict queue; this client component
 * subscribes to BOTH the featured match's and the queue-head's
 * `wc_live_snapshots` rows over Supabase Realtime (the same websocket the
 * match page's WcLiveRegion uses), so the whole strip rolls forward between
 * cache revalidations with no polling:
 *
 *   Canada–Bosnia live          → score ticks · predict USA–Paraguay
 *   Canada–Bosnia finishes      → FT score    · predict USA–Paraguay
 *   USA–Paraguay kicks off      → featured slot promotes to USA–Paraguay live
 *                                 · predict rolls to Qatar–Switzerland
 *
 * Predictions lock at kickoff, so the bar never points at an ongoing match.
 */

interface LiveSnap {
  home_score: number | null;
  away_score: number | null;
  minute: number | null;
  period: string | null;
  status: string | null;
}

type EffStatus = "live" | "finished" | "upcoming";

function side(country: string | null, slot: string | null): string {
  return country ?? slot ?? "TBD";
}

function accent(colour: string | null): string {
  return colour ? lightenIfVisible(colour) : WC_THEME.neutralAccent;
}

function Badge({ url, colour }: { url: string | null; colour: string | null }) {
  return url ? (
    <Image src={url} alt="" width={44} height={44} className="h-11 w-11 object-contain shrink-0" />
  ) : (
    <span className="h-11 w-11 rounded-full shrink-0" style={{ background: accent(colour) }} />
  );
}

function StatusPill({ status, clock }: { status: EffStatus; clock: string | null }) {
  if (status === "live") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wide text-emerald-300">
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
        </span>
        Live{clock ? ` · ${clock}` : ""}
      </span>
    );
  }
  const label = status === "finished" ? "Full time" : "Up next";
  return (
    <span className="rounded-full bg-text-primary/[0.06] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-text-primary/45">
      {label}
    </span>
  );
}

function PredictBar({
  target,
  isThisMatch,
}: {
  target: WcFixtureRow | null;
  isThisMatch: boolean;
}) {
  if (!target) {
    return (
      <Link
        href="/worldcup/leaderboard"
        className="flex items-center justify-center gap-2 rounded-[var(--radius-card)] border border-amber-400/30 bg-amber-400/[0.06] px-4 py-2.5 text-[13px] font-semibold text-amber-200 transition hover:bg-amber-400/[0.12]"
      >
        See the prediction leaderboard →
      </Link>
    );
  }

  const hasTeams = !!(target.home_country && target.away_country);
  const label = isThisMatch
    ? "Predict this match"
    : hasTeams
      ? `Predict next: ${target.home_country} v ${target.away_country}`
      : "Predict the next match";

  return (
    <Link
      href={`${wcMatchHref(target.match_no)}/predict`}
      className="flex items-center justify-center gap-2 rounded-[var(--radius-card)] border border-amber-400/30 bg-amber-400/[0.06] px-4 py-2.5 text-[13px] font-semibold text-amber-200 transition hover:bg-amber-400/[0.12]"
    >
      <span aria-hidden>▶</span> {label}
    </Link>
  );
}

export function WcFeaturedMatch({ featured }: { featured: WcFeatured }) {
  // Seed from the server snapshot so the very first paint already shows the
  // live score (when kind='live'); Realtime then takes over.
  const seed: LiveSnap | null =
    featured && featured.kind === "live" && featured.live
      ? {
          home_score: featured.live.homeScore,
          away_score: featured.live.awayScore,
          minute: featured.live.minute,
          period: featured.live.period,
          status: "live",
        }
      : null;
  const [snap, setSnap] = useState<LiveSnap | null>(seed);
  // Snapshot of the predict queue's HEAD — lets the card notice queue[0]
  // kicking off and promote it to the featured slot in realtime.
  const [q0Snap, setQ0Snap] = useState<LiveSnap | null>(null);

  const lensMatchId = featured?.lensMatchId ?? null;
  const q0Id = featured?.predictQueue[0]?.lensMatchId ?? null;

  useEffect(() => {
    if (!lensMatchId) return;
    const supabase = createClient();
    let cancelled = false;

    const ids = [lensMatchId, ...(q0Id ? [q0Id] : [])];
    supabase
      .from("wc_live_snapshots")
      .select("lens_wc_match_id, home_score, away_score, minute, period, status")
      .in("lens_wc_match_id", ids)
      .then(({ data }) => {
        if (cancelled) return;
        for (const row of data ?? []) {
          if (row.lens_wc_match_id === lensMatchId) setSnap(row as LiveSnap);
          else if (row.lens_wc_match_id === q0Id) setQ0Snap(row as LiveSnap);
        }
      });

    let channel = supabase.channel(`wc-featured-${lensMatchId}`).on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "wc_live_snapshots",
        filter: `lens_wc_match_id=eq.${lensMatchId}`,
      },
      (payload) => setSnap(payload.new as LiveSnap),
    );
    if (q0Id) {
      channel = channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "wc_live_snapshots",
          filter: `lens_wc_match_id=eq.${q0Id}`,
        },
        (payload) => setQ0Snap(payload.new as LiveSnap),
      );
    }
    channel.subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [lensMatchId, q0Id]);

  if (!featured) return null;

  const q0 = featured.predictQueue[0] ?? null;
  const q1 = featured.predictQueue[1] ?? null;

  const featuredLive = snap?.status === "live";
  const q0Started = q0Snap?.status === "live" || q0Snap?.status === "finished";

  // Promote queue[0] into the featured slot once it kicks off (or finishes),
  // unless the original featured match is still in play — live always wins.
  const promoted = !featuredLive && !!q0 && q0Started;
  const m = promoted ? q0!.match : featured.match;
  const dispSnap = promoted ? q0Snap : snap;

  // Effective status of the DISPLAYED match: snapshot first, server kind after.
  const effStatus: EffStatus =
    dispSnap?.status === "live"
      ? "live"
      : dispSnap?.status === "finished" || (!promoted && featured.kind === "result")
        ? "finished"
        : "upcoming";

  // Predict target: an upcoming (not-yet-started) featured match is itself
  // predictable; otherwise the first queue entry that hasn't kicked off.
  const isThisMatch = !promoted && effStatus === "upcoming";
  const target = isThisMatch ? featured.match : q0 && !q0Started ? q0.match : (q1?.match ?? null);

  // Score: live snapshot wins; else the static fixture score (result).
  const homeScore = dispSnap?.home_score ?? m.home_score ?? 0;
  const awayScore = dispSnap?.away_score ?? m.away_score ?? 0;
  const showScore = effStatus !== "upcoming";

  const clock =
    effStatus === "live"
      ? dispSnap?.minute != null
        ? `${dispSnap.minute}'`
        : dispSnap?.period || null
      : null;

  const homeWin = effStatus === "finished" && homeScore > awayScore;
  const awayWin = effStatus === "finished" && awayScore > homeScore;
  const dim = (win: boolean) =>
    effStatus === "finished" && !win ? "text-text-primary/45" : "text-text-primary";

  return (
    <section className="lg:max-w-2xl lg:mx-auto">
      <Link href={wcMatchHref(m.match_no)} className="block">
        <div
          className="relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] px-5 py-5 transition-colors hover:bg-text-primary/[0.03]"
          style={{
            background: `linear-gradient(135deg, ${accent(m.home_colour)}14, transparent 45%, ${accent(m.away_colour)}14)`,
          }}
        >
          {/* status + stage */}
          <div className="mb-4 flex items-center justify-between">
            <StatusPill status={effStatus} clock={clock} />
            <span className="font-mono text-[10px] uppercase tracking-wide text-text-primary/35 truncate pl-3">
              {m.stage ?? "World Cup 2026"}
            </span>
          </div>

          {/* teams + score — stacked (badge on top, full-width name below) so
              the names never fight the badges for horizontal room. The old
              single-row layout truncated "Canada"/"Bosnia" to "Can…" on narrow
              phones; this mirrors the match-page header and can't clip. */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 md:gap-4">
            <div className="flex min-w-0 flex-col items-center gap-2">
              <Badge url={m.home_badge} colour={m.home_colour} />
              <span className={`text-center text-[14px] md:text-[15px] font-bold leading-tight ${dim(homeWin)}`}>
                {side(m.home_country, m.home_slot_label)}
              </span>
            </div>

            <div className="shrink-0 px-1 text-center">
              {showScore ? (
                <span className="font-mono text-[26px] md:text-[30px] font-black tracking-wider text-text-primary whitespace-nowrap tabular-nums">
                  {homeScore}<span className="text-text-primary/30">–</span>{awayScore}
                </span>
              ) : (
                <KickoffTime
                  iso={m.kickoff_utc}
                  compact
                  className="font-mono text-[12px] text-text-primary/55 whitespace-nowrap"
                />
              )}
            </div>

            <div className="flex min-w-0 flex-col items-center gap-2">
              <Badge url={m.away_badge} colour={m.away_colour} />
              <span className={`text-center text-[14px] md:text-[15px] font-bold leading-tight ${dim(awayWin)}`}>
                {side(m.away_country, m.away_slot_label)}
              </span>
            </div>
          </div>
        </div>
      </Link>

      <div className="mt-2.5">
        <PredictBar target={target} isThisMatch={isThisMatch} />
      </div>
    </section>
  );
}
