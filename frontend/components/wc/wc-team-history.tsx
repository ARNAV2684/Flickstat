"use client";

import { useState } from "react";
import type { WcTeamHistoryRow } from "@/types/wc";

/**
 * All-time WC record. Each edition is colour-coded by finish — gold/silver/
 * bronze chips with medals for podium years, a tier-coloured left accent, and
 * a compact W-D-L · goals line — so the section scans as a story, not a stack
 * of identical cells. Recent editions show by default with a "show all" toggle.
 */
const INITIAL = 6;

interface Tier {
  color: string;
  bg: string;
  podium: boolean;
}

function finishTier(finish: string | null): Tier {
  switch (finish) {
    case "Winner":
      return { color: "#F5C518", bg: "rgba(245,197,24,0.14)", podium: true };
    case "Runner-up":
      return { color: "#CBD2DC", bg: "rgba(203,210,220,0.12)", podium: true };
    case "Third":
      return { color: "#D08B45", bg: "rgba(205,127,50,0.16)", podium: true };
    case "Fourth":
      return { color: "#AAB2BD", bg: "rgba(170,178,189,0.10)", podium: false };
    default:
      return { color: "rgba(var(--fs-ink-rgb),0.72)", bg: "rgba(var(--fs-ink-rgb),0.05)", podium: false };
  }
}

/** Small trophy glyph for title-winning editions (Lucide "trophy"). */
function TrophyIcon({ color }: { color: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="shrink-0"
    >
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}

export function WcTeamHistory({ rows }: { rows: WcTeamHistoryRow[] }) {
  const [expanded, setExpanded] = useState(false);
  if (rows.length === 0) {
    return (
      <section>
        <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25 mb-3">
          World Cup history
        </h2>
        <div className="rounded-[var(--radius-card)] border border-text-primary/[0.05] bg-text-primary/[0.018] px-4 py-6 text-center text-[14px] text-text-primary/45">
          First World Cup — no previous tournaments.
        </div>
      </section>
    );
  }

  const visible = expanded ? rows : rows.slice(0, INITIAL);

  return (
    <section>
      <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25 mb-3">
        World Cup history
      </h2>
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden divide-y divide-text-primary/[0.04]">
        {visible.map((r) => {
          const tier = finishTier(r.finish);
          return (
            <div
              key={r.tournament_year}
              className="flex items-center gap-3 px-4 py-3"
              style={{
                borderLeft: `3px solid ${tier.podium ? tier.color : "transparent"}`,
                background: tier.podium ? `${tier.color}0a` : undefined,
              }}
            >
              <span className="w-12 shrink-0 font-mono text-[15px] font-black text-text-primary tabular-nums">
                {r.tournament_year}
              </span>

              <div className="flex-1 min-w-0">
                <span
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[13px] font-semibold"
                  style={{ color: tier.color, background: tier.bg }}
                >
                  {r.finish === "Winner" && <TrophyIcon color={tier.color} />}
                  {r.finish ?? "—"}
                </span>
                {r.notable_note && (
                  <p className="text-[12px] text-text-primary/40 truncate mt-1">
                    {r.notable_note}
                  </p>
                )}
              </div>

              <div className="shrink-0 text-right">
                <p className="font-mono text-[13px] text-text-primary/55 tabular-nums">
                  {r.won ?? 0}W {r.drawn ?? 0}D {r.lost ?? 0}L
                </p>
                <p className="font-mono text-[11px] text-text-primary/30 tabular-nums mt-0.5">
                  {r.goals_for ?? 0}–{r.goals_against ?? 0} · {r.played ?? 0} gp
                </p>
              </div>
            </div>
          );
        })}

        {rows.length > INITIAL && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-full py-2.5 font-mono text-[12px] font-semibold text-text-primary/40 hover:text-text-primary/70 transition-colors"
          >
            {expanded ? "Show less" : `Show all ${rows.length} World Cups`}
          </button>
        )}
      </div>
    </section>
  );
}
