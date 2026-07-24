"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

/**
 * Match odds island (pre-match / in-play page). Two tiers, both from BSD:
 *   • odds_detailed_json — the rich per-bookmaker feed, collapsed by the scraper
 *     to {market → outcome → {consensus, best, best_book, movement}}. Preferred.
 *   • odds_json — the older consensus blob ({home_win, draw, ...}). Fallback so
 *     the island still renders if the detailed feed hasn't landed for a match.
 *
 * Display policy: the headline price is the MARKET CONSENSUS (average across
 * books), not the best available price, and bookmaker names are never shown —
 * FlickStat has no click-through, so "2.10 at Betano" is information a reader
 * can't act on (and most readers only know their own platform). The book
 * COUNT stays in the header as a credibility signal, and the movement arrows
 * + implied-probability bar carry the analytics story.
 *
 * Reads by lens_wc_match_id + subscribes to realtime; renders nothing until odds
 * exist. Polymarket is shown only if BSD ever exposes it (none for WC matches yet).
 */

interface Outcome {
  outcome: string;
  outcome_name?: string | null;
  line?: number | null;
  consensus?: number | null;
  best?: number | null;
  best_book?: string | null;
  movement?: string | null;
}
type Market = Record<string, Outcome>;
interface Detailed {
  markets?: Record<string, Market>;
  bookmaker_count?: number;
}
interface Consensus {
  home_win?: number; draw?: number; away_win?: number;
  btts_yes?: number; btts_no?: number;
  over_15_goals?: number; under_15_goals?: number;
  over_25_goals?: number; under_25_goals?: number;
  over_35_goals?: number; under_35_goals?: number;
}

export interface WcMatchOddsProps {
  lensMatchId: string;
  homeName: string;
  awayName: string;
  homeColour: string;
  awayColour: string;
}

const fmt = (v: number | null | undefined) => (v != null ? v.toFixed(2) : "–");

/** Decimal odds → normalised implied probability % across a market. */
function impliedPct(values: (number | undefined | null)[]): (number | null)[] {
  const inv = values.map((v) => (v && v > 0 ? 1 / v : null));
  const total = inv.reduce<number>((s, p) => s + (p ?? 0), 0);
  if (total <= 0) return values.map(() => null);
  return inv.map((p) => (p == null ? null : Math.round((p / total) * 100)));
}

/** ▼ shortening (price firming) / ▲ drifting (price lengthening). */
function Movement({ m }: { m?: string | null }) {
  if (m === "SHORTENING") return <span className="text-[10px] text-emerald-400/80">▼</span>;
  if (m === "DRIFTING") return <span className="text-[10px] text-rose-400/70">▲</span>;
  return null;
}

/** One priced outcome: the market-consensus price + movement. No book names. */
function OutcomeCell({ label, o }: { label: string; o?: Outcome }) {
  const price = o?.consensus ?? o?.best ?? null;
  return (
    <div className="flex flex-col items-center rounded-lg border border-text-primary/[0.06] bg-text-primary/[0.02] px-2 py-2">
      <span className="max-w-full truncate font-mono text-[10px] uppercase tracking-wide text-text-primary/35">
        {label}
      </span>
      <span className="mt-0.5 flex items-center gap-1 tabular-nums text-[15px] font-semibold text-text-primary/90">
        {fmt(price)} <Movement m={o?.movement} />
      </span>
    </div>
  );
}

function MarketBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <p className="mb-2 font-mono text-[10px] uppercase tracking-[2px] text-text-primary/30">{title}</p>
      {children}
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
  const [detailed, setDetailed] = useState<Detailed | null>(null);
  const [consensus, setConsensus] = useState<Consensus | null>(null);
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const apply = (row: { odds_json?: unknown; odds_detailed_json?: unknown } | null | undefined) => {
      if (cancelled || !row) return;
      const d = row.odds_detailed_json as Detailed | null;
      if (d?.markets) setDetailed(d);
      const c = (row.odds_json as { odds?: Consensus } | null)?.odds;
      if (c) setConsensus(c);
    };

    supabase
      .from("wc_odds_snapshots")
      .select("odds_json, odds_detailed_json")
      .eq("lens_wc_match_id", lensMatchId)
      .maybeSingle()
      .then(({ data }) => apply(data));

    const channel = supabase
      .channel(`wc-odds-${lensMatchId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wc_odds_snapshots", filter: `lens_wc_match_id=eq.${lensMatchId}` },
        (payload) => apply(payload.new as { odds_json?: unknown; odds_detailed_json?: unknown }),
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [lensMatchId]);

  const m = detailed?.markets;

  // ── Detailed tier ──────────────────────────────────────────────────────────
  if (m && Object.keys(m).length > 0) {
    const r = m["1x2"];
    const [pH, pD, pA] = r
      ? impliedPct([r["HOME"]?.consensus, r["DRAW"]?.consensus, r["AWAY"]?.consensus])
      : [null, null, null];
    const ou = (line: string) => m["over_under_" + line.replace(".", "")] ?? {};
    const goalsRows = ["1.5", "2.5", "3.5"]
      .map((l) => ({ l, mk: ou(l) }))
      .filter(({ mk }) => Object.keys(mk).length > 0);
    const dc = m["double_chance"];
    const dnb = m["draw_no_bet"];
    const corners = m["corners_1x2"];

    return (
      <section className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5">
        <div className="mb-4 flex items-center justify-between">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/45">
            Match Odds
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wide text-text-primary/25">
            {detailed?.bookmaker_count ? `market avg · ${detailed.bookmaker_count} books` : "Market avg"}
          </span>
        </div>

        {r && (
          <MarketBlock title="Match result">
            <div className="grid grid-cols-3 gap-2">
              <OutcomeCell label={homeName} o={r["HOME"]} />
              <OutcomeCell label="Draw" o={r["DRAW"]} />
              <OutcomeCell label={awayName} o={r["AWAY"]} />
            </div>
            {(pH != null || pD != null || pA != null) && (
              <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-text-primary/[0.05]">
                <div style={{ width: `${pH ?? 0}%`, background: `${homeColour}CC` }} />
                <div style={{ width: `${pD ?? 0}%`, background: "rgba(var(--fs-ink-rgb),0.25)" }} />
                <div style={{ width: `${pA ?? 0}%`, background: `${awayColour}CC` }} />
              </div>
            )}
          </MarketBlock>
        )}

        {goalsRows.length > 0 && (
          <MarketBlock title="Total goals">
            <div className="overflow-hidden rounded-lg border border-text-primary/[0.06]">
              <div className="grid grid-cols-3 bg-text-primary/[0.02] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wide text-text-primary/30">
                <span>Line</span><span className="text-center">Over</span><span className="text-right">Under</span>
              </div>
              {goalsRows.map(({ l, mk }) => (
                <div key={l} className="grid grid-cols-3 items-center border-t border-text-primary/[0.04] px-3 py-2 text-[13px]">
                  <span className="font-semibold text-text-primary/70">{l}</span>
                  <span className="flex items-center justify-center gap-1 tabular-nums font-semibold text-text-primary/90">
                    {fmt(mk[`over@${l}`]?.consensus ?? mk[`over@${l}`]?.best)} <Movement m={mk[`over@${l}`]?.movement} />
                  </span>
                  <span className="flex items-center justify-end gap-1 tabular-nums font-semibold text-text-primary/90">
                    {fmt(mk[`under@${l}`]?.consensus ?? mk[`under@${l}`]?.best)} <Movement m={mk[`under@${l}`]?.movement} />
                  </span>
                </div>
              ))}
            </div>
          </MarketBlock>
        )}

        {m["btts"] && (
          <MarketBlock title="Both teams to score">
            <div className="grid grid-cols-2 gap-2">
              <OutcomeCell label="Yes" o={m["btts"]["yes"]} />
              <OutcomeCell label="No" o={m["btts"]["no"]} />
            </div>
          </MarketBlock>
        )}

        {/* Extra markets behind a toggle to keep the default view tight */}
        {(dc || dnb || corners) && (
          <>
            {showMore && (
              <>
                {dnb && (
                  <MarketBlock title="Draw no bet">
                    <div className="grid grid-cols-2 gap-2">
                      <OutcomeCell label={homeName} o={dnb["HOME"]} />
                      <OutcomeCell label={awayName} o={dnb["AWAY"]} />
                    </div>
                  </MarketBlock>
                )}
                {dc && (
                  <MarketBlock title="Double chance">
                    <div className="grid grid-cols-3 gap-2">
                      <OutcomeCell label={`${homeName} / Draw`} o={dc["1X"]} />
                      <OutcomeCell label="No draw" o={dc["12"]} />
                      <OutcomeCell label={`Draw / ${awayName}`} o={dc["X2"]} />
                    </div>
                  </MarketBlock>
                )}
                {corners && (
                  <MarketBlock title="Most corners">
                    <div className="grid grid-cols-3 gap-2">
                      <OutcomeCell label={homeName} o={corners["HOME"]} />
                      <OutcomeCell label="Tie" o={corners["DRAW"]} />
                      <OutcomeCell label={awayName} o={corners["AWAY"]} />
                    </div>
                  </MarketBlock>
                )}
              </>
            )}
            <button
              onClick={() => setShowMore((v) => !v)}
              className="w-full rounded-xl border border-text-primary/[0.06] bg-text-primary/[0.012] py-2 font-mono text-[11px] uppercase tracking-[2px] text-text-primary/45 transition-colors hover:border-text-primary/[0.12] hover:text-text-primary/70"
            >
              {showMore ? "Show less" : "More markets"}
            </button>
          </>
        )}
      </section>
    );
  }

  // ── Consensus fallback (no detailed feed yet) ────────────────────────────────
  if (!consensus) return null;
  const c = consensus;
  const has1x2 = c.home_win != null || c.draw != null || c.away_win != null;
  const [cH, cD, cA] = impliedPct([c.home_win, c.draw, c.away_win]);
  const goals = [
    { l: "1.5", o: c.over_15_goals, u: c.under_15_goals },
    { l: "2.5", o: c.over_25_goals, u: c.under_25_goals },
    { l: "3.5", o: c.over_35_goals, u: c.under_35_goals },
  ].filter((g) => g.o != null || g.u != null);
  if (!has1x2 && goals.length === 0 && c.btts_yes == null) return null;

  return (
    <section className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5">
      <div className="mb-4 flex items-center justify-between">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/45">Match Odds</span>
        <span className="font-mono text-[10px] uppercase tracking-wide text-text-primary/25">Decimal odds</span>
      </div>

      {has1x2 && (
        <MarketBlock title="Match result">
          <div className="grid grid-cols-3 gap-2">
            <OutcomeCell label={homeName} o={{ outcome: "HOME", consensus: c.home_win }} />
            <OutcomeCell label="Draw" o={{ outcome: "DRAW", consensus: c.draw }} />
            <OutcomeCell label={awayName} o={{ outcome: "AWAY", consensus: c.away_win }} />
          </div>
          {(cH != null || cD != null || cA != null) && (
            <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-text-primary/[0.05]">
              <div style={{ width: `${cH ?? 0}%`, background: `${homeColour}CC` }} />
              <div style={{ width: `${cD ?? 0}%`, background: "rgba(var(--fs-ink-rgb),0.25)" }} />
              <div style={{ width: `${cA ?? 0}%`, background: `${awayColour}CC` }} />
            </div>
          )}
        </MarketBlock>
      )}

      {goals.length > 0 && (
        <MarketBlock title="Total goals">
          <div className="overflow-hidden rounded-lg border border-text-primary/[0.06]">
            <div className="grid grid-cols-3 bg-text-primary/[0.02] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wide text-text-primary/30">
              <span>Line</span><span className="text-center">Over</span><span className="text-right">Under</span>
            </div>
            {goals.map((g) => (
              <div key={g.l} className="grid grid-cols-3 items-center border-t border-text-primary/[0.04] px-3 py-2 text-[13px]">
                <span className="font-semibold text-text-primary/70">{g.l}</span>
                <span className="text-center tabular-nums font-semibold text-text-primary/90">{fmt(g.o)}</span>
                <span className="text-right tabular-nums font-semibold text-text-primary/90">{fmt(g.u)}</span>
              </div>
            ))}
          </div>
        </MarketBlock>
      )}

      {(c.btts_yes != null || c.btts_no != null) && (
        <MarketBlock title="Both teams to score">
          <div className="grid grid-cols-2 gap-2">
            <OutcomeCell label="Yes" o={{ outcome: "yes", consensus: c.btts_yes }} />
            <OutcomeCell label="No" o={{ outcome: "no", consensus: c.btts_no }} />
          </div>
        </MarketBlock>
      )}
    </section>
  );
}
