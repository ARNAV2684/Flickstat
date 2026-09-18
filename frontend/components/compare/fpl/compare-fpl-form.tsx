import type { FplComparePair, FplGwPoint } from "@/lib/queries/fpl-compare";
import {
  CompareFplBlockHeading,
  CompareFplRow,
  fmt,
  higher,
  type CompareFplRowData,
} from "./compare-fpl-row";

/**
 * Block A — form, gameweek by gameweek.
 *
 * THE SHAPE, NOT THE MEAN. `2, 2, 2, 13, 2` and `4, 4, 4, 4, 4` average the
 * same and are not the same player to own — one is a haul-or-blank asset and
 * the other a steady floor. So the headline here is paired bars per gameweek,
 * and the window totals sit underneath as the argument's evidence.
 *
 * THE LABEL IS DERIVED FROM WHAT CAME BACK. Early in the season a "last 5"
 * window holds four rounds; the heading says "last 4" until there are five,
 * with no code change. No copy here hardcodes a window size.
 *
 * A MISSED ROUND IS A GAP, NEVER A ZERO. The history has no row for a round a
 * player did not feature in, and a blank gameweek is a different fact from a
 * goalless one — the bar shows a dash, not an empty zero bar.
 *
 * A DOUBLE GAMEWEEK IS ONE BAR, marked ×2. The RPC has already summed it per
 * round, so the bar is the gameweek's real haul.
 */

const BAR_MAX_PX = 64;

function sum(history: FplGwPoint[], pick: (p: FplGwPoint) => number): number {
  return history.reduce((acc, p) => acc + pick(p), 0);
}

function sumNullable(
  history: FplGwPoint[],
  pick: (p: FplGwPoint) => number | null,
): number | null {
  const values = history.map(pick).filter((v): v is number => v != null);
  return values.length === 0 ? null : values.reduce((a, b) => a + b, 0);
}

function Bar({
  point,
  max,
  colour,
  name,
}: {
  point: FplGwPoint | undefined;
  max: number;
  colour: string;
  name: string;
}) {
  if (!point) {
    return (
      <div
        className="flex w-3 flex-col items-center justify-end sm:w-4"
        role="img"
        aria-label={`${name}: did not feature`}
      >
        <span className="font-mono text-[11px] leading-none text-text-primary/25">—</span>
      </div>
    );
  }
  // A zero-point appearance still gets a hairline, so "played and scored
  // nothing" is visibly different from "did not feature" (the dash above).
  const height = Math.max(2, Math.round((Math.max(0, point.totalPoints) / max) * BAR_MAX_PX));
  return (
    <div className="flex w-3 flex-col items-center justify-end sm:w-4">
      <span
        className="mb-0.5 font-mono text-[10px] leading-none tabular-nums text-text-primary/55"
        aria-hidden
      >
        {point.totalPoints}
      </span>
      <div
        className="w-full rounded-t-[2px]"
        style={{ height, background: colour }}
        role="img"
        aria-label={`${name}: ${point.totalPoints} points${point.fixtures > 1 ? " across two fixtures" : ""}`}
      />
    </div>
  );
}

export function CompareFplForm({
  pair,
  cA,
  cB,
}: {
  pair: FplComparePair;
  cA: string;
  cB: string;
}) {
  const { a, b, window } = pair;
  if (!window) return null;

  const byRoundA = new Map(a.history.map((p) => [p.round, p]));
  const byRoundB = new Map(b.history.map((p) => [p.round, p]));
  const max = Math.max(
    1,
    ...a.history.map((p) => p.totalPoints),
    ...b.history.map((p) => p.totalPoints),
  );

  const n = window.rounds.length;
  const label =
    n === 1 ? `Gameweek ${window.from}` : `Last ${n} gameweeks · GW${window.from}–${window.to}`;

  const ptsA = sum(a.history, (p) => p.totalPoints);
  const ptsB = sum(b.history, (p) => p.totalPoints);
  const minA = sum(a.history, (p) => p.minutes);
  const minB = sum(b.history, (p) => p.minutes);
  const startsA = sum(a.history, (p) => p.starts);
  const startsB = sum(b.history, (p) => p.starts);
  const gaA = sum(a.history, (p) => p.goals + p.assists);
  const gaB = sum(b.history, (p) => p.goals + p.assists);
  const xgiA = sumNullable(a.history, (p) => p.xgi);
  const xgiB = sumNullable(b.history, (p) => p.xgi);
  const bonusA = sum(a.history, (p) => p.bonus);
  const bonusB = sum(b.history, (p) => p.bonus);

  const rows: CompareFplRowData[] = [
    {
      label: "Points",
      aDisplay: String(ptsA),
      bDisplay: String(ptsB),
      winner: higher(ptsA, ptsB),
    },
    {
      // Rotation risk, and arguably the most decision-changing row here: a
      // player who starts every week is a different buy from one who does not.
      label: "Minutes",
      aDisplay: String(minA),
      bDisplay: String(minB),
      winner: higher(minA, minB),
      aSub: `${startsA} of ${n} started`,
      bSub: `${startsB} of ${n} started`,
    },
    {
      label: "Goals + assists",
      aDisplay: String(gaA),
      bDisplay: String(gaB),
      winner: higher(gaA, gaB),
    },
    {
      // Returns against the chances behind them: G+A well above xGI is running
      // hot, well below is due. Stated as two numbers; the reader draws it.
      label: "xGI",
      aDisplay: fmt(xgiA, 2),
      bDisplay: fmt(xgiB, 2),
      winner: higher(xgiA, xgiB),
    },
    {
      label: "Bonus",
      aDisplay: String(bonusA),
      bDisplay: String(bonusB),
      winner: higher(bonusA, bonusB),
      aSub: `${sum(a.history, (p) => p.bps)} BPS`,
      bSub: `${sum(b.history, (p) => p.bps)} BPS`,
    },
  ];

  return (
    <>
      <CompareFplBlockHeading title="Form" blurb={label} />

      <div
        className="flex items-end justify-center gap-3 overflow-x-auto px-3 pb-2 pt-3 sm:gap-5 sm:px-4"
        role="group"
        aria-label={`Points per gameweek, ${label}`}
      >
        {window.rounds.map((round) => {
          const pa = byRoundA.get(round);
          const pb = byRoundB.get(round);
          const double = (pa?.fixtures ?? 1) > 1 || (pb?.fixtures ?? 1) > 1;
          return (
            <div key={round} className="flex shrink-0 flex-col items-center">
              <div className="flex items-end gap-1" style={{ height: BAR_MAX_PX + 14 }}>
                <Bar point={pa} max={max} colour={cA} name={a.row.web_name} />
                <Bar point={pb} max={max} colour={cB} name={b.row.web_name} />
              </div>
              <span className="mt-1 font-mono text-[10px] leading-none text-text-primary/40">
                GW{round}
                {double && <span className="text-text-primary/60"> ×2</span>}
              </span>
            </div>
          );
        })}
      </div>

      <div className="divide-y divide-white/[0.03]">
        {rows.map((row) => (
          <CompareFplRow key={row.label} row={row} cA={cA} cB={cB} names={[a.row.web_name, b.row.web_name]} />
        ))}
      </div>
    </>
  );
}
