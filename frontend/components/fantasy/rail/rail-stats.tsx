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
          label: "Net in GW",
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

/** A section heading in the desktop rail — "AVAILABILITY", "NEXT FIVE". */
export const RAIL_HEADING =
  "font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/60";

/**
 * Overrides the glossary trigger's mono micro-label so it reads as a tile
 * label. `!` because Tailwind orders utilities by CSS source, not by class
 * string, so a plain class after the trigger's own would not reliably win.
 */
const TILE_TERM =
  "font-sans! text-[13px]! font-normal! normal-case! tracking-normal! text-text-primary/55!";

/**
 * THE DESKTOP RAIL'S NUMBERS: the same sixteen figures as `FplRailStats`, laid
 * out as tiles — the value large, its label under it, four to a group.
 *
 * THE GROUPS PAIR UP ONLY WHEN THE RAIL IS WIDE ENOUGH. Eight tiles across a
 * 360px rail is 45px a tile, and "Mins / start" does not fit in that. So the
 * grid is driven by the rail's own width (`@container` on the rail), not the
 * viewport: one group per row when narrow, two side by side from 560px.
 *
 * The phone sheet keeps `FplRailStats`, the label/value rows.
 */
export function FplRailStatTiles({ dossier }: { dossier: FplPlayerDossier }) {
  const tips = useFplTermTips();
  const groups = groupsFor(dossier);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-x-8 gap-y-5 @min-[560px]:grid-cols-2">
        {groups.map((g) => (
          <section key={g.title} aria-label={g.title} className="min-w-0">
            <p className={RAIL_HEADING}>{g.title}</p>
            <dl className="mt-2 grid grid-cols-4 gap-x-3">
              {g.rows.map((r) => (
                <div key={r.label} className="flex min-w-0 flex-col-reverse">
                  <dt className="mt-0.5 min-w-0 truncate text-[13px] leading-tight text-text-primary/55">
                    {r.term ? (
                      <FplTermTrigger tips={tips} term={r.term} className={TILE_TERM}>
                        {r.label}
                      </FplTermTrigger>
                    ) : (
                      r.label
                    )}
                  </dt>
                  <dd className="m-0 truncate font-mono text-[16px] font-bold leading-tight tabular-nums text-text-primary">
                    {r.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>

      <FplTermNote tips={tips} />
    </div>
  );
}

/** 1–2 kind, 3 neutral, 4–5 hard — the same three-way split as the pill. */
function difficultyBadge(difficulty: number | null): string {
  if (difficulty === null) return "bg-text-primary/15 text-text-primary/70";
  if (difficulty <= 2) return "bg-result-win text-greys-950";
  if (difficulty === 3) return "bg-result-draw text-greys-950";
  return "bg-result-loss text-greys-950";
}

/**
 * "NEXT FIVE" in the desktop rail: the run as chips, each opponent beside its
 * 1–5 difficulty, and the average on the right.
 *
 * THE NUMBER IS PRINTED, NOT JUST TINTED — colour is never the only carrier of
 * meaning here. Case carries the venue, FPL's convention (`EVE` home, `che`
 * away), and every chip spells the fixture out in its `title` and for a screen
 * reader, as `FplFixturePill` does.
 */
export function FplRailNextFive({ dossier }: { dossier: FplPlayerDossier }) {
  const { row } = dossier;
  const difficulty = meanDifficulty(row.fixtures);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className={RAIL_HEADING}>Next five</h3>
        {difficulty != null && (
          <span
            className="font-mono text-[14px] font-semibold tabular-nums text-text-primary/80"
            title="Average FPL difficulty of those fixtures, 1–5. Lower is a kinder run"
          >
            avg {num(difficulty, 1)}
          </span>
        )}
      </div>

      {row.fixtures.length === 0 ? (
        <p className="text-[13px] text-text-primary/55">No fixtures found for his club.</p>
      ) : (
        <ul aria-label="Upcoming fixtures" className="m-0 flex list-none flex-wrap gap-2 p-0">
          {row.fixtures.map((f, i) => {
            const blank = f.opponentShort === null;
            const code = blank
              ? "—"
              : f.isHome
                ? f.opponentShort!.toUpperCase()
                : f.opponentShort!.toLowerCase();
            const said = blank
              ? `Gameweek ${f.eventId}: no fixture (blank)`
              : `Gameweek ${f.eventId}: ${f.isHome ? "home to" : "away at"} ${f.opponentShort!.toUpperCase()}${
                  f.difficulty === null ? "" : ` · difficulty ${f.difficulty}/5`
                }`;
            return (
              <li
                key={`${f.eventId}-${f.opponentShort ?? "blank"}-${i}`}
                title={said}
                className={`flex items-center gap-1.5 rounded-[8px] border border-text-primary/[0.12] bg-text-primary/[0.02] py-1 pl-2 pr-1 ${
                  f.finished ? "opacity-45" : ""
                }`}
              >
                <span aria-hidden="true" className="font-mono text-[13px] font-bold text-text-primary/90">
                  {code}
                </span>
                {f.difficulty !== null && (
                  <span
                    aria-hidden="true"
                    className={`flex size-[18px] items-center justify-center rounded-[4px] font-mono text-[11px] font-bold leading-none ${difficultyBadge(
                      f.difficulty,
                    )}`}
                  >
                    {f.difficulty}
                  </span>
                )}
                <span className="sr-only">{said}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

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
