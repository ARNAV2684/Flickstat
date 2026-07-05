"use client";

import { useState, useTransition } from "react";
import {
  buildWhoscoredActuals,
  type BuildWhoscoredResult,
} from "@/lib/actions/build-whoscored-actuals";

export function BuildWhoscoredControl() {
  const [matchNo, setMatchNo] = useState(1);
  const [whoscoredMatchId, setWhoscoredMatchId] = useState("");
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<BuildWhoscoredResult | null>(null);

  function run() {
    setResult(null);
    startTransition(async () => {
      setResult(await buildWhoscoredActuals(matchNo, whoscoredMatchId));
    });
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
        Build actuals from WhoScored
      </p>
      <p className="mt-1 mb-4 text-[13px] text-text-primary/50">
        Builds <b>flanks</b> + <b>pass connections</b> from{" "}
        <code className="font-mono text-[12px] text-text-primary/70">wc_raw_whoscored_events_players</code>{" "}
        and <b>formation</b> from{" "}
        <code className="font-mono text-[12px] text-text-primary/70">wc_raw_whoscored_lineups</code>. Skips
        whichever source isn&apos;t scraped yet.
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
            className="w-20 rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.02] px-3 py-2 text-[14px] text-text-primary focus:border-text-primary/20 focus:outline-none"
          />
        </label>
        <label className="flex items-center gap-2 text-[13px] text-text-primary/60">
          WhoScored match_id
          <input
            type="text"
            value={whoscoredMatchId}
            onChange={(e) => setWhoscoredMatchId(e.target.value)}
            placeholder="e.g. 1953853"
            className="w-36 rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.02] px-3 py-2 text-[14px] text-text-primary placeholder:text-text-primary/35 focus:border-text-primary/20 focus:outline-none"
          />
        </label>
        <button
          onClick={run}
          disabled={isPending || !whoscoredMatchId}
          className="rounded-lg bg-text-primary px-4 py-2 text-[14px] font-semibold text-black transition hover:bg-text-primary/90 disabled:opacity-60"
        >
          {isPending ? "Building…" : "Build WhoScored"}
        </button>
      </div>
      {result && (
        <p
          className={`mt-3 text-[13px] ${result.ok ? "text-green-400" : "text-red-400"}`}
        >
          {result.ok
            ? `Wrote ${result.written.join(", ") || "—"}${result.skipped.length ? ` · skipped ${result.skipped.join(", ")}` : ""}.`
            : result.error}
        </p>
      )}
    </div>
  );
}
