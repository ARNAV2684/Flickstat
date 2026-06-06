import { BracketMatchCard } from "./bracket-match-card";
import type { BracketRound } from "@/lib/utils/wc-bracket";

/**
 * Mobile bracket (< lg). Round-by-round stacked sections — readable cards,
 * no connector lines (the tree would force tiny boxes on a phone).
 */
export function BracketColumns({ rounds }: { rounds: BracketRound[] }) {
  if (rounds.length === 0) return null;

  return (
    <div className="space-y-8">
      {rounds.map((round) => (
        <section key={round.stage}>
          <p className="font-mono text-[11px] uppercase tracking-[2.5px] text-white/30 mb-3">
            {round.stage}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {round.matches.map((m) => (
              <BracketMatchCard key={m.lens_wc_match_id} node={m} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
