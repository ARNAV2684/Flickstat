import type { Metadata } from "next";
import Link from "next/link";

import { getWcBracket } from "@/lib/queries/wc/matches";
import { getWcGroupsWithStandings } from "@/lib/queries/wc/groups";
import { composeTournamentData } from "@/lib/wc/bracket/tournament";
import { WcShell } from "@/components/world-cup/wc-shell";
import { TournamentBracket } from "@/components/world-cup/bracket/tournament-bracket";

export const metadata: Metadata = {
  title: "Knockout Bracket — World Cup 2026 | FlickStat",
  description:
    "The full 2026 FIFA World Cup knockout bracket: groups through the final at MetLife Stadium — zoom from the whole shape to a single group.",
};

export default async function WcBracketPage() {
  const [nodes, groups] = await Promise.all([
    getWcBracket(),
    getWcGroupsWithStandings(),
  ]);
  const data = composeTournamentData(nodes, groups);

  return (
    <WcShell>
      <div className="mb-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-[13px] text-text-primary/50 hover:text-text-primary/80 transition-colors"
        >
          ← World Cup
        </Link>
        <h1 className="mt-4 text-3xl md:text-4xl font-black tracking-tight text-text-primary">
          Knockout Bracket
        </h1>
        <p className="mt-2 text-[14px] text-text-primary/45">
          Round of 32 → the Final at MetLife Stadium. Teams shown once the
          groups decide them.
        </p>
      </div>

      <TournamentBracket data={data} />
    </WcShell>
  );
}
