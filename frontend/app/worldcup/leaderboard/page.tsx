import type { Metadata } from "next";
import { Suspense } from "react";
import { getLeaderboard } from "@/lib/queries/predictions";

export const metadata: Metadata = {
  title: "Prediction Leaderboard · World Cup 2026 | FlickStat",
  description: "Who's reading the World Cup best — ranked by tactical prediction accuracy.",
};

export default function LeaderboardPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <header className="mb-6">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35">
          World Cup 2026 · Predictions
        </p>
        <h1 className="mt-1 text-[24px] font-bold text-white">Leaderboard</h1>
        <p className="mt-1 text-[13px] text-white/50">
          Ranked by total points across all scored matches. Points reward reading
          how games actually play out.
        </p>
      </header>
      <Suspense fallback={<div className="h-64" />}>
        <Board />
      </Suspense>
    </main>
  );
}

async function Board() {
  const rows = await getLeaderboard();

  if (rows.length === 0) {
    return (
      <div className="rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-6 text-center text-[14px] text-white/55">
        No scored matches yet — the leaderboard fills in once the first results
        are released.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018]">
      <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white/35">
        <span className="w-8">#</span>
        <span className="flex-1">Player</span>
        <span className="w-16 text-right">Acc %</span>
        <span className="w-14 text-right">Played</span>
        <span className="w-20 text-right">Points</span>
      </div>
      {rows.map((r) => (
        <div
          key={r.user_id}
          className="flex items-center gap-3 border-b border-white/[0.03] px-4 py-3 last:border-0"
        >
          <span className="w-8 font-mono text-[14px] font-bold text-white/70">
            {r.rank}
          </span>
          <span className="flex-1 truncate text-[14px] text-white/90">
            {r.name}
          </span>
          <span className="w-16 text-right font-mono text-[13px] text-white/60">
            {r.tactical_accuracy == null ? "—" : `${r.tactical_accuracy.toFixed(0)}%`}
          </span>
          <span className="w-14 text-right font-mono text-[13px] text-white/60">
            {r.matches_played}
          </span>
          <span className="w-20 text-right font-mono text-[14px] font-bold text-white">
            {r.total_points.toFixed(0)}
          </span>
        </div>
      ))}
    </div>
  );
}
