"use client";

import { useState } from "react";
import type { WcSeasonForm } from "@/types/wc";

/**
 * Club-season form per competition. Compact by default (Apps · G · A · Rating);
 * tap a row to expand the full per-competition breakdown. Keeps the table
 * mobile- and desktop-friendly while still exposing all the WhoScored stats.
 * Renders nothing when there's no form (minor-league players WhoScored doesn't
 * track) — those still get a totals/trophies-driven page.
 */

function HeaderCell({ label }: { label: string }) {
  return (
    <span className="w-10 text-center font-mono text-[11px] uppercase tracking-wide text-white/30 shrink-0">
      {label}
    </span>
  );
}

function CoreCell({ value, strong }: { value: string | number; strong?: boolean }) {
  return (
    <span
      className={`w-10 text-center font-mono text-[13px] shrink-0 ${
        strong ? "font-black text-white" : "text-white/55"
      }`}
    >
      {value}
    </span>
  );
}

function DetailStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-white/[0.05] bg-white/[0.015] px-2.5 py-2">
      <div className="font-mono text-[14px] font-bold text-white/90 tabular-nums leading-none">
        {value}
      </div>
      <div className="font-mono text-[10px] uppercase tracking-wide text-white/35 mt-1">
        {label}
      </div>
    </div>
  );
}

function Detail({ r }: { r: WcSeasonForm }) {
  const ratio = (a: number, t: number) => `${a}/${t}`;
  const stats: { label: string; value: string | number }[] = [
    { label: "Shots", value: r.shots },
    { label: "On target", value: r.shotsOnTarget },
    { label: "Key passes", value: r.keyPasses },
    ...(r.passAccuracyPct != null
      ? [{ label: "Pass %", value: `${r.passAccuracyPct}%` }]
      : []),
    { label: "Long balls", value: ratio(r.accurateLongBalls, r.totalLongBalls) },
    { label: "Crosses", value: ratio(r.accurateCrosses, r.totalCrosses) },
    { label: "Through balls", value: r.throughBalls },
    { label: "Tackles", value: r.totalTackles },
    { label: "Interceptions", value: r.interceptions },
    { label: "Clearances", value: r.clearances },
    { label: "Aerials won", value: r.aerialWon },
    { label: "Aerials lost", value: r.aerialLost },
    { label: "Dribbles", value: r.dribbles },
    { label: "Dispossessed", value: r.dispossessed },
    { label: "Fouls", value: r.fouls },
    { label: "Fouled", value: r.wasFouled },
    { label: "Offsides", value: r.offsides },
    { label: "MotM", value: r.manOfTheMatch },
    { label: "Yellow", value: r.yellow },
    { label: "Red", value: r.red },
  ];
  return (
    <div className="px-3 pb-3 pt-1 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
      {stats.map((s) => (
        <DetailStat key={s.label} label={s.label} value={s.value} />
      ))}
    </div>
  );
}

export function WcSeasonFormTable({ form }: { form: WcSeasonForm[] }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  if (form.length === 0) return null;

  const toggle = (c: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });

  return (
    <section>
      <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-white/25 mb-3">
        Club season form
      </h2>

      <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden">
        <div className="flex items-center px-3 py-2.5 border-b border-white/[0.05]">
          <span className="flex-1 min-w-0 font-mono text-[11px] uppercase tracking-wide text-white/30">
            Competition
          </span>
          <HeaderCell label="Apps" />
          <HeaderCell label="G" />
          <HeaderCell label="A" />
          <HeaderCell label="Rat" />
          <span className="w-5 shrink-0" />
        </div>

        <div className="divide-y divide-white/[0.04]">
          {form.map((r) => {
            const apps = `${r.appsStarted}${r.appsSub > 0 ? `(${r.appsSub})` : ""}`;
            const isOpen = open.has(r.competition);
            return (
              <div key={r.competition}>
                <button
                  type="button"
                  onClick={() => toggle(r.competition)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center px-3 py-3 text-left transition-colors hover:bg-white/[0.02]"
                >
                  <span className="flex-1 min-w-0 text-[14px] font-semibold text-white/90 truncate">
                    {r.competition}
                  </span>
                  <CoreCell value={apps} />
                  <CoreCell value={r.goals} />
                  <CoreCell value={r.assists} />
                  <CoreCell value={r.rating != null ? r.rating.toFixed(2) : "—"} strong />
                  <span className="w-5 shrink-0 flex justify-center">
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 16 16"
                      fill="none"
                      className={`text-white/40 transition-transform ${isOpen ? "rotate-180" : ""}`}
                    >
                      <path
                        d="M4 6l4 4 4-4"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </button>
                {isOpen && <Detail r={r} />}
              </div>
            );
          })}
        </div>
      </div>

      <p className="mt-2 font-mono text-[11px] text-white/25">
        Tap a competition for the full breakdown
      </p>
    </section>
  );
}
