import { getWcGradeLeaders } from "@/lib/queries/wc/grades";
import { WcStandoutGradesClient } from "@/components/world-cup/wc-standout-grades-client";

/**
 * Hub "Standout Players" showcase — the public face of Flickstat Grades. Fetches
 * the six grade boards (Top Finishers, Ball-Playing Defenders, …) and hands them
 * to the client shell, which renders a collapsed teaser by default (expandable).
 * Data-gated: renders nothing until the pool has players (post-kickoff).
 */
export async function WcStandoutGrades() {
  const boards = await getWcGradeLeaders();
  const populated = boards.filter((b) => b.leaders.length > 0);
  if (populated.length === 0) return null;

  return <WcStandoutGradesClient boards={populated} />;
}
