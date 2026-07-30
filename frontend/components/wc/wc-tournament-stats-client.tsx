"use client";

import { useState } from "react";
import { WC_THEME } from "@/lib/constants/wc";
import type { WcPlayerProfile } from "@/types/wc";
import { Shareable } from "@/components/ui/shareable";

interface Cell {
  label: string;
  value: string;
  accent?: boolean;
}

export function WcTournamentStatsClient({
  player,
  stats,
  accent,
}: {
  player: WcPlayerProfile;
  stats: any;
  accent: string;
}) {
  const [isPer90, setIsPer90] = useState(false);

  const p90 = stats.minutes > 0 ? 90 / stats.minutes : 0;
  const f1 = (n: number) => n.toFixed(1);
  const f2 = (n: number) => n.toFixed(2);

  // Convert these specific stats when isPer90 is active
  const formatStat = (key: string, value: number, isFloat = false) => {
    if (!isPer90) {
      return isFloat ? f1(value) : String(value);
    }
    return f2(value * p90);
  };

  const getLabel = (label: string) => {
    return isPer90 ? `${label}/90` : label;
  };

  const groups = [
    {
      title: "Overview",
      cells: [
        { label: "Matches", value: String(stats.apps) },
        { label: "Minutes", value: String(stats.minutes) },
        { label: "Pass %", value: `${stats.pass_accuracy}%` },
        ...(stats.rating != null ? [{ label: "Rating", value: stats.rating.toFixed(2), accent: true }] : []),
      ],
    },
    {
      title: "Attacking Threat",
      cells: [
        { label: getLabel("Goals"), value: formatStat("Goals", stats.goals), accent: true },
        { label: getLabel("xG"), value: formatStat("xG", stats.xg, true) },
        { label: getLabel("Shots"), value: formatStat("Shots", stats.shots) },
      ],
    },
    {
      title: "Creative Output",
      cells: [
        { label: getLabel("Assists"), value: formatStat("Assists", stats.assists), accent: true },
        { label: getLabel("xA"), value: formatStat("xA", stats.xa, true) },
        { label: getLabel("Key Passes"), value: formatStat("Key Passes", stats.key_passes) },
      ],
    },
    {
      title: "Defending",
      cells: [
        { label: getLabel("Tackles"), value: formatStat("Tackles", stats.tackles) },
        { label: getLabel("Interceptions"), value: formatStat("Interceptions", stats.interceptions) },
      ],
    },
  ];

  return (
    <Shareable filename={`wc-stats-${player.lens_wc_player_id}`} bgColor="#1A1819">
      <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.07] bg-text-primary/[0.018] p-4 md:p-5">
        {/* WC spark: gold + nation-accent radial wash (top corners), like the hub shell */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              `radial-gradient(ellipse 55% 90% at 100% 0%, ${accent}24, transparent 55%),` +
              `radial-gradient(ellipse 50% 80% at 0% 0%, ${WC_THEME.gold}1a, transparent 55%)`,
          }}
        />
        {/* Gold hairline accent */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{ background: `linear-gradient(90deg, transparent, ${WC_THEME.gold}66, transparent)` }}
        />

        <div className="relative">
          <div className="mb-6 flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/2026_FIFA_World_Cup.svg" alt="world cup logo" className="h-5 w-5 w-auto opacity-90" />
            <span
              className="font-mono text-[18px] font-bold uppercase tracking-[2.5px]"
              style={{ color: WC_THEME.gold }}
            >
              World Cup 2026
            </span>
            <span className="font-mono text-[18px] uppercase tracking-wide text-text-primary/25 hidden sm:inline">
              · {player.full_name}
            </span>
            <span className="font-mono text-[18px] uppercase tracking-wide text-text-primary/25 hidden sm:inline">
              · {player.nation?.country_name ?? "Tournament"}
            </span>

            <div className="ml-auto flex items-center gap-2">
              <span className="text-xs font-mono font-medium text-text-primary/60">Per 90</span>
              <button
                type="button"
                role="switch"
                aria-checked={isPer90}
                onClick={() => setIsPer90(!isPer90)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/75 ${
                  isPer90 ? "bg-[#FF7F50]" : "bg-text-primary/20"
                }`}
              >
                <span className="sr-only">Toggle per 90</span>
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-text-primary shadow-lg ring-0 transition duration-200 ease-in-out ${
                    isPer90 ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-6">
            {groups.map((g) => (
              <div key={g.title}>
                <h3 className="mb-3 font-mono text-[16px] uppercase tracking-widest text-text-primary/70">
                  {g.title}
                </h3>
                <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-6">
                  {g.cells.map((c) => (
                    <div key={c.label}>
                      <div
                        className="font-mono text-[19px] md:text-[20px] font-bold leading-none tabular-nums"
                        style={{ color: c.accent ? WC_THEME.gold : "rgba(var(--fs-ink-rgb),0.92)" }}
                      >
                        {c.value}
                      </div>
                      <div className="mt-1.5 font-mono text-[9.5px] md:text-[12px] uppercase tracking-wide text-text-primary/35">
                        {c.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </Shareable>
  );
}
