"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { wcMatchHref, WC_THEME } from "@/lib/constants/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import type { WcFeatured } from "@/lib/queries/wc/landing";
import { KickoffTime } from "./kickoff-time";

/**
 * The match pinned at the very top of the hub — the first thing a visitor
 * sees. The server picks WHICH match leads (live → last result → next kickoff,
 * see getWcFeaturedMatch); this client component then subscribes to that
 * match's `wc_live_snapshots` row over Supabase Realtime — the same websocket
 * the match page's WcLiveRegion uses — so the score ticks live with no polling
 * and no cache revalidation. An upcoming featured match flips to "Live"
 * automatically the moment its first snapshot lands at kickoff.
 *
 * Directly below sits a slim "Predict this match" bar. Predictions lock at
 * kickoff, so once the featured match is live/finished the bar points at the
 * next predictable fixture instead.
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
    <span className="rounded-full bg-white/[0.06] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-white/45">
      {label}
    </span>
  );
}

function PredictBar({
  effStatus,
  featured,
}: {
  effStatus: EffStatus;
  featured: NonNullable<WcFeatured>;
}) {
  // Only an upcoming (not-yet-started) featured match is itself predictable
  // (predictions lock at kickoff). Once it's live/finished, point at
  // nextPredictable — computed server-side to exclude every live match AND
  // this featured match, so an ongoing game is never offered for prediction.
  const isUpcoming = effStatus === "upcoming";
  const target = isUpcoming ? featured.match : featured.nextPredictable;
  const hasTeams = !!(target && target.home_country && target.away_country);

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

  const label = isUpcoming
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

  const lensMatchId = featured?.lensMatchId ?? null;
  useEffect(() => {
    if (!lensMatchId) return;
    const supabase = createClient();
    let cancelled = false;

    supabase
      .from("wc_live_snapshots")
      .select("home_score, away_score, minute, period, status")
      .eq("lens_wc_match_id", lensMatchId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) setSnap(data as LiveSnap);
      });

    const channel = supabase
      .channel(`wc-featured-${lensMatchId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "wc_live_snapshots",
          filter: `lens_wc_match_id=eq.${lensMatchId}`,
        },
        (payload) => setSnap(payload.new as LiveSnap),
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [lensMatchId]);

  if (!featured) return null;
  const m = featured.match;

  // Effective status: prefer the live snapshot, fall back to the server kind.
  const effStatus: EffStatus =
    snap?.status === "live"
      ? "live"
      : snap?.status === "finished" || featured.kind === "result"
        ? "finished"
        : "upcoming";

  // Score: live snapshot wins; else the static fixture score (result).
  const homeScore = snap?.home_score ?? m.home_score ?? 0;
  const awayScore = snap?.away_score ?? m.away_score ?? 0;
  const showScore = effStatus !== "upcoming";

  const clock =
    effStatus === "live"
      ? snap?.minute != null
        ? `${snap.minute}'`
        : snap?.period || null
      : null;

  const homeWin = effStatus === "finished" && homeScore > awayScore;
  const awayWin = effStatus === "finished" && awayScore > homeScore;
  const dim = (win: boolean) =>
    effStatus === "finished" && !win ? "text-white/45" : "text-white";

  return (
    <section className="lg:max-w-2xl lg:mx-auto">
      <Link href={wcMatchHref(m.match_no)} className="block">
        <div
          className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] px-5 py-5 transition-colors hover:bg-white/[0.03]"
          style={{
            background: `linear-gradient(135deg, ${accent(m.home_colour)}14, transparent 45%, ${accent(m.away_colour)}14)`,
          }}
        >
          {/* status + stage */}
          <div className="mb-4 flex items-center justify-between">
            <StatusPill status={effStatus} clock={clock} />
            <span className="font-mono text-[10px] uppercase tracking-wide text-white/35 truncate pl-3">
              {m.stage ?? "World Cup 2026"}
            </span>
          </div>

          {/* teams + score */}
          <div className="flex items-center gap-3">
            <div className="flex flex-1 items-center justify-end gap-2.5 min-w-0">
              <span className={`text-[15px] font-bold truncate ${dim(homeWin)}`}>
                {side(m.home_country, m.home_slot_label)}
              </span>
              <Badge url={m.home_badge} colour={m.home_colour} />
            </div>

            <div className="shrink-0 px-1 text-center">
              {showScore ? (
                <span className="font-mono text-[26px] font-black tracking-wider text-white whitespace-nowrap tabular-nums">
                  {homeScore}<span className="text-white/30">–</span>{awayScore}
                </span>
              ) : (
                <KickoffTime
                  iso={m.kickoff_utc}
                  compact
                  className="font-mono text-[12px] text-white/55 whitespace-nowrap"
                />
              )}
            </div>

            <div className="flex flex-1 items-center gap-2.5 min-w-0">
              <Badge url={m.away_badge} colour={m.away_colour} />
              <span className={`text-[15px] font-bold truncate ${dim(awayWin)}`}>
                {side(m.away_country, m.away_slot_label)}
              </span>
            </div>
          </div>
        </div>
      </Link>

      <div className="mt-2.5">
        <PredictBar effStatus={effStatus} featured={featured} />
      </div>
    </section>
  );
}
