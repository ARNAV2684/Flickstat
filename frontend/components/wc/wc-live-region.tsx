"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

/**
 * Live match region (A3). Renders nothing until the relay writes a snapshot,
 * so pre-kickoff the match page is unchanged. Once the match is live it shows
 * score, minute, momentum, key stats and odds — initial fetch + Supabase
 * Realtime subscription (no polling) on wc_live_snapshots / wc_odds_snapshots.
 */

type Stats = Record<string, unknown>;

interface LiveSnap {
  lens_wc_match_id: string;
  home_score: number | null;
  away_score: number | null;
  penalty_home: number | null;
  penalty_away: number | null;
  minute: number | null;
  period: string | null;
  status: string | null;
  stats_home: Stats | null;
  stats_away: Stats | null;
  xg_home: number | null;
  xg_away: number | null;
}

interface Odds {
  match_winner?: { home?: number; draw?: number; away?: number };
  over_under?: { over_25?: number; under_25?: number };
  btts?: { yes?: number; no?: number };
}

interface LiveGoal {
  minute: number | null;
  added_time: number | null;
  is_home: boolean | null;
  player: string | null;
  goal_type: string | null;
}

export interface WcLiveRegionProps {
  lensMatchId: string;
  homeName: string;
  awayName: string;
}

const PERIOD_LABEL: Record<string, string> = {
  "1st_half": "1st half",
  "2nd_half": "2nd half",
  extra_time: "Extra time",
  halftime: "Half time",
  penalties: "Penalties",
  finished: "Full time",
};

function num(s: Stats | null, key: string): number | null {
  const v = s?.[key];
  return typeof v === "number" ? v : null;
}

export function WcLiveRegion({ lensMatchId, homeName, awayName }: WcLiveRegionProps) {
  const [snap, setSnap] = useState<LiveSnap | null>(null);
  const [odds, setOdds] = useState<Odds | null>(null);
  const [goals, setGoals] = useState<LiveGoal[]>([]);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    // initial fetch
    supabase
      .from("wc_live_snapshots")
      .select("*")
      .eq("lens_wc_match_id", lensMatchId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) setSnap(data as LiveSnap);
      });
    supabase
      .from("wc_odds_snapshots")
      .select("odds_json")
      .eq("lens_wc_match_id", lensMatchId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data?.odds_json) setOdds(data.odds_json as Odds);
      });

    // Goal scorers (the live timeline is delete-then-inserted each poll, so
    // re-fetch the whole goal list on any change rather than diffing payloads).
    const loadGoals = () =>
      supabase
        .from("wc_live_events")
        .select("minute, added_time, is_home, player, goal_type")
        .eq("lens_wc_match_id", lensMatchId)
        .eq("type", "goal")
        .order("minute", { ascending: true })
        .then(({ data }) => {
          if (!cancelled && data) setGoals(data as LiveGoal[]);
        });
    loadGoals();

    // realtime
    const channel = supabase
      .channel(`wc-live-${lensMatchId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wc_live_snapshots", filter: `lens_wc_match_id=eq.${lensMatchId}` },
        (payload) => setSnap(payload.new as LiveSnap),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wc_odds_snapshots", filter: `lens_wc_match_id=eq.${lensMatchId}` },
        (payload) => {
          const next = (payload.new as { odds_json?: Odds }).odds_json;
          if (next) setOdds(next);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wc_live_events", filter: `lens_wc_match_id=eq.${lensMatchId}` },
        () => loadGoals(),
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [lensMatchId]);

  // Nothing to show until the match is actually in play.
  if (!snap || snap.status === "notstarted") return null;

  const finished = snap.status === "finished";
  // A real shootout is never level, so gate the pens tally on a non-zero sum:
  // this hides a stale "0–0 pens" (relay's pre-shootout capture) and matches
  // that BSD only settles penalty_shootout once kicks are scored.
  const pens =
    snap.penalty_home != null &&
    snap.penalty_away != null &&
    snap.penalty_home + snap.penalty_away > 0;
  const periodText =
    (snap.period && PERIOD_LABEL[snap.period]) || snap.period || "Live";
  // During penalties BSD's minute is a period-relative counter (garbage), so
  // never show a number — fall back to the "Penalties" label.
  const clock = finished
    ? "FT"
    : snap.period === "penalties"
      ? "Penalties"
      : snap.minute != null
        ? `${snap.minute}'`
        : periodText;

  // "Player 45+2' (P)" — penalty / own-goal marker from BSD goal_type.
  const fmtGoal = (g: LiveGoal) => {
    const mins =
      g.minute != null ? `${g.minute}${g.added_time ? `+${g.added_time}` : ""}'` : "";
    const mark = /pen/i.test(g.goal_type ?? "")
      ? " (P)"
      : /own/i.test(g.goal_type ?? "")
        ? " (OG)"
        : "";
    return `${g.player ?? "—"} ${mins}${mark}`.trim();
  };
  const homeGoals = goals.filter((g) => g.is_home);
  const awayGoals = goals.filter((g) => g.is_home === false);

  const h = snap.stats_home;
  const a = snap.stats_away;

  const STAT_ROWS: { label: string; key: string; xg?: boolean }[] = [
    { label: "Possession %", key: "ball_possession" },
    { label: "Shots", key: "total_shots" },
    { label: "On target", key: "shots_on_target" },
    { label: "Corners", key: "corner_kicks" },
    { label: "Fouls", key: "fouls" },
  ];

  const dangHome = num(h, "dangerous_attack_pct");
  const dangAway = num(a, "dangerous_attack_pct");
  const showMomentum = dangHome != null && dangAway != null;

  return (
    <section className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5">
      <div className="mb-4 flex items-center justify-between">
        <span className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/45">
          <span
            className={`h-1.5 w-1.5 rounded-full ${finished ? "bg-text-primary/30" : "animate-pulse bg-red-500"}`}
          />
          {finished ? "Full time" : "Live"}
        </span>
        <span className="font-mono text-[12px] text-amber-300/80">{clock}</span>
      </div>

      {/* Score line — the score stays baseline-aligned with the team names;
          the shootout result sits on its own centered row so it never lifts
          or shifts the scoreline. */}
      <div className={`grid grid-cols-[1fr_auto_1fr] items-center gap-3 ${pens ? "mb-2.5" : "mb-5"}`}>
        <span className="truncate text-right text-[15px] font-semibold text-text-primary/90">
          {homeName}
        </span>
        <span className="tabular-nums text-[26px] font-bold text-text-primary">
          {snap.home_score ?? 0}<span className="px-2 text-text-primary/30">–</span>{snap.away_score ?? 0}
        </span>
        <span className="truncate text-[15px] font-semibold text-text-primary/90">
          {awayName}
        </span>
      </div>
      {pens && (
        <div className="mb-5 flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/20 bg-amber-300/[0.08] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-amber-300/90">
            <span className="tabular-nums text-text-primary">
              {snap.penalty_home}<span className="px-1 text-amber-300/50">–</span>{snap.penalty_away}
            </span>
            on penalties
          </span>
        </div>
      )}

      {/* Goal scorers — home (right of their score), away (left of theirs) */}
      {goals.length > 0 && (
        <div className="mb-5 grid grid-cols-[1fr_auto_1fr] gap-3">
          <ul className="space-y-0.5 text-right text-[12px] text-text-primary/55">
            {homeGoals.map((g, i) => (
              <li key={`h${i}`}>
                {fmtGoal(g)} <span className="text-text-primary/25">⚽</span>
              </li>
            ))}
          </ul>
          <span />
          <ul className="space-y-0.5 text-left text-[12px] text-text-primary/55">
            {awayGoals.map((g, i) => (
              <li key={`a${i}`}>
                <span className="text-text-primary/25">⚽</span> {fmtGoal(g)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Momentum (dangerous-attack share) */}
      {showMomentum && (
        <div className="mb-5">
          <div className="mb-1 flex justify-between font-mono text-[10px] uppercase tracking-wide text-text-primary/35">
            <span>{dangHome}%</span>
            <span>Momentum</span>
            <span>{dangAway}%</span>
          </div>
          <div className="flex h-1.5 overflow-hidden rounded-full bg-text-primary/[0.06]">
            <div className="bg-amber-300/70" style={{ width: `${dangHome}%` }} />
            <div className="ml-auto bg-sky-400/60" style={{ width: `${dangAway}%` }} />
          </div>
        </div>
      )}

      {/* Stat rows */}
      <div className="space-y-2">
        {STAT_ROWS.map((r) => {
          const hv = num(h, r.key);
          const av = num(a, r.key);
          if (hv == null && av == null) return null;
          return (
            <div key={r.key} className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 text-[13px]">
              <span className="text-left tabular-nums font-semibold text-text-primary/85">{hv ?? "–"}</span>
              <span className="text-center font-mono text-[10px] uppercase tracking-wide text-text-primary/35">{r.label}</span>
              <span className="text-right tabular-nums font-semibold text-text-primary/85">{av ?? "–"}</span>
            </div>
          );
        })}
        {(snap.xg_home != null || snap.xg_away != null) && (
          <div className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 text-[13px]">
            <span className="text-left tabular-nums font-semibold text-text-primary/85">{snap.xg_home ?? "–"}</span>
            <span className="text-center font-mono text-[10px] uppercase tracking-wide text-text-primary/35">xG</span>
            <span className="text-right tabular-nums font-semibold text-text-primary/85">{snap.xg_away ?? "–"}</span>
          </div>
        )}
      </div>

      {/* Odds */}
      {odds?.match_winner && (
        <div className="mt-5 border-t border-text-primary/[0.06] pt-4">
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[2px] text-text-primary/30">
            Live odds
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { k: "1", v: odds.match_winner.home },
              { k: "X", v: odds.match_winner.draw },
              { k: "2", v: odds.match_winner.away },
            ].map((o) => (
              <div key={o.k} className="rounded-lg border border-text-primary/[0.06] bg-text-primary/[0.02] px-2 py-1.5 text-center">
                <div className="font-mono text-[10px] text-text-primary/35">{o.k}</div>
                <div className="tabular-nums text-[14px] font-semibold text-text-primary/90">
                  {o.v != null ? o.v.toFixed(2) : "–"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full match breakdown (shot map, pass network, flank stats) needs the
          post-match event pipeline, which lands a few minutes after full time —
          separate from this live snapshot, which already has the basics above. */}
      {finished && (
        <p className="mt-5 rounded-lg border border-dashed border-text-primary/[0.08] bg-text-primary/[0.01] p-3 text-[12px] text-text-primary/45">
          Full match breakdown — shot map, pass network, flank stats — lands here in about 20 minutes.
        </p>
      )}
    </section>
  );
}
