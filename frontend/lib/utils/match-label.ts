/**
 * Format a match context label from event data.
 * e.g. "vs Arsenal (H) · 15 Mar" or "vs Liverpool (A) · 8 Feb"
 */
export function formatMatchLabel(
  homeTeam: string,
  awayTeam: string,
  matchDate: string,
  playerTeamName: string | null,
): string {
  // Determine if player's team was home or away
  // Use contains matching since team names can differ slightly
  const isHome = playerTeamName
    ? homeTeam === playerTeamName ||
      homeTeam.includes(playerTeamName) ||
      playerTeamName.includes(homeTeam)
    : true; // default to home if team name unknown

  const opponent = isHome ? awayTeam : homeTeam;
  const venue = isHome ? "H" : "A";

  // Format date as "15 Mar"
  const d = new Date(matchDate + "T00:00:00");
  const day = d.getDate();
  const month = d.toLocaleString("en-GB", { month: "short" });

  return `vs ${opponent} (${venue}) · ${day} ${month}`;
}
