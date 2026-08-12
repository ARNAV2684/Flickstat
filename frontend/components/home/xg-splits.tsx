"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { XgTableRow } from "@/types/team";
import { LeagueFilter, ScopeNote } from "@/components/ui/league-filter";
import { useLeagueScope } from "@/lib/home/league-scope";
import { dummyLeague } from "@/lib/home/dummy-leagues";

/**
 * xG Performance — shows which teams are overperforming or
 * underperforming their expected goals. Clean two-row layout:
 * top row = team + xG diff, bottom row = for/against breakdown
 * with inline diverging bar. Shows 8 initially, expandable to all 20.
 *
 * Comparative within a closed set — and doubly so, because the diverging bars
 * are normalised to the set's own max xG. Merging leagues would corrupt the
 * scale, not just the ordering. Hence the league filter.
 */

const INITIAL = 8;

interface Props {
  xgTable: XgTableRow[];
}

export function XgSplits({ xgTable }: Props) {
  const [expanded, setExpanded] = useState(false);
  const { league, setLeague } = useLeagueScope();

  const sample = dummyLeague(league);
  const rows = sample?.xgTable ?? xgTable;

  if (rows.length === 0) return null;

  const visible = expanded ? rows : rows.slice(0, INITIAL);
  const hasMore = rows.length > INITIAL;
  const maxXg = Math.max(...rows.map((r) => Math.max(r.xg_for, r.xg_against)));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-1">
        <div className="flex items-baseline gap-2 min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25">
            xG Performance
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
          label="Filter xG performance by league"
        />
      </div>
      <p className="text-[10px] text-text-primary/25 mb-3">
        How teams perform vs what the stats predict. Green = overperforming, red = underperforming.
      </p>

      <div
        className={`rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden ${
          sample ? "[&_a]:pointer-events-none" : ""
        }`}
      >
        {visible.map((row) => (
          <XgRow key={row.lens_team_id} row={row} maxXg={maxXg} />
        ))}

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

function XgRow({ row, maxXg }: { row: XgTableRow; maxXg: number }) {
  const colour = row.colour_primary ?? "#555";
  const slug = row.normalized_name.replace(/ /g, "-");
  const overFor = row.goals_for - row.xg_for;
  const overAgainst = row.goals_against - row.xg_against;

  return (
    <Link href={`/team/${slug}`} className="block">
      <div
        className="px-4 py-3 transition-colors hover:bg-text-primary/[0.02] border-b border-text-primary/[0.03]"
        style={{ borderLeft: `3px solid ${colour}` }}
      >
        {/* Row 1: Team name + xG Diff */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {row.badge_url && (
              <Image src={row.badge_url} alt="" width={20} height={20} className="object-contain shrink-0" />
            )}
            <span className="text-[13px] font-bold text-text-primary/80 truncate">
              {row.team_name}
            </span>
          </div>

          <span
            className="font-mono text-[18px] font-black shrink-0 ml-3"
            style={{
              color: row.xg_diff >= 0 ? "rgba(74,222,128,0.85)" : "rgba(248,113,113,0.8)",
            }}
          >
            {row.xg_diff >= 0 ? "+" : ""}{row.xg_diff.toFixed(1)}
          </span>
        </div>

        {/* Row 2: For / Against breakdown — xG → Actual + diff */}
        <div className="flex flex-col gap-1.5">
          {/* For line */}
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.5px] text-text-primary/25 w-[48px] shrink-0 whitespace-nowrap">For</span>
            <span className="font-mono text-[11px] font-semibold text-text-primary/40">
              {row.xg_for.toFixed(1)}
            </span>
            <span className="text-[10px] text-text-primary/15">→</span>
            <span className="font-mono text-[12px] font-bold text-text-primary/70">
              {row.goals_for}
            </span>
            <span className="font-mono text-[10px] text-text-primary/20">actual</span>
            <span
              className="font-mono text-[10px] font-bold ml-auto"
              style={{
                color: overFor >= 0 ? "rgba(74,222,128,0.65)" : "rgba(248,113,113,0.55)",
              }}
            >
              {overFor >= 0 ? "+" : ""}{overFor.toFixed(1)}
            </span>
          </div>

          {/* Against line */}
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.5px] text-text-primary/25 w-[48px] shrink-0 whitespace-nowrap">Against</span>
            <span className="font-mono text-[11px] font-semibold text-text-primary/40">
              {row.xg_against.toFixed(1)}
            </span>
            <span className="text-[10px] text-text-primary/15">→</span>
            <span className="font-mono text-[12px] font-bold text-text-primary/70">
              {row.goals_against}
            </span>
            <span className="font-mono text-[10px] text-text-primary/20">actual</span>
            <span
              className="font-mono text-[10px] font-bold ml-auto"
              style={{
                color: overAgainst <= 0 ? "rgba(74,222,128,0.65)" : "rgba(248,113,113,0.55)",
              }}
            >
              {overAgainst >= 0 ? "+" : ""}{overAgainst.toFixed(1)}
            </span>
          </div>
        </div>

        {/* Diverging bar */}
        <div className="flex gap-0.5 mt-2 h-[3px]">
          <div className="flex-1 bg-text-primary/[0.04] rounded-full overflow-hidden flex justify-end">
            <div
              className="h-full rounded-full"
              style={{
                width: `${maxXg > 0 ? (row.xg_against / maxXg) * 100 : 0}%`,
                background: "rgba(248,113,113,0.3)",
              }}
            />
          </div>
          <div className="flex-1 bg-text-primary/[0.04] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${maxXg > 0 ? (row.xg_for / maxXg) * 100 : 0}%`,
                background: `${colour}55`,
              }}
            />
          </div>
        </div>
      </div>
    </Link>
  );
}
