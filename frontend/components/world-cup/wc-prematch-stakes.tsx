import type { PrematchStakes, TeamPrematchProfile } from "@/lib/queries/wc/prematch";

/**
 * Stakes line beneath the match header — tells the user what the winner gets.
 * "Winner advances to Quarter-final (Match 97)". Only renders for knockout
 * matches with a feeds_into link.
 */

export function WcPrematchStakes({
  stakes,
  home,
  away,
}: {
  stakes: PrematchStakes;
  home: TeamPrematchProfile;
  away: TeamPrematchProfile;
}) {
  if (!stakes.feeds_into_stage) return null;

  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border border-text-primary/[0.05] bg-text-primary/[0.015] px-4 py-2.5">
      <span className="text-[12px] text-text-primary/50">
        Winner advances to
      </span>
      <span className="font-mono text-[12px] font-bold uppercase tracking-wide text-amber-300/80">
        {stakes.feeds_into_stage}
      </span>
    </div>
  );
}
