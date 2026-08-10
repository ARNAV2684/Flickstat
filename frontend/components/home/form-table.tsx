"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { FormTableRow } from "@/types/team";
import { LeagueFilter, ScopeNote } from "@/components/ui/league-filter";
import { useLeagueScope } from "@/lib/home/league-scope";
import { dummyLeague } from "@/lib/home/dummy-leagues";

/**
 * Form Table — last-5 results sorted by recent form. Shows top 6 by
 * default with a "Show All" toggle to expand to all 20 teams.
 * Colour-coded dots: green (W), grey (D), red (L).
 *
 * Ranks one league's teams against each other, so it carries a league filter.
 * `formTable` is the live Premier League data; the other four leagues show
 * placeholder form until their ingest lands.
 */

const INITIAL = 6;

const FORM_DOT: Record<string, { bg: string; label: string }> = {
  W: { bg: "rgba(74,222,128,0.85)", label: "Win" },
  D: { bg: "rgba(160,160,170,0.5)", label: "Draw" },
  L: { bg: "rgba(248,113,113,0.7)", label: "Loss" },
};

interface Props {
  formTable: FormTableRow[];
}

export function FormTable({ formTable }: Props) {
  const [expanded, setExpanded] = useState(false);
  const { league, setLeague } = useLeagueScope();

  const sample = dummyLeague(league);
  const rows = sample?.formTable ?? formTable;

  if (rows.length === 0) return null;

  const visible = expanded ? rows : rows.slice(0, INITIAL);
  const hasMore = rows.length > INITIAL;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-3">
        <div className="flex items-baseline gap-2 min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25">
            Form Guide &middot; Last 5
          </p>
          <ScopeNote league={league} />
        </div>
        <LeagueFilter
          variant="compact"
          value={league}
          onChange={(id) => {
            setLeague(id);
            setExpanded(false);
          }}
          label="Filter the form guide by league"
        />
      </div>

      <div
        className={`rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden ${
          sample ? "[&_a]:pointer-events-none" : ""
        }`}
      >
        {/* Header */}
        <div className="flex items-center px-4 py-2.5 border-b border-text-primary/[0.05]">
          <span className="w-6 font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20 text-center">#</span>
          <span className="flex-1 font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20 pl-2">Team</span>
          <span className="w-[120px] font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20 text-center">Last 5</span>
          <span className="w-12 font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20 text-right">Pts</span>
        </div>

        {visible.map((row, i) => {
          const colour = row.colour_primary ?? "#555";
          const slug = row.normalized_name.replace(/ /g, "-");
          // The form-table RPC returns the last 5 results newest-first.
          // Reverse so the row reads chronologically left→right (oldest →
          // newest), matching the Premier League / Sky Sports convention.
          const formChars = (row.form ?? "").split("").reverse();

          return (
            <Link key={row.lens_team_id} href={`/team/${slug}`} className="block">
              <div
                className="flex items-center px-4 py-3 transition-colors hover:bg-text-primary/[0.02]"
                style={{
                  borderLeft: `3px solid ${colour}`,
                  ...(i === 0
                    ? { background: `linear-gradient(90deg, ${colour}0c, transparent 50%)` }
                    : {}),
                }}
              >
                {/* Rank */}
                <span className="w-6 font-mono text-[12px] font-black text-text-primary/35 text-center shrink-0">
                  {i + 1}
                </span>

                {/* Badge + Name */}
                <div className="flex-1 flex items-center gap-2.5 pl-2 min-w-0">
                  {row.badge_url && (
                    <Image src={row.badge_url} alt="" width={20} height={20} className="object-contain shrink-0" />
                  )}
                  <span className="text-[13px] font-bold text-text-primary/80 truncate">
                    {row.team_name}
                  </span>
                </div>

                {/* Form dots */}
                <div className="flex items-center justify-center gap-1.5 w-[120px]">
                  {formChars.map((ch, j) => {
                    const dot = FORM_DOT[ch];
                    if (!dot) return null;
                    return (
                      <div
                        key={j}
                        className="w-[18px] h-[18px] rounded-[4px] flex items-center justify-center"
                        style={{ background: dot.bg }}
                        title={dot.label}
                      >
                        <span className="text-[10px] font-bold text-black/60">{ch}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Form points */}
                <span className="w-12 font-mono text-[16px] font-black text-text-primary/90 text-right whitespace-nowrap">
                  {row.form_points}
                </span>
              </div>
            </Link>
          );
        })}

        {/* Show more / less */}
        {hasMore && (
          <button
            onClick={() => setExpanded((v) => !v)}
            className="w-full py-2.5 font-mono text-[10px] font-semibold text-text-primary/30 hover:text-text-primary/50 transition-colors border-t border-text-primary/[0.04]"
          >
            {expanded ? "Show Less" : `Show All ${rows.length} Teams`}
          </button>
        )}
      </div>
    </div>
  );
}
