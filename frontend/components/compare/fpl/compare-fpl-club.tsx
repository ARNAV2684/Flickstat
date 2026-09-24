import type { FplComparePlayer } from "@/lib/queries/fpl-compare";
import {
  CompareFplBlockHeading,
  CompareFplRow,
  DASH,
  fmt,
  higher,
  lower,
  ordinal,
  type CompareFplRowData,
} from "./compare-fpl-row";

/**
 * Block C — the club each player plays for.
 *
 * THIS IS THE BLOCK THAT ANSWERS THE QUESTION THE REST OF THE PAGE CANNOT.
 * Comparing a City defender with an Arsenal defender, "whose clean sheet is
 * likelier" is a question about Arsenal's defence against City's defence, not
 * about the two players at all. FPL's own answer is a single difficulty
 * integer per club; ours is measured xG, from our own EPL tables, through the
 * club bridge.
 *
 * Rates, not season totals — clubs can differ by a match played, and the whole
 * point is comparing two of them to each other. The rank underneath is the
 * plan's §7.2 answer: rate large, rank small, because "defence 1st vs 7th"
 * lands instantly while the rate is what it actually rests on.
 *
 * WHY THE SHARE OF THE ATTACK EARNS ITS ROW: "he is 38% of this attack"
 * against "he is 11% of that one" settles more transfer arguments than xG
 * does, and it is the only row here that is about the player AND the club at
 * once.
 */

function shareOfAttack(p: FplComparePlayer): number | null {
  const clubGoals = p.club?.goalsForTotal ?? null;
  if (!clubGoals) return null;
  return ((p.row.goals + p.row.assists) / clubGoals) * 100;
}

export function CompareFplClub({
  a,
  b,
  cA,
  cB,
  neutral = false,
}: {
  a: FplComparePlayer;
  b: FplComparePlayer;
  cA: string;
  cB: string;
  /** Dash-free copy for the signed-out /fantasy preview. */
  neutral?: boolean;
}) {
  const ca = a.club;
  const cb = b.club;
  // Both columns need a bridged club for any of this to mean anything. All 20
  // FPL clubs bridge today, so this is a guard rather than a common path.
  if (!ca || !cb) return null;

  const shareA = shareOfAttack(a);
  const shareB = shareOfAttack(b);

  const rows: CompareFplRowData[] = [
    {
      label: "Goals / game",
      aDisplay: fmt(ca.goalsFor, 2),
      bDisplay: fmt(cb.goalsFor, 2),
      winner: higher(ca.goalsFor, cb.goalsFor),
    },
    {
      label: "xG / game",
      aDisplay: fmt(ca.xgFor, 2),
      bDisplay: fmt(cb.xgFor, 2),
      winner: higher(ca.xgFor, cb.xgFor),
      aSub: ordinal(ca.attackRank) && `${ordinal(ca.attackRank)} attack`,
      bSub: ordinal(cb.attackRank) && `${ordinal(cb.attackRank)} attack`,
    },
    {
      label: "Conceded / game",
      aDisplay: fmt(ca.goalsAgainst, 2),
      bDisplay: fmt(cb.goalsAgainst, 2),
      winner: lower(ca.goalsAgainst, cb.goalsAgainst),
    },
    {
      label: "xGA / game",
      aDisplay: fmt(ca.xgAgainst, 2),
      bDisplay: fmt(cb.xgAgainst, 2),
      winner: lower(ca.xgAgainst, cb.xgAgainst),
      aSub: ordinal(ca.defenceRank) && `${ordinal(ca.defenceRank)} defence`,
      bSub: ordinal(cb.defenceRank) && `${ordinal(cb.defenceRank)} defence`,
    },
    {
      label: "Last five",
      aDisplay: ca.form ?? DASH,
      bDisplay: cb.form ?? DASH,
      winner: higher(ca.formPoints, cb.formPoints),
      aSub: ca.formPoints == null ? null : `${ca.formPoints} pts`,
      bSub: cb.formPoints == null ? null : `${cb.formPoints} pts`,
    },
    {
      label: "Share of attack",
      aDisplay: shareA == null ? DASH : `${fmt(shareA, 0)}%`,
      bDisplay: shareB == null ? DASH : `${fmt(shareB, 0)}%`,
      winner: higher(shareA, shareB),
      aSub: `${a.row.goals + a.row.assists} of ${ca.goalsForTotal ?? DASH}`,
      bSub: `${b.row.goals + b.row.assists} of ${cb.goalsForTotal ?? DASH}`,
    },
  ];

  const played = ca.matchesPlayed ?? cb.matchesPlayed;

  return (
    <>
      <CompareFplBlockHeading
        title="The club"
        blurb={`${ca.name} and ${cb.name}${
          played ? ` after ${played} matches` : ""
        }${neutral ? ": the side each player's returns depend on." : " — the side each player's returns depend on."}`}
      />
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
