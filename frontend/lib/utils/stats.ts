import type { PlayerProfile, DerivedPlayerStats } from "@/types/player";
import type { Shot } from "@/types/feed";

export function calculateDerivedStats(
  player: PlayerProfile,
  shots: Shot[]
): DerivedPlayerStats {
  const goals = player.goals_us ?? 0;
  const assists = player.assists_us ?? 0;
  const minutes = player.minutes_us ?? 0;
  const npxg = Number(player.npxg_us ?? 0);
  const totalShots = shots.length;
  const onTarget = shots.filter(
    (s) => s.result === "Goal" || s.result === "SavedShot"
  ).length;

  const nineties = minutes / 90;

  return {
    goalsPerNinety: nineties > 0 ? goals / nineties : null,
    assistsPerNinety: nineties > 0 ? assists / nineties : null,
    xgPerShot: totalShots > 0
      ? shots.reduce((sum, s) => sum + Number(s.xg), 0) / totalShots
      : null,
    shotAccuracy: totalShots > 0 ? (onTarget / totalShots) * 100 : null,
    conversionRate: totalShots > 0 ? (goals / totalShots) * 100 : null,
    xgDifference: npxg > 0 ? goals - npxg : null,
    minutesPerGoal: goals > 0 ? minutes / goals : null,
  };
}

export function formatMarketValue(value: string | null): string {
  if (!value) return "N/A";
  // "€200.00m" → "€200M", "€4.00m" → "€4M", "€800k" → "€800K"
  return value
    .replace(/\.00m$/i, "M")
    .replace(/\.(\d)0m$/i, ".$1M")
    .replace(/\.(\d{2})m$/i, ".$1M")
    .replace(/m$/i, "M")
    .replace(/k$/i, "K");
}

export function formatStat(value: number | null, decimals = 1): string {
  if (value == null) return "—";
  return value.toFixed(decimals);
}
