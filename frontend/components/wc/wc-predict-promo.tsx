import Link from "next/link";
import { wcMatchHref } from "@/lib/constants/wc";
import type { WcFixtureRow } from "@/types/wc";

/**
 * Prediction-game sneak peek for the bottom of the hub. Until now the feature
 * was only discoverable via the "Predict" button on a match page — this gives
 * it a shop window: what the game is, how points work, and a direct CTA to
 * predict the next match (+ a link to the leaderboard).
 */

const HOW = [
  { k: "Call the shape", v: "Scoreline, formations, the flanks each side will attack." },
  { k: "Lock before kickoff", v: "Predictions close when the match starts — no hindsight." },
  { k: "Climb the board", v: "Points reward reading how the game actually plays out." },
];

export function WcPredictPromo({ nextMatch }: { nextMatch: WcFixtureRow | null }) {
  const hasTeams = !!(nextMatch && nextMatch.home_country && nextMatch.away_country);
  const ctaHref = nextMatch
    ? `${wcMatchHref(nextMatch.match_no)}/predict`
    : "/worldcup/leaderboard";
  const ctaLabel = hasTeams
    ? `Predict ${nextMatch!.home_country} vs ${nextMatch!.away_country}`
    : "Make your first prediction";

  return (
    <section className="lg:max-w-3xl lg:mx-auto">
      <div
        className="relative overflow-hidden rounded-[var(--radius-card)] border border-amber-400/20 bg-text-primary/[0.018] p-6 md:p-8"
        style={{ background: "linear-gradient(135deg, rgba(245,197,24,0.06), transparent 55%)" }}
      >
        <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-amber-300/70">
          New · Prediction Game
        </p>
        <h2 className="mt-2 text-[22px] md:text-[26px] font-black text-text-primary">
          Think you can read the game?
        </h2>
        <p className="mt-2 max-w-xl text-[13px] md:text-[14px] text-text-primary/55">
          Don&apos;t just watch the World Cup — call it. Predict how each match unfolds,
          not just who wins, and see how your tactical read stacks up against everyone else.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {HOW.map((s) => (
            <div key={s.k} className="rounded-xl border border-text-primary/[0.05] bg-text-primary/[0.02] p-3.5">
              <p className="text-[12px] font-bold text-text-primary/80">{s.k}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-text-primary/45">{s.v}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href={ctaHref}
            className="inline-flex items-center gap-2 rounded-[var(--radius-card)] border border-amber-400/30 bg-amber-400/[0.08] px-4 py-2.5 text-[14px] font-semibold text-amber-100 transition hover:bg-amber-400/[0.16]"
          >
            <span aria-hidden>▶</span> {ctaLabel}
          </Link>
          <Link
            href="/worldcup/leaderboard"
            className="text-[13px] font-medium text-text-primary/45 transition-colors hover:text-text-primary/80"
          >
            View leaderboard →
          </Link>
        </div>
      </div>
    </section>
  );
}
