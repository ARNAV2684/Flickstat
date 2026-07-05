"use client";

import { useState, useMemo } from "react";
import type { PositionCategory } from "@/types/player";
import {
  buildCompareTable,
  tallyWinners,
  type StatViewMode,
  type PlayerCompareInput,
  type CompareStatRow,
} from "@/lib/utils/compare-stats";

/**
 * The curated stat-by-stat comparison table.
 *
 * Position-bucket-aware: stat groups come from buildCompareTable() and
 * lead with the categories most relevant to the position (Forward ->
 * Attacking first, Defender -> Defending first, etc).
 *
 * Pill toggle at the top flips between Overall and Per-90 modes —
 * counting stats (Goals, Tackles) re-render with their /90 form;
 * rates (Pass %, Conversion Rate) and totals (Minutes, Yellow Cards)
 * keep the same value across modes.
 *
 * Dominant-value highlight: the row's winning side renders at full
 * white opacity in the player's team colour; the loser renders muted.
 * Neutral stats (Penalties Faced — depends on team defending, not
 * the GK) skip the highlight and render both at mid opacity.
 *
 * Footer: neutral tally only ("Player A leads in N · Player B leads
 * in M"). No "OVERALL WINNER" verdict — we put numbers on the table
 * and let the fan decide.
 */

interface Props {
  playerA: PlayerCompareInput;
  playerB: PlayerCompareInput;
  positionCategory: PositionCategory;
  nameA: string;
  nameB: string;
  colourA: string | null;
  colourB: string | null;
  /** Stat labels to omit entirely (WC drops rows it has no source for). */
  hideStats?: string[];
}

export function CompareStatTable({
  playerA,
  playerB,
  positionCategory,
  nameA,
  nameB,
  colourA,
  colourB,
  hideStats,
}: Props) {
  const [mode, setMode] = useState<StatViewMode>("overall");

  const hide = useMemo(
    () => (hideStats && hideStats.length > 0 ? new Set(hideStats) : undefined),
    [hideStats],
  );

  // Colours are pre-resolved by the page via resolveCompareColours()
  // — they're already guaranteed to be visually distinct (Player B
  // falls back to secondary or neutral amber if primaries clash).
  const cA = colourA || "#5cd0e8";
  const cB = colourB || "#f5b945";

  const categories = useMemo(
    () => buildCompareTable(playerA, playerB, positionCategory, mode, hide),
    [playerA, playerB, positionCategory, mode, hide],
  );

  const tally = useMemo(() => tallyWinners(categories), [categories]);

  return (
    <div>
      {/* Section header + toggle */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold">
          Stat Comparison
        </h2>

        <div className="inline-flex gap-0.5 bg-text-primary/[0.03] rounded-full p-0.5">
          {(["overall", "per90"] as StatViewMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-1 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wide transition-colors ${
                mode === m
                  ? "bg-text-primary/10 text-text-primary/90"
                  : "text-text-primary/35 hover:text-text-primary/55"
              }`}
            >
              {m === "overall" ? "Overall" : "Per 90"}
            </button>
          ))}
        </div>
      </div>

      {/*
        pb-12 reserves a strip at the bottom of the card itself for
        the Shareable share button (absolute bottom-right of the
        wrapper). Same pattern as compare-radar.tsx — the button sits
        inside the card's visual footprint instead of floating below
        it disconnected.
      */}
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] overflow-hidden pb-12">
        {categories.map((cat, ci) => (
          <div
            key={cat.label}
            className={ci > 0 ? "border-t border-text-primary/[0.06]" : undefined}
          >
            {/* Category label */}
            <div className="px-4 pt-3 pb-1">
              <p className="text-[9px] font-mono uppercase tracking-[2px] text-text-primary/35">
                {cat.label}
              </p>
            </div>

            {/* Rows */}
            {cat.rows.map((row) => (
              <StatRow key={row.label} row={row} cA={cA} cB={cB} />
            ))}
          </div>
        ))}

        {/* Tally footer — visual progress bars showing each player's
            dominance per category. Club colours fill from left (Player A)
            and right (Player B), with neutral gap for ties. */}
        <div className="border-t border-text-primary/[0.06] px-3 sm:px-4 pt-4 pb-3">
          <div className="space-y-3">
            {tally.bySection.map((s) => {
              if (s.total === 0) return null;
              const aPct = (s.a / s.total) * 100;
              const bPct = (s.b / s.total) * 100;
              const sectionLeader =
                s.a > s.b ? "A" : s.b > s.a ? "B" : "tie";
              return (
                <div key={s.label}>
                  {/* Section label + counts */}
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className="text-[12px] sm:text-[13px] font-bold tabular-nums"
                      style={{
                        color:
                          sectionLeader === "A"
                            ? cA
                            : "rgba(var(--fs-ink-rgb),0.35)",
                      }}
                    >
                      {s.a}
                    </span>
                    <span className="text-[9px] font-mono uppercase tracking-[1.5px] text-text-primary/40">
                      {s.label}
                    </span>
                    <span
                      className="text-[12px] sm:text-[13px] font-bold tabular-nums"
                      style={{
                        color:
                          sectionLeader === "B"
                            ? cB
                            : "rgba(var(--fs-ink-rgb),0.35)",
                      }}
                    >
                      {s.b}
                    </span>
                  </div>
                  {/* Progress bar */}
                  <div className="relative h-[6px] rounded-full overflow-hidden bg-text-primary/[0.06] flex">
                    {/* Player A fill — left side */}
                    <div
                      className="h-full rounded-l-full transition-all duration-500 ease-out"
                      style={{
                        width: `${aPct}%`,
                        backgroundColor: cA,
                        opacity: sectionLeader === "A" ? 1 : 0.45,
                      }}
                    />
                    {/* Tie gap — transparent middle (bg shows through) */}
                    <div className="h-full flex-1" />
                    {/* Player B fill — right side */}
                    <div
                      className="h-full rounded-r-full transition-all duration-500 ease-out"
                      style={{
                        width: `${bPct}%`,
                        backgroundColor: cB,
                        opacity: sectionLeader === "B" ? 1 : 0.45,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Overall summary bar — larger, with names and total counts */}
        <div className="border-t border-text-primary/[0.06] px-3 sm:px-4 pt-4 pb-3">
          {(() => {
            const totalCompared = tally.a + tally.b + tally.ties;
            if (totalCompared === 0) return null;
            const overallAPct = (tally.a / totalCompared) * 100;
            const overallBPct = (tally.b / totalCompared) * 100;
            const overallLeader =
              tally.a > tally.b ? "A" : tally.b > tally.a ? "B" : "tie";
            return (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="text-[12px] sm:text-[13px] font-bold truncate max-w-[100px] sm:max-w-[140px]"
                      style={{ color: cA }}
                    >
                      {nameA}
                    </span>
                    <span
                      className="text-[14px] sm:text-[16px] font-black tabular-nums"
                      style={{
                        color:
                          overallLeader === "A"
                            ? cA
                            : "rgba(var(--fs-ink-rgb),0.35)",
                      }}
                    >
                      {tally.a}
                    </span>
                  </div>
                  {tally.ties > 0 && (
                    <span className="text-[10px] font-mono text-text-primary/25 tabular-nums">
                      {tally.ties} tied
                    </span>
                  )}
                  <div className="flex items-center gap-1.5">
                    <span
                      className="text-[14px] sm:text-[16px] font-black tabular-nums"
                      style={{
                        color:
                          overallLeader === "B"
                            ? cB
                            : "rgba(var(--fs-ink-rgb),0.35)",
                      }}
                    >
                      {tally.b}
                    </span>
                    <span
                      className="text-[12px] sm:text-[13px] font-bold truncate max-w-[100px] sm:max-w-[140px]"
                      style={{ color: cB }}
                    >
                      {nameB}
                    </span>
                  </div>
                </div>
                {/* Overall bar — taller for emphasis */}
                <div className="relative h-[8px] rounded-full overflow-hidden bg-text-primary/[0.06] flex">
                  <div
                    className="h-full rounded-l-full transition-all duration-500 ease-out"
                    style={{
                      width: `${overallAPct}%`,
                      backgroundColor: cA,
                      opacity: overallLeader === "A" ? 1 : 0.5,
                    }}
                  />
                  <div className="h-full flex-1" />
                  <div
                    className="h-full rounded-r-full transition-all duration-500 ease-out"
                    style={{
                      width: `${overallBPct}%`,
                      backgroundColor: cB,
                      opacity: overallLeader === "B" ? 1 : 0.5,
                    }}
                  />
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

function StatRow({
  row,
  cA,
  cB,
}: {
  row: CompareStatRow;
  cA: string;
  cB: string;
}) {
  // Dominant-value styling: the winning side renders in their team's
  // primary colour (loud and on-brand); the loser muted-white; ties
  // and neutral rows mid-white so neither side feels suppressed.
  const aIsWinner = row.winner === "A";
  const bIsWinner = row.winner === "B";

  // Loser/tie/neutral classes drive opacity. Winner inline style
  // overrides with the team colour at full opacity.
  const aClass =
    row.winner === null || row.winner === "tie"
      ? "text-text-primary/65"
      : aIsWinner
        ? "text-text-primary"
        : "text-text-primary/25";
  const bClass =
    row.winner === null || row.winner === "tie"
      ? "text-text-primary/65"
      : bIsWinner
        ? "text-text-primary"
        : "text-text-primary/25";

  const aStyle: React.CSSProperties | undefined = aIsWinner
    ? { color: cA }
    : undefined;
  const bStyle: React.CSSProperties | undefined = bIsWinner
    ? { color: cB }
    : undefined;

  // Three-column grid with text-CENTER on every cell keeps the row
  // visually symmetric regardless of value width. Wide vs narrow
  // values (12.68 vs 1.86) both center inside their cells, so the
  // row midpoint stays anchored over the label on every row.
  // Mobile: tightens the label column to 110px so 100px-ish values
  // still fit on a 360px Android viewport.
  return (
    <div className="px-3 sm:px-4 py-2 grid grid-cols-[1fr_110px_1fr] sm:grid-cols-[1fr_150px_1fr] items-center gap-1 sm:gap-2">
      <div
        className={`text-center text-[14px] font-black tabular-nums leading-tight ${aClass}`}
        style={aStyle}
      >
        {row.aDisplay}
      </div>
      <div className="text-[10px] font-mono uppercase tracking-wide text-text-primary/45 text-center leading-tight">
        {row.label}
      </div>
      <div
        className={`text-center text-[14px] font-black tabular-nums leading-tight ${bClass}`}
        style={bStyle}
      >
        {row.bDisplay}
      </div>
    </div>
  );
}
