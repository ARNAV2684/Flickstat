"use client";

import { useState, useTransition } from "react";
import { scoreMatch, type ScoreMatchResult } from "@/lib/actions/score-match";

/**
 * One-tap admin control: enter the canonical match number and score the whole
 * match. Resolves both provider ids itself and runs build-BSD → build-WhoScored
 * → release. The granular controls below remain for per-dimension debugging.
 */
export function ScoreMatchControl() {
  const [matchNo, setMatchNo] = useState(1);
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<ScoreMatchResult | null>(null);

  function run() {
    setResult(null);
    startTransition(async () => {
      setResult(await scoreMatch(matchNo));
    });
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-amber-300/20 bg-amber-300/[0.03] p-5">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-amber-300/70">
        Score this match · one tap
      </p>
      <p className="mt-1 mb-4 text-[13px] text-text-primary/55">
        Enter the match number — it resolves the BSD + WhoScored ids from the
        canonical match layer, builds all actuals, and releases (scores every
        entry) in one go.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[13px] text-text-primary/60">
          Match
          <input
            type="number"
            min={1}
            max={104}
            value={matchNo}
            onChange={(e) => setMatchNo(Number(e.target.value))}
            className="w-20 rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.02] px-3 py-2 text-[14px] text-text-primary focus:border-amber-300/40 focus:outline-none"
          />
        </label>
        <button
          onClick={run}
          disabled={isPending}
          className="rounded-lg bg-amber-300 px-4 py-2 text-[14px] font-semibold text-black transition hover:bg-amber-200 disabled:opacity-60"
        >
          {isPending ? "Scoring…" : "Score this match"}
        </button>
      </div>
      {result && (
        <div className="mt-3 text-[13px]">
          {result.ok ? (
            <p className="text-green-400">
              Scored {result.scoredEntries} entr{result.scoredEntries === 1 ? "y" : "ies"} ·
              dims: {result.written.length ? [...new Set(result.written)].join(", ") : "—"}
              {result.warnings.length > 0 && (
                <span className="block text-amber-300/80">
                  note: {result.warnings.join(" · ")}
                </span>
              )}
            </p>
          ) : (
            <p className="text-red-400">
              {result.error}
              {result.warnings && result.warnings.length > 0 && (
                <span className="block text-amber-300/80">
                  {result.warnings.join(" · ")}
                </span>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
