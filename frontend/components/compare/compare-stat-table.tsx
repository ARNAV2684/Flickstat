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
}

export function CompareStatTable({
  playerA,
  playerB,
  positionCategory,
  nameA,
  nameB,
  colourA,
  colourB,
}: Props) {
  const [mode, setMode] = useState<StatViewMode>("overall");

  // Colours are pre-resolved by the page via resolveCompareColours()
  // — they're already guaranteed to be visually distinct (Player B
  // falls back to secondary or neutral amber if primaries clash).
  const cA = colourA || "#5cd0e8";
  const cB = colourB || "#f5b945";

  const categories = useMemo(
    () => buildCompareTable(playerA, playerB, positionCategory, mode),
    [playerA, playerB, positionCategory, mode],
  );

  const tally = useMemo(() => tallyWinners(categories), [categories]);

  return (
    <div>
      {/* Section header + toggle */}
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-text-muted text-[10px] uppercase tracking-widest font-semibold">
          Stat Comparison
        </h2>

        <div className="inline-flex gap-0.5 bg-white/[0.03] rounded-full p-0.5">
          {(["overall", "per90"] as StatViewMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-1 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wide transition-colors ${
                mode === m
                  ? "bg-white/10 text-white/90"
                  : "text-white/35 hover:text-white/55"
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
      <div className="rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] overflow-hidden pb-12">
        {categories.map((cat, ci) => (
          <div
            key={cat.label}
            className={ci > 0 ? "border-t border-white/[0.06]" : undefined}
          >
            {/* Category label */}
            <div className="px-4 pt-3 pb-1">
              <p className="text-[9px] font-mono uppercase tracking-[2px] text-white/35">
                {cat.label}
              </p>
            </div>

            {/* Rows */}
            {cat.rows.map((row) => (
              <StatRow key={row.label} row={row} cA={cA} cB={cB} />
            ))}
          </div>
        ))}

        {/* Tally footer — per-section breakdown plus an overall total.
            Grid template MATCHES the stat rows above (1fr | 110/150px |
            1fr) so labels are vertically aligned with the row labels and
            the numbers sit symmetrically on either side. */}
        <div className="border-t border-white/[0.06] px-3 sm:px-4 pt-3 pb-2">
          <p className="text-[9px] font-mono uppercase tracking-[2px] text-white/30 mb-2 text-center">
            Section Tally
          </p>
          <div className="space-y-1">
            {tally.bySection.map((s) => {
              if (s.total === 0) return null;
              return (
                <div
                  key={s.label}
                  className="grid grid-cols-[1fr_110px_1fr] sm:grid-cols-[1fr_150px_1fr] items-center gap-1 sm:gap-2 text-[11px] font-mono"
                >
                  <span
                    className="tabular-nums text-center"
                    style={{ color: s.a > s.b ? cA : "rgba(255,255,255,0.35)" }}
                  >
                    {s.a}
                  </span>
                  <span className="text-white/40 uppercase tracking-wide text-[9px] text-center">
                    {s.label}
                  </span>
                  <span
                    className="tabular-nums text-center"
                    style={{ color: s.b > s.a ? cB : "rgba(255,255,255,0.35)" }}
                  >
                    {s.b}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Overall total — neutral, no verdict.
            Single-line, no-wrap, smaller font on mobile so the "tied N"
            chunk doesn't overflow onto a second line on narrow viewports.
            We drop "leads" — the coloured name + bold count communicate
            who's leading without the extra word. */}
        <div className="border-t border-white/[0.06] px-3 sm:px-4 py-3 flex items-center justify-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-mono text-white/55 whitespace-nowrap overflow-hidden">
          <span style={{ color: cA }} className="truncate">{nameA}</span>
          <span className="font-bold text-white/80 tabular-nums">{tally.a}</span>
          <span className="text-white/20">·</span>
          <span style={{ color: cB }} className="truncate">{nameB}</span>
          <span className="font-bold text-white/80 tabular-nums">{tally.b}</span>
          {tally.ties > 0 && (
            <>
              <span className="text-white/20">·</span>
              <span className="text-white/30">tied</span>
              <span className="font-bold text-white/80 tabular-nums">{tally.ties}</span>
            </>
          )}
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
      ? "text-white/65"
      : aIsWinner
        ? "text-white"
        : "text-white/25";
  const bClass =
    row.winner === null || row.winner === "tie"
      ? "text-white/65"
      : bIsWinner
        ? "text-white"
        : "text-white/25";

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
      <div className="text-[10px] font-mono uppercase tracking-wide text-white/45 text-center leading-tight">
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
