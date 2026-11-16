"use client";

import type { ReactNode } from "react";
import type { FplPlayerDossier } from "@/lib/queries/fpl-team";
import { meanDifficulty, perNinety, ratio } from "@/lib/utils/fpl-stats";
import type { FplGlossaryKey } from "@/lib/utils/fpl-glossary";
import { formatNetTransfers, netTransfers } from "@/lib/utils/fpl-suggest";
import { DASH, num, priceDelta } from "../cells";
import { FplFixturePill } from "../fpl-fixture-pill";
import {
  FplTermNote,
  FplTermTrigger,
  useFplTermTips,
} from "../fpl-term-tip";

/**
 * The player rail's numbers: four groups of four, then the next five.
 *
 * A DELIBERATE SUBSET OF THE DOSSIER REGISTRY (`dossier/metrics.tsx`), not a
 * replacement for it. The rail is 360–400px wide beside a pitch, so it gets the
 * sixteen figures that decide a transfer — whether he plays, what he returns,
 * what sits underneath that, and what the market thinks — in a 2×2 grid of
 * groups. Everything else the registry knows (ICT, per-position blocks, trend
 * lines) is one click away in the full profile. The mobile sheet keeps the
 * registry's full spine until Phase 5 moves it onto this.
 *
 * JARGON IS EXPLAINED IN PLACE. xGI, BPS and DC labels are `FplTermTrigger`s
 * that open one shared note under the grid — see `fpl-term-tip.tsx`.
 *
 * SIGNED NUMBERS CARRY A WORD OR A SIGN AND A COLOUR, never colour alone.
 */

interface RailRow {
  label: string;
  value: ReactNode;
  /** Makes the label a glossary trigger. */
  term?: FplGlossaryKey;
}

interface RailGroup {
  title: string;
  rows: RailRow[];
}

const UP = "text-emerald-700 dark:text-result-win";
const DOWN = "text-red-700 dark:text-result-loss";

function groupsFor(dossier: FplPlayerDossier): RailGroup[] {
  const { row, defcon } = dossier;
  const isKeeper = row.position_short === "GKP";
  const xgi = row.expected_goal_involvements;
  const xgi90 = perNinety(xgi, row.minutes);
  const net = netTransfers(row);

  return [
    {
      title: "Availability",
      rows: [
        {
          label: "Chance next",
          // Null is FPL saying nothing, which for a fit player is the norm —
          // shown as 100% only when he is also flagged-free.
          value:
            row.chance_next != null ? (
              <span className={row.chance_next < 100 ? "text-amber-700 dark:text-amber-300" : UP}>
                {row.chance_next}%
              </span>
            ) : row.status === "a" ? (
              <span className={UP}>100%</span>
            ) : (
              DASH
            ),
        },
        { label: "Minutes", value: row.minutes.toLocaleString("en-GB") },
        { label: "Starts", value: row.starts },
        { label: "Mins / start", value: num(ratio(row.minutes, row.starts), 0) },
      ],
    },
    {
      title: "Returns",
      rows: [
        { label: "Points", value: row.total_points },
        { label: "Form", value: num(row.form, 1) },
        { label: "Per game", value: num(row.points_per_game, 1) },
        { label: "Bonus", value: num(row.bonus, 0) },
      ],
    },
    {
      title: "Underlying",
      rows: [
        { label: "xGI", value: isKeeper ? DASH : num(xgi, 1), term: "xgi" },
        { label: "xGI / 90", value: isKeeper ? DASH : num(xgi90, 2), term: "xgi" },
        { label: "BPS", value: num(row.bps, 0), term: "bps" },
        // Points, not the raw action count: what the contributions SCORED.
        { label: "DC pts", value: defcon ? defcon.points : DASH, term: "dc" },
      ],
    },
    {
      title: "Market",
      rows: [
        { label: "Price", value: `£${row.price.toFixed(1)}m` },
        { label: "Season", value: priceDelta(row.cost_change_start) },
        {
          label: "Owned by",
          value: row.ownership == null ? DASH : `${row.ownership.toFixed(1)}%`,
        },
        {
          label: "Net in, GW",
          value:
            row.transfers_in_event == null && row.transfers_out_event == null ? (
              DASH
            ) : (
              <span className={net > 0 ? UP : net < 0 ? DOWN : undefined}>
                {formatNetTransfers(net)}
              </span>
            ),
        },
      ],
    },
  ];
}

const LABEL =
  "font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/60";

export function FplRailStats({ dossier }: { dossier: FplPlayerDossier }) {
  const tips = useFplTermTips();
  const groups = groupsFor(dossier);
  const { row } = dossier;
  const difficulty = meanDifficulty(row.fixtures);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-x-5 gap-y-3">
        {groups.map((g) => (
          <dl key={g.title} className="min-w-0">
            <p className="border-b border-text-primary/[0.08] pb-1.5 font-mono text-[12px] font-bold uppercase tracking-[1.5px] text-text-primary/85">
              {g.title}
            </p>
            {g.rows.map((r) => (
              <div
                key={r.label}
                className="flex h-8 items-center justify-between gap-2 border-b border-text-primary/[0.04]"
              >
                <dt className="min-w-0 truncate">
                  {r.term ? (
                    <FplTermTrigger tips={tips} term={r.term}>
                      {r.label}
                    </FplTermTrigger>
                  ) : (
                    <span className={LABEL}>{r.label}</span>
                  )}
                </dt>
                <dd className="m-0 shrink-0 font-mono text-[13px] font-semibold tabular-nums text-text-primary/90">
                  {r.value}
                </dd>
              </div>
            ))}
          </dl>
        ))}
      </div>

      <FplTermNote tips={tips} />

      <div>
        <p className="border-b border-text-primary/[0.08] pb-1.5 font-mono text-[12px] font-bold uppercase tracking-[1.5px] text-text-primary/85">
          Next five
        </p>
        <div className="flex h-9 items-center justify-between gap-3 border-b border-text-primary/[0.04]">
          <span className={LABEL}>Run</span>
          <div className="w-[200px] max-w-[70%]">
            <FplFixturePill fixtures={row.fixtures} />
          </div>
        </div>
        <div className="flex h-8 items-center justify-between gap-3">
          <span
            className={LABEL}
            title="Average FPL difficulty of those fixtures, 1–5. Lower is a kinder run"
          >
            Difficulty
          </span>
          <span className="font-mono text-[13px] font-semibold tabular-nums text-text-primary/90">
            {num(difficulty, 1)}
          </span>
        </div>
      </div>
    </div>
  );
}
