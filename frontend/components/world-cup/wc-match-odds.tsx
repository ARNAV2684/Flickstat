"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

/**
 * Pre-match odds island. BSD ships rich pre-kickoff markets into
 * wc_odds_snapshots.odds_json ({ odds: { home_win, draw, away_win, btts_*,
 * over/under_15/25/35_goals } }). Shown on the PRE-MATCH page only (the
 * post-match page swaps to the rich analysis). Fetches by lens_wc_match_id and
 * subscribes to realtime so the prices stay current as they drift pre-kickoff.
 * Renders nothing until odds exist, so a match with no odds yet stays clean.
 */

interface BsdOdds {
  home_win?: number;
  draw?: number;
  away_win?: number;
  btts_yes?: number;
  btts_no?: number;
  over_15_goals?: number;
  under_15_goals?: number;
  over_25_goals?: number;
  under_25_goals?: number;
  over_35_goals?: number;
  under_35_goals?: number;
}

export interface WcMatchOddsProps {
  lensMatchId: string;
  homeName: string;
  awayName: string;
  homeColour: string;
  awayColour: string;
}

/** Decimal odds → implied probability %, normalised across a market so the
 *  bookmaker overround is removed and the slice widths sum to 100. */
function impliedPct(values: (number | undefined)[]): (number | null)[] {
  const inv = values.map((v) => (v && v > 0 ? 1 / v : null));
  const total = inv.reduce<number>((s, p) => s + (p ?? 0), 0);
  if (total <= 0) return values.map(() => null);
  return inv.map((p) => (p == null ? null : Math.round((p / total) * 100)));
}

const fmt = (v: number | undefined) => (v != null ? v.toFixed(2) : "–");

function OddCell({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-2">
      <span className="font-mono text-[10px] uppercase tracking-wide text-white/35">{label}</span>
      <span className="mt-0.5 tabular-nums text-[15px] font-semibold text-white/90">{fmt(value)}</span>
    </div>
  );
}

export function WcMatchOdds({
  lensMatchId,
  homeName,
  awayName,
  homeColour,
  awayColour,
}: WcMatchOddsProps) {
  const [odds, setOdds] = useState<BsdOdds | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    const apply = (json: unknown) => {
      const o = (json as { odds?: BsdOdds } | null)?.odds;
      if (o && !cancelled) setOdds(o);
    };

    supabase
      .from("wc_odds_snapshots")
      .select("odds_json")
      .eq("lens_wc_match_id", lensMatchId)
      .maybeSingle()
      .then(({ data }) => apply(data?.odds_json));

    const channel = supabase
      .channel(`wc-odds-${lensMatchId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wc_odds_snapshots", filter: `lens_wc_match_id=eq.${lensMatchId}` },
        (payload) => apply((payload.new as { odds_json?: unknown }).odds_json),
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [lensMatchId]);

  if (!odds) return null;

  const has1x2 = odds.home_win != null || odds.draw != null || odds.away_win != null;
  const hasGoals =
    odds.over_25_goals != null || odds.over_15_goals != null || odds.over_35_goals != null;
  const hasBtts = odds.btts_yes != null || odds.btts_no != null;
  if (!has1x2 && !hasGoals && !hasBtts) return null;

  const [pHome, pDraw, pAway] = impliedPct([odds.home_win, odds.draw, odds.away_win]);

  return (
    <section className="rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-5">
      <div className="mb-4 flex items-center justify-between">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[2px] text-white/45">
          Match Odds
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wide text-white/25">
          Decimal odds
        </span>
      </div>

      {/* Match result (1X2) with normalised implied-probability bar */}
      {has1x2 && (
        <div className="mb-5">
          <div className="grid grid-cols-3 gap-2">
            <OddCell label={homeName} value={odds.home_win} />
            <OddCell label="Draw" value={odds.draw} />
            <OddCell label={awayName} value={odds.away_win} />
          </div>
          {(pHome != null || pDraw != null || pAway != null) && (
            <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
              <div style={{ width: `${pHome ?? 0}%`, background: `${homeColour}CC` }} />
              <div style={{ width: `${pDraw ?? 0}%`, background: "rgba(255,255,255,0.25)" }} />
              <div style={{ width: `${pAway ?? 0}%`, background: `${awayColour}CC` }} />
            </div>
          )}
        </div>
      )}

      {/* Total goals — over/under lines */}
      {hasGoals && (
        <div className="mb-5">
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[2px] text-white/30">
            Total goals
          </p>
          <div className="overflow-hidden rounded-lg border border-white/[0.06]">
            <div className="grid grid-cols-3 bg-white/[0.02] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wide text-white/30">
              <span>Line</span>
              <span className="text-center">Over</span>
              <span className="text-right">Under</span>
            </div>
            {[
              { line: "1.5", o: odds.over_15_goals, u: odds.under_15_goals },
              { line: "2.5", o: odds.over_25_goals, u: odds.under_25_goals },
              { line: "3.5", o: odds.over_35_goals, u: odds.under_35_goals },
            ]
              .filter((r) => r.o != null || r.u != null)
              .map((r) => (
                <div
                  key={r.line}
                  className="grid grid-cols-3 items-center border-t border-white/[0.04] px-3 py-2 text-[13px]"
                >
                  <span className="font-semibold text-white/70">{r.line}</span>
                  <span className="text-center tabular-nums font-semibold text-white/90">{fmt(r.o)}</span>
                  <span className="text-right tabular-nums font-semibold text-white/90">{fmt(r.u)}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Both teams to score */}
      {hasBtts && (
        <div>
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[2px] text-white/30">
            Both teams to score
          </p>
          <div className="grid grid-cols-2 gap-2">
            <OddCell label="Yes" value={odds.btts_yes} />
            <OddCell label="No" value={odds.btts_no} />
          </div>
        </div>
      )}
    </section>
  );
}
