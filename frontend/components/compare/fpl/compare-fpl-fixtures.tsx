import { FplFixturePill } from "@/components/fantasy/fpl-fixture-pill";
import type {
  FplClubContext,
  FplComparePlayer,
} from "@/lib/queries/fpl-compare";
import { meanDifficulty, meanOpponent } from "@/lib/utils/fpl-stats";
import {
  CompareFplBlockHeading,
  CompareFplRow,
  DASH,
  fmt,
  higher,
  lower,
  type CompareFplRowData,
} from "./compare-fpl-row";

/**
 * Block B — what each of them is about to play, read through his own position.
 *
 * FDR IS ONE NUMBER FOR ELEVEN PLAYERS, and that is the reason this block
 * exists rather than being four more rows on the stat table. "City away" is
 * difficulty 5 for a goalkeeper and difficulty 5 for a striker, but the two
 * are not facing the same thing: the keeper is facing City's ATTACK and the
 * striker is facing City's DEFENCE, and those are different qualities.
 *
 * So each column is read through the opposite half of its opponents:
 *
 *   owning a GKP / DEF  ->  the opponents' ATTACK   (their xG per game)
 *   owning a MID / FWD  ->  the opponents' DEFENCE  (their xGA per game)
 *
 * FDR stays on the pill above, unaltered, so a reader can see where the two
 * disagree — that disagreement is the most interesting thing this block
 * produces and replacing FDR with our own number would hide it.
 *
 * NO BLENDED SCORE. "Mean opponent xGA" is an average of a measured quantity
 * and ships. `0.6 × FDR + 0.4 × xGA` is a model wearing a number's clothes and
 * does not.
 */

type Lens = "attack" | "defence";

/** Which half of an opponent decides this player's return. */
function lensFor(position: string): Lens {
  return position === "GKP" || position === "DEF" ? "attack" : "defence";
}

function lensLabel(lens: Lens): string {
  return lens === "attack" ? "Opp. xG / game" : "Opp. xGA / game";
}

function lensNote(lens: Lens): string {
  return lens === "attack" ? "their attack" : "their defence";
}

function homeAway(fixtures: FplComparePlayer["row"]["fixtures"]): string {
  const home = fixtures.filter((f) => f.isHome === true).length;
  const away = fixtures.filter((f) => f.isHome === false).length;
  return `${home}H · ${away}A`;
}

export function CompareFplFixtures({
  a,
  b,
  clubs,
  cA,
  cB,
  neutral = false,
}: {
  a: FplComparePlayer;
  b: FplComparePlayer;
  clubs: FplClubContext[];
  cA: string;
  cB: string;
  /** Avoid naming the game in copy — the signed-out /fantasy preview. */
  neutral?: boolean;
}) {
  const byCode = new Map(clubs.map((c) => [c.fplTeamCode, c]));
  const pick = (lens: Lens) => (code: number) => {
    const club = byCode.get(code);
    if (!club) return null;
    return lens === "attack" ? club.xgFor : club.xgAgainst;
  };

  const lensA = lensFor(a.position);
  const lensB = lensFor(b.position);
  const sameLens = lensA === lensB;

  const oppA = meanOpponent(a.row.fixtures, pick(lensA));
  const oppB = meanOpponent(b.row.fixtures, pick(lensB));
  const fdrA = meanDifficulty(a.row.fixtures);
  const fdrB = meanDifficulty(b.row.fixtures);

  const rows: CompareFplRowData[] = [
    {
      // Only comparable when both columns are read through the same half of
      // their opponents. A DEF column and a FWD column are two different
      // measurements, so neither can "win" — the note below says why.
      label: sameLens ? lensLabel(lensA) : "Opponents",
      aDisplay: fmt(oppA, 2),
      bDisplay: fmt(oppB, 2),
      winner: !sameLens
        ? null
        : lensA === "attack"
          ? lower(oppA, oppB)
          : higher(oppA, oppB),
      aSub: sameLens ? null : lensNote(lensA),
      bSub: sameLens ? null : lensNote(lensB),
    },
    {
      label: "Mean FDR",
      aDisplay: fmt(fdrA),
      bDisplay: fmt(fdrB),
      winner: lower(fdrA, fdrB),
    },
    {
      // Neutral: a home-heavy run is easier, but which of two runs is easier
      // is what the two rows above are for. This is context, not a verdict.
      label: "Home / away",
      aDisplay: a.row.fixtures.length ? homeAway(a.row.fixtures) : DASH,
      bDisplay: b.row.fixtures.length ? homeAway(b.row.fixtures) : DASH,
      winner: null,
    },
  ];

  return (
    <>
      <CompareFplBlockHeading
        title="Next fixtures"
        blurb={
          sameLens
            ? neutral
              ? `Both read against ${lensNote(lensA)}, which is what a ${a.position} lives or dies by. FDR is the game's own, unaltered.`
              : `Both read against ${lensNote(lensA)} — a ${a.position} lives or dies by it. FDR is FPL's own, unaltered.`
            : neutral
              ? `Each column is read against the half of its opponents that pays it: ${a.position} against ${lensNote(lensA)}, ${b.position} against ${lensNote(lensB)}. The two numbers are therefore not comparable, but the FDR beside them is.`
              : `Each column is read against the half of its opponents that pays it: ${a.position} against ${lensNote(lensA)}, ${b.position} against ${lensNote(lensB)}. The two numbers are therefore not comparable — FDR beside them is.`
        }
      />

      <div className="grid grid-cols-2 gap-3 px-3 py-3 sm:px-4">
        <div className="min-w-0 text-[13px]">
          <FplFixturePill fixtures={a.row.fixtures} scale="three-step" />
        </div>
        <div className="min-w-0 text-[13px]">
          <FplFixturePill fixtures={b.row.fixtures} scale="three-step" />
        </div>
      </div>

      <div className="divide-y divide-white/[0.03]">
        {rows.map((row) => (
          <CompareFplRow
            key={row.label}
            row={row}
            cA={cA}
            cB={cB}
            names={[a.row.web_name, b.row.web_name]}
          />
        ))}
      </div>
    </>
  );
}
