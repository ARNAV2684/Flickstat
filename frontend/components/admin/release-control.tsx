"use client";

import { useState, useTransition } from "react";
import { releaseResults, type ReleaseResult } from "@/lib/actions/release-results";

export function ReleaseControl() {
  const [matchNo, setMatchNo] = useState(1);
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<ReleaseResult | null>(null);

  function run() {
    setResult(null);
    startTransition(async () => {
      setResult(await releaseResults(matchNo));
    });
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
        Release results
      </p>
      <p className="mt-1 mb-4 text-[13px] text-text-primary/50">
        Scores every prediction for a match against its released actuals, then
        publishes them to the leaderboard. Re-running re-scores.
      </p>
      <div className="flex items-center gap-3">
        <label className="text-[13px] text-text-primary/60">Match</label>
        <input
          type="number"
          min={1}
          max={104}
          value={matchNo}
          onChange={(e) => setMatchNo(Number(e.target.value))}
          className="w-24 rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.02] px-3 py-2 text-[14px] text-text-primary focus:border-text-primary/20 focus:outline-none"
        />
        <button
          onClick={run}
          disabled={isPending}
          className="rounded-lg bg-text-primary px-4 py-2 text-[14px] font-semibold text-black transition hover:bg-text-primary/90 disabled:opacity-60"
        >
          {isPending ? "Scoring…" : "Release"}
        </button>
      </div>
      {result && (
        <p
          className={`mt-3 text-[13px] ${result.ok ? "text-green-400" : "text-red-400"}`}
        >
          {result.ok
            ? `Released — scored ${result.scoredEntries} ${result.scoredEntries === 1 ? "entry" : "entries"}.`
            : result.error}
        </p>
      )}
    </div>
  );
}
