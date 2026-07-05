"use client";

import { useState, useTransition } from "react";
import {
  buildActualsFromBsd,
  type BuildActualsResult,
} from "@/lib/actions/build-actuals";

export function BuildActualsControl() {
  const [matchNo, setMatchNo] = useState(1);
  const [bsdEventId, setBsdEventId] = useState(206693);
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<BuildActualsResult | null>(null);

  function run() {
    setResult(null);
    startTransition(async () => {
      setResult(await buildActualsFromBsd(matchNo, bsdEventId));
    });
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35">
        Build actuals from BSD
      </p>
      <p className="mt-1 mb-4 text-[13px] text-text-primary/50">
        Reads the scraped <code className="font-mono text-[12px] text-text-primary/70">wc_raw_bsd_*</code> rows
        for the given event and writes <code className="font-mono text-[12px] text-text-primary/70">pg_actuals</code>{" "}
        (possession, shots-on-target, shot map). Run this before Release.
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
          BSD event
          <input
            type="number"
            min={1}
            value={bsdEventId}
            onChange={(e) => setBsdEventId(Number(e.target.value))}
            className="w-28 rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.02] px-3 py-2 text-[14px] text-text-primary focus:border-text-primary/20 focus:outline-none"
          />
        </label>
        <button
          onClick={run}
          disabled={isPending}
          className="rounded-lg bg-text-primary px-4 py-2 text-[14px] font-semibold text-black transition hover:bg-text-primary/90 disabled:opacity-60"
        >
          {isPending ? "Building…" : "Build actuals"}
        </button>
      </div>
      {result && (
        <p
          className={`mt-3 text-[13px] ${result.ok ? "text-green-400" : "text-red-400"}`}
        >
          {result.ok
            ? `Wrote ${result.written.length} dimension${result.written.length === 1 ? "" : "s"} → ${result.written.join(", ")}.`
            : result.error}
        </p>
      )}
    </div>
  );
}
