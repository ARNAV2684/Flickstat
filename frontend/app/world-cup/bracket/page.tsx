import type { Metadata } from "next";
import Link from "next/link";

import { getWcBracket } from "@/lib/queries/wc/matches";
import { WcShell } from "@/components/world-cup/wc-shell";
import { FullBracket } from "@/components/world-cup/full-bracket";

export const metadata: Metadata = {
  title: "Knockout Bracket — World Cup 2026 | FlickStat",
  description:
    "The full 2026 FIFA World Cup knockout bracket: Round of 32 through the final at MetLife Stadium.",
};

export default async function WcBracketPage() {
  const nodes = await getWcBracket();

  return (
    <WcShell>
      <div className="mb-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-[13px] text-white/50 hover:text-white/80 transition-colors"
        >
          ← World Cup
        </Link>
        <h1 className="mt-4 text-3xl md:text-4xl font-black tracking-tight text-white">
          Knockout Bracket
        </h1>
        <p className="mt-2 text-[14px] text-white/45">
          Round of 32 → the Final at MetLife Stadium. Teams shown once the
          groups decide them.
        </p>
      </div>

      <FullBracket nodes={nodes} />
    </WcShell>
  );
}
