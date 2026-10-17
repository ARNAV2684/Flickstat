import type { WcSeasonTotals } from "@/types/wc";
import { TileGroup, type TileInsight, type TileData } from "./wc-stat-insight-tile";

export function WcSeasonTotals({ totals }: { totals: WcSeasonTotals }) {
  const ratio = (acc: number, total: number) => `${acc}/${total}`;
  const pct = (num: number, den: number) =>
    den > 0 ? `${Math.round((num / den) * 100)}%` : null;

  const aerialTotal = totals.aerialWon + totals.aerialLost;
  const aerialInsight: TileInsight | undefined =
    aerialTotal > 0
      ? {
          label: "Aerial win rate",
          value: pct(totals.aerialWon, aerialTotal)!,
          bar: totals.aerialWon / aerialTotal,
          sub: `${totals.aerialWon} won · ${totals.aerialLost} lost`,
        }
      : undefined;

  const overview: TileData[] = [
    { label: "Matches", value: totals.apps },
    {
      label: "Goals",
      value: totals.goals,
      insight:
        totals.xG != null
          ? {
              label: "vs Expected Goals",
              value: `${totals.goals - totals.xG >= 0 ? "+" : ""}${(totals.goals - totals.xG).toFixed(1)}`,
              sub: `${totals.goals} goals · ${totals.xG.toFixed(1)} xG`,
              sentiment: totals.goals >= totals.xG ? "positive" : "negative",
            }
          : {
              label: "Conversion rate",
              value: totals.shots > 0 ? pct(totals.goals, totals.shots)! : "0%",
              bar: totals.shots > 0 ? totals.goals / totals.shots : 0,
              sub: `${totals.goals} goal${totals.goals !== 1 ? "s" : ""} from ${totals.shots} shots`,
            },
    },
    {
      label: "Assists",
      value: totals.assists,
      insight:
        totals.xA != null
          ? {
              label: "vs Expected Assists",
              value: `${totals.assists - totals.xA >= 0 ? "+" : ""}${(totals.assists - totals.xA).toFixed(1)}`,
              sub: `${totals.assists} assists · ${totals.xA.toFixed(1)} xA`,
              sentiment: totals.assists >= totals.xA ? "positive" : "negative",
            }
          : {
              label: "Per game",
              value: totals.apps > 0 ? (totals.assists / totals.apps).toFixed(2) : "0.00",
              sub: "assists per match",
            },
    },
    ...(totals.rating != null
      ? [{ label: "Avg rating", value: totals.rating.toFixed(2) }]
      : []),
    { label: "Man of the match", value: totals.manOfTheMatch },
  ];

  const attacking = [
    {
      label: "Shots on target",
      value: totals.shotsOnTarget,
      insight:
        totals.shots > 0
          ? {
              label: "Shot accuracy",
              value: pct(totals.shotsOnTarget, totals.shots)!,
              bar: totals.shotsOnTarget / totals.shots,
              sub: `${totals.shotsOnTarget} of ${totals.shots} on target`,
            }
          : undefined,
    },
    { label: "Shots", value: totals.shots },
    {
      label: "Dribbles",
      value: totals.dribbles,
      insight:
        totals.dribblesAttempted != null && totals.dribblesAttempted > 0
          ? {
              label: "Dribble success rate",
              value: pct(totals.dribbles, totals.dribblesAttempted)!,
              bar: totals.dribbles / totals.dribblesAttempted,
              sub: `${totals.dribbles} of ${totals.dribblesAttempted} completed`,
            }
          : undefined,
    },
    { label: "Offsides", value: totals.offsides },
  ];

  const distribution = [
    {
      label: "Key passes",
      value: totals.keyPasses,
      insight:
        totals.apps > 0
          ? {
              label: "Per game",
              value: (totals.keyPasses / totals.apps).toFixed(1),
              sub: "key passes per match",
            }
          : undefined,
    },
    ...(totals.passAccuracyPct != null
      ? [{ label: "Pass accuracy", value: `${totals.passAccuracyPct}%` }]
      : []),
    {
      label: "Long balls",
      value: ratio(totals.accurateLongBalls, totals.totalLongBalls),
      insight:
        totals.totalLongBalls > 0
          ? {
              label: "Long ball accuracy",
              value: pct(totals.accurateLongBalls, totals.totalLongBalls)!,
              bar: totals.accurateLongBalls / totals.totalLongBalls,
              sub: `${totals.accurateLongBalls} accurate of ${totals.totalLongBalls} attempted`,
            }
          : undefined,
    },
    {
      label: "Crosses",
      value: ratio(totals.accurateCrosses, totals.totalCrosses),
      insight:
        totals.totalCrosses > 0
          ? {
              label: "Cross accuracy",
              value: pct(totals.accurateCrosses, totals.totalCrosses)!,
              bar: totals.accurateCrosses / totals.totalCrosses,
              sub: `${totals.accurateCrosses} accurate of ${totals.totalCrosses} attempted`,
            }
          : undefined,
    },
    { label: "Through balls", value: totals.throughBalls },
  ];

  const defensive = [
    { label: "Tackles", value: totals.totalTackles },
    { label: "Interceptions", value: totals.interceptions },
    { label: "Clearances", value: totals.clearances },
    { label: "Aerials won", value: totals.aerialWon, insight: aerialInsight },
    { label: "Aerials lost", value: totals.aerialLost, insight: aerialInsight },
  ];

  const discipline = [
    { label: "Fouls", value: totals.fouls },
    { label: "Fouls won", value: totals.wasFouled },
    { label: "Dispossessed", value: totals.dispossessed },
    { label: "Yellow cards", value: totals.yellow },
    { label: "Red cards", value: totals.red },
  ];

  return (
    <section className="overflow-visible">
      <h2 className="font-mono text-[18px] uppercase tracking-[2.5px] text-orange-500 mb-4">
        Season totals
      </h2>
      <div className="space-y-5 overflow-visible">
        <TileGroup heading="Overview" tiles={overview} />
        <TileGroup heading="Attacking Output" tiles={attacking} />
        <TileGroup heading="Distribution & Progression" tiles={distribution} />
        <TileGroup heading="Defensive Actions" tiles={defensive} />
        <TileGroup heading="Discipline & Duels" tiles={discipline} />
      </div>
      <p className="mt-3 font-mono text-[11px] text-text-primary/25">
        Long balls &amp; crosses read accurate / attempted
      </p>
    </section>
  );
}
