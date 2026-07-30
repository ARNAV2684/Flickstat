"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/browser";
import { wcMatchHref, WC_THEME } from "@/lib/constants/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { matchResult } from "@/lib/utils/match-result";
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
  penalty_home: number | null;
  penalty_away: number | null;
  minute: number | null;
  period: string | null;
  status: string | null;
}

/** One wc_live_events goal row (the same feed WcLiveRegion reads). */
interface LiveGoal {
  minute: number | null;
  added_time: number | null;
  is_home: boolean | null;
  player: string | null;
  goal_type: string | null;
}

/**
 * A scorer line for one side: "K. Mbappé 15', 45+2'" — multi-goal scorers
 * grouped onto one line, broadcast style. NOTE on own goals: BSD's `is_home`
 * on a goal incident is the team the goal was CREDITED to (the side whose
 * score incremented), NOT the scorer's team — verified against live data
 * (Bono's OG in Morocco–Haiti carries is_home=false → Haiti's goal). So
 * grouping by is_home already lists an own goal under the team that
 * benefited, matching the scoreline; the scorer's name just gets "(OG)".
 */
interface ScorerLine {
  player: string;
  isOwnGoal: boolean;
  /** Each entry is one goal's minute, marker included: "15'", "45+2' (P)". */
  minutes: string[];
}

/** Live-event minute → display: "45+2'" for stoppage; ET minutes are already
 *  absolute (111' stays 111', never re-derived as 90+21' — the phase gotcha).
 *  The (P) penalty marker rides per goal, not per line, so a player with a
 *  penalty AND an open-play goal reads "15' (P), 60'". */
function fmtLiveMinute(g: LiveGoal): string {
  if (g.minute == null) return "";
  const min = `${g.minute}${g.added_time ? `+${g.added_time}` : ""}'`;
  return /pen/i.test(g.goal_type ?? "") ? `${min} (P)` : min;
}

function scorerLines(goals: LiveGoal[], side: "home" | "away"): ScorerLine[] {
  const byKey = new Map<string, ScorerLine>();
  for (const g of goals) {
    const goalSide = g.is_home ? "home" : "away";
    if (goalSide !== side) continue;
    const isOwnGoal = /own/i.test(g.goal_type ?? "");
    const player = g.player ?? "—";
    const key = `${player}::${isOwnGoal ? "og" : "g"}`;
    const existing = byKey.get(key);
    if (existing) existing.minutes.push(fmtLiveMinute(g));
    else byKey.set(key, { player, isOwnGoal, minutes: [fmtLiveMinute(g)] });
  }
  return Array.from(byKey.values());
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
          penalty_home: null,
          penalty_away: null,
          minute: featured.live.minute,
          period: featured.live.period,
          status: "live",
        }
      : null;
  const [snap, setSnap] = useState<LiveSnap | null>(seed);
  // Snapshot of the predict queue's HEAD — lets the card notice queue[0]
  // kicking off and promote it to the featured slot in realtime.
  const [q0Snap, setQ0Snap] = useState<LiveSnap | null>(null);
  // Goal events for the DISPLAYED match (scorer lines under the score).
  const [goals, setGoals] = useState<LiveGoal[]>([]);

  const lensMatchId = featured?.lensMatchId ?? null;
  const q0Id = featured?.predictQueue[0]?.lensMatchId ?? null;

  useEffect(() => {
    if (!lensMatchId) return;
    const supabase = createClient();
    let cancelled = false;

    const ids = [lensMatchId, ...(q0Id ? [q0Id] : [])];
    supabase
      .from("wc_live_snapshots")
      .select(
        "lens_wc_match_id, home_score, away_score, penalty_home, penalty_away, minute, period, status",
      )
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

  const q0 = featured?.predictQueue[0] ?? null;
  const q1 = featured?.predictQueue[1] ?? null;

  const featuredLive = snap?.status === "live";
  const q0Started = q0Snap?.status === "live" || q0Snap?.status === "finished";

  // Promote queue[0] into the featured slot once it kicks off (or finishes),
  // unless the original featured match is still in play — live always wins.
  const promoted = !featuredLive && !!q0 && q0Started;
  const dispId = promoted ? q0Id : lensMatchId;

  // Scorer feed for the DISPLAYED match: wc_live_events rows persist after
  // full time (the relay only rebuilds a match's timeline while it's live),
  // so one read covers both a live match and the last finished result. The
  // relay delete-then-inserts the whole set each poll (a VAR-disallowed goal
  // self-corrects), so any change → refetch the list rather than diff payloads.
  useEffect(() => {
    if (!dispId) return;
    const supabase = createClient();
    let cancelled = false;

    const loadGoals = () =>
      supabase
        .from("wc_live_events")
        .select("minute, added_time, is_home, player, goal_type")
        .eq("lens_wc_match_id", dispId)
        .eq("type", "goal")
        .order("minute", { ascending: true })
        .then(({ data }) => {
          if (!cancelled && data) setGoals(data as LiveGoal[]);
        });
    setGoals([]); // never show the previous match's scorers while switching
    loadGoals();

    const channel = supabase
      .channel(`wc-featured-goals-${dispId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wc_live_events", filter: `lens_wc_match_id=eq.${dispId}` },
        () => loadGoals(),
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [dispId]);

  if (!featured) return null;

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

  // Score: while LIVE, the snapshot is freshest (ticks in real time without a
  // reload). Once FINISHED, trust the static fixture score instead — the live
  // snapshot's home_score/away_score can go stale after extra time. BSD's
  // sync_match_state() folds extra_time_score into wc_matches (giving the
  // true final score, e.g. Argentina 3-1 Switzerland), but the live relay
  // only flips wc_live_snapshots.status/period to "finished"; it doesn't
  // re-patch the snapshot's score fields, so they stay frozen at the last
  // regulation-time score (1-1) even though the match is over. Same class of
  // bug as the ET/pens "who won" gotcha (lib/utils/match-result.ts) — here it
  // hits the raw score display, not just the winner flag.
  const homeScore =
    effStatus === "live" ? (dispSnap?.home_score ?? m.home_score ?? 0) : (m.home_score ?? dispSnap?.home_score ?? 0);
  const awayScore =
    effStatus === "live" ? (dispSnap?.away_score ?? m.away_score ?? 0) : (m.away_score ?? dispSnap?.away_score ?? 0);
  const showScore = effStatus !== "upcoming";

  const clock =
    effStatus === "live"
      ? dispSnap?.period === "penalties"
        ? "Pens"
        : dispSnap?.minute != null
          ? `${dispSnap.minute}'`
          : dispSnap?.period || null
      : null;

  // Shootout tally: the live snapshot is freshest (ticks during the shootout);
  // the static fixture pens (attached server-side for a finished featured
  // result) cover first paint before Realtime connects. A real shootout is
  // never level, so gate the snapshot pens on a non-zero sum — hides the
  // relay's stale pre-shootout "0–0" capture.
  const snapPens =
    dispSnap?.penalty_home != null &&
    dispSnap?.penalty_away != null &&
    dispSnap.penalty_home + dispSnap.penalty_away > 0
      ? { home: dispSnap.penalty_home, away: dispSnap.penalty_away }
      : null;
  const pens = snapPens ?? m.penalty_shootout ?? null;

  // Who won — the house rule (lib/utils/match-result.ts): a level score is
  // NOT "no winner"; check extra_time_score, then penalty_shootout. Without
  // this a pens-decided 0–0 knockout dims neither side.
  const result = matchResult({
    home_score: homeScore,
    away_score: awayScore,
    extra_time_score: m.extra_time_score ?? null,
    penalty_shootout: pens,
  });
  const homeWin = effStatus === "finished" && result.homeWin;
  const awayWin = effStatus === "finished" && result.awayWin;
  const dim = (win: boolean) =>
    effStatus === "finished" && !win ? "text-text-primary/45" : "text-text-primary";

  // Scorer lines, mirrored under the score (own goals already sit on the
  // benefiting side — see scorerLines).
  const homeScorers = showScore ? scorerLines(goals, "home") : [];
  const awayScorers = showScore ? scorerLines(goals, "away") : [];
  const hasScorers = homeScorers.length > 0 || awayScorers.length > 0;

  // Trophy only for the Final itself — an exact match so "Semi-final" /
  // "Quarter-final" (which also contain the substring "final") don't trigger it.
  const isFinal = m.stage?.toLowerCase() === "final";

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
              <span className="flex items-center justify-center gap-1.5 min-w-0">
                <span className={`text-center text-[14px] md:text-[15px] font-bold leading-tight truncate ${dim(homeWin)}`}>
                  {side(m.home_country, m.home_slot_label)}
                </span>
                {isFinal && homeWin && (
                  <Image
                    src="/wc-trophy.svg"
                    alt="World Cup trophy"
                    width={171}
                    height={426}
                    className="h-4 w-auto shrink-0 md:h-[18px]"
                  />
                )}
              </span>
            </div>

            <div className="shrink-0 px-1 text-center">
              {showScore ? (
                <>
                  <span className="font-mono text-[26px] md:text-[30px] font-black tracking-wider text-text-primary whitespace-nowrap tabular-nums">
                    {homeScore}<span className="text-text-primary/30">–</span>{awayScore}
                  </span>
                  {/* Shootout tally */}
                  {pens && (
                    <p className="mt-0.5 font-mono text-[12px] font-semibold text-text-primary/45 whitespace-nowrap tabular-nums">
                      {pens.home}–{pens.away} pens
                    </p>
                  )}
                </>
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
              <span className="flex items-center justify-center gap-1.5 min-w-0">
                {isFinal && awayWin && (
                  <Image
                    src="/wc-trophy.svg"
                    alt="World Cup trophy"
                    width={171}
                    height={426}
                    className="h-4 w-auto shrink-0 md:h-[18px]"
                  />
                )}
                <span className={`text-center text-[14px] md:text-[15px] font-bold leading-tight truncate ${dim(awayWin)}`}>
                  {side(m.away_country, m.away_slot_label)}
                </span>
              </span>
            </div>
          </div>

          {/* Goalscorers — mirrored under the score, match-page-header style.
              Own goals are listed under the side they counted FOR, with the
              scorer's name tagged (OG); penalties per-goal tagged (P). */}
          {hasScorers && (
            <div className="mt-3 flex items-start justify-center gap-3">
              <div className="flex flex-1 min-w-0 flex-col items-end gap-[3px]">
                {homeScorers.map((s, i) => (
                  <p key={`hs-${i}`} className="max-w-full truncate text-right text-[12px] text-text-primary/60">
                    <span className="font-semibold text-text-primary/80">{s.player}</span>
                    {s.isOwnGoal && <span className="text-text-primary/40"> (OG)</span>}{" "}
                    <span className="font-mono text-[11px] tabular-nums text-text-primary/45">
                      {s.minutes.join(", ")}
                    </span>
                  </p>
                ))}
              </div>
              <div className="w-[52px] shrink-0" />
              <div className="flex flex-1 min-w-0 flex-col items-start gap-[3px]">
                {awayScorers.map((s, i) => (
                  <p key={`as-${i}`} className="max-w-full truncate text-left text-[12px] text-text-primary/60">
                    <span className="font-semibold text-text-primary/80">{s.player}</span>
                    {s.isOwnGoal && <span className="text-text-primary/40"> (OG)</span>}{" "}
                    <span className="font-mono text-[11px] tabular-nums text-text-primary/45">
                      {s.minutes.join(", ")}
                    </span>
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      </Link>

      <div className="mt-2.5">
        <PredictBar target={target} isThisMatch={isThisMatch} />
      </div>
    </section>
  );
}
