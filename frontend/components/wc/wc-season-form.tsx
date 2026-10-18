"use client";

import { useState } from "react";
import type { WcSeasonForm } from "@/types/wc";

/**
 * Club-season form per competition. Compact by default (Played · Goals ·
 * Assists · Rating); tap a row to expand the full per-competition breakdown.
 * Keeps the table mobile- and desktop-friendly while still exposing all the
 * WhoScored stats.
 * Renders nothing when there's no form (minor-league players WhoScored doesn't
 * track) — those still get a totals/trophies-driven page.
 *
 * Competitions WhoScored only has a SUMMARY for (e.g. World Cup qualifiers —
 * apps/goals/assists present but every detailed event stat 0) keep their summary
 * row but are NOT expandable, so we never render a grid of zeros.
 */

function HeaderCell({ label }: { label: string }) {
  return (
    <span className="w-12 text-center font-mono text-[10px] uppercase tracking-wide text-text-primary/30 shrink-0">
      {label}
    </span>
  );
}

function CoreCell({ value, strong }: { value: string | number; strong?: boolean }) {
  return (
    <span
      className={`w-12 text-center font-mono text-[13px] shrink-0 ${
        strong ? "font-black text-text-primary" : "text-text-primary/55"
      }`}
    >
      {value}
    </span>
  );
}

function DetailStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-text-primary/[0.05] bg-text-primary/[0.015] px-2.5 py-2">
      <div className="font-mono text-[14px] font-bold text-text-primary/90 tabular-nums leading-none">
        {value}
      </div>
      <div className="font-mono text-[10px] uppercase tracking-wide text-text-primary/35 mt-1">
        {label}
      </div>
    </div>
  );
}

function Detail({ r }: { r: WcSeasonForm }) {
  const ratio = (a: number, t: number) => `${a}/${t}`;
  const stats: { label: string; value: string | number }[] = [
    { label: "Shots", value: r.shots },
    { label: "Shots on target", value: r.shotsOnTarget },
    { label: "Key passes", value: r.keyPasses },
    ...(r.passAccuracyPct != null
      ? [{ label: "Pass accuracy", value: `${r.passAccuracyPct}%` }]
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
    { label: "Fouls won", value: r.wasFouled },
    { label: "Offsides", value: r.offsides },
    { label: "Man of the match", value: r.manOfTheMatch },
    { label: "Yellow cards", value: r.yellow },
    { label: "Red cards", value: r.red },
  ];
  return (
    <div className="px-3 pb-3 pt-1 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
      {stats.map((s) => (
        <DetailStat key={s.label} label={s.label} value={s.value} />
      ))}
    </div>
  );
}

/**
 * True when WhoScored actually carries the per-competition event breakdown.
 * Some competitions only ship the apps/goals/assists summary — every detailed
 * field is 0 — so we hide the empty grid rather than show a wall of zeros.
 */
function hasDetail(r: WcSeasonForm): boolean {
  return (
    r.shots > 0 ||
    r.shotsOnTarget > 0 ||
    r.keyPasses > 0 ||
    r.totalPasses > 0 ||
    r.totalLongBalls > 0 ||
    r.totalCrosses > 0 ||
    r.throughBalls > 0 ||
    r.totalTackles > 0 ||
    r.interceptions > 0 ||
    r.clearances > 0 ||
    r.aerialWon > 0 ||
    r.aerialLost > 0 ||
    r.dribbles > 0 ||
    r.dispossessed > 0 ||
    r.fouls > 0 ||
    r.wasFouled > 0 ||
    r.offsides > 0 ||
    r.manOfTheMatch > 0 ||
    r.yellow > 0 ||
    r.red > 0
  );
}

export function WcSeasonFormTable({ form }: { form: WcSeasonForm[] }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  if (form.length === 0) return null;
  const anyDetail = form.some(hasDetail);
  const anySub = form.some((r) => r.appsSub > 0);
  const footnotes = [
    ...(anySub ? ["7(2) = 7 starts + 2 as substitute"] : []),
    ...(anyDetail ? ["tap a competition for the full breakdown"] : []),
  ];

  const toggle = (c: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });

  return (
    <section>
      <h2 className="font-mono text-[18px] uppercase tracking-[2.5px] text-orange-500 mb-3">
        Club season form
      </h2>

      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
        <div className="flex items-center px-3 py-2.5 border-b border-text-primary/[0.05]">
          <span className="flex-1 min-w-0 font-mono text-[11px] uppercase tracking-wide text-text-primary/30">
            Competition
          </span>
          <HeaderCell label="Played" />
          <HeaderCell label="Goals" />
          <HeaderCell label="Assists" />
          <HeaderCell label="Rating" />
          <span className="w-5 shrink-0" />
        </div>

        <div className="divide-y divide-text-primary/[0.04]">
          {form.map((r) => {
            const apps = `${r.appsStarted}${r.appsSub > 0 ? `(${r.appsSub})` : ""}`;
            const detail = hasDetail(r);
            const isOpen = detail && open.has(r.competition);
            const rowContent = (
              <>
                <span className="flex-1 min-w-0 text-[14px] font-semibold text-text-primary/90 truncate">
                  {r.competition}
                </span>
                <CoreCell value={apps} />
                <CoreCell value={r.goals} />
                <CoreCell value={r.assists} />
                <CoreCell value={r.rating != null ? r.rating.toFixed(2) : "—"} strong />
                <span className="w-5 shrink-0 flex justify-center">
                  {detail && (
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 16 16"
                      fill="none"
                      className={`text-text-primary/40 transition-transform ${isOpen ? "rotate-180" : ""}`}
                    >
                      <path
                        d="M4 6l4 4 4-4"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </span>
              </>
            );
            return (
              <div key={r.competition}>
                {detail ? (
                  <button
                    type="button"
                    onClick={() => toggle(r.competition)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center px-3 py-3 text-left transition-colors hover:bg-text-primary/[0.02]"
                  >
                    {rowContent}
                  </button>
                ) : (
                  <div className="w-full flex items-center px-3 py-3">{rowContent}</div>
                )}
                {isOpen && <Detail r={r} />}
              </div>
            );
          })}
        </div>
      </div>

      {footnotes.length > 0 && (
        <p className="mt-2 font-mono text-[11px] text-text-primary/25">
          {footnotes.join(" · ")}
        </p>
      )}
    </section>
  );
}
