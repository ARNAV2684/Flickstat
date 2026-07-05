"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { StandingsRow } from "@/types/team";

/**
 * Table — league standings at a glance. Shows the top 6 by default
 * with a "Show All" toggle to expand to all 20 teams. Focused on
 * Played / Won / GD / Points with team colour accents and a leader glow.
 */

const INITIAL = 6;

interface Props {
  standings: StandingsRow[];
}

export function TitleRace({ standings }: Props) {
  const [expanded, setExpanded] = useState(false);
  if (standings.length === 0) return null;

  const visible = expanded ? standings : standings.slice(0, INITIAL);
  const hasMore = standings.length > INITIAL;

  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25 mb-3">
        Table
      </p>

      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
        {/* Header */}
        <div className="flex items-center px-4 py-2.5 border-b border-text-primary/[0.05]">
          <span className="w-6 font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20 text-center">#</span>
          <span className="flex-1 font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20 pl-2">Team</span>
          <span className="w-8 font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20 text-center">P</span>
          <span className="w-8 font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20 text-center">W</span>
          <span className="w-10 font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20 text-center">GD</span>
          <span className="w-12 font-mono text-[10px] uppercase tracking-[1px] text-text-primary/20 text-right">Pts</span>
        </div>

        {visible.map((row) => {
          const colour = row.colour_primary ?? "#555";
          const isLeader = row.position === 1;
          const slug = row.normalized_name.replace(/ /g, "-");

          return (
            <Link key={row.lens_team_id} href={`/team/${slug}`} className="block">
              <div
                className="flex items-center px-4 py-3 transition-colors hover:bg-text-primary/[0.02]"
                style={{
                  borderLeft: `3px solid ${colour}`,
                  ...(isLeader
                    ? { background: `linear-gradient(90deg, ${colour}0c, transparent 50%)` }
                    : {}),
                }}
              >
                {/* Position */}
                <span className="w-6 font-mono text-[12px] font-black text-text-primary/35 text-center">
                  {row.position}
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

                {/* P */}
                <span className="w-8 font-mono text-[12px] font-semibold text-text-primary/40 text-center">
                  {row.played}
                </span>

                {/* W */}
                <span className="w-8 font-mono text-[12px] font-bold text-text-primary/55 text-center">
                  {row.won}
                </span>

                {/* GD */}
                <span className="w-10 font-mono text-[12px] font-bold text-text-primary/45 text-center">
                  {row.gd > 0 ? `+${row.gd}` : row.gd}
                </span>

                {/* Pts */}
                <span className="w-12 font-mono text-[16px] font-black text-text-primary/90 text-right">
                  {row.points}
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
            {expanded ? "Show Less" : `Show All ${standings.length} Teams`}
          </button>
        )}
      </div>
    </div>
  );
}
