import Link from "next/link";
import type { Metadata } from "next";
import { WcShell } from "@/components/world-cup/wc-shell";
import { WcPlayerScatter } from "@/components/world-cup/wc-player-scatter";
import { Shareable } from "@/components/ui/shareable";
import { getWcPlayerScatter } from "@/lib/queries/wc/scatter";

export const metadata: Metadata = {
  title: "World Cup 2026 Player Comparison | FlickStat",
  description:
    "Compare every qualifying 2026 FIFA World Cup player on any two metrics — clinical finishing, line-breaking passes, duel-winning defenders, dribblers, and more.",
  openGraph: {
    title: "World Cup 2026 Player Comparison | FlickStat",
    description:
      "Compare World Cup 2026 players on any two metrics with story presets, filters, and head-to-head mode.",
  },
};

/**
 * World Cup 2026 — tournament-wide player scatter/comparison tool
 * (`/worldcup/stats`). Fetched at the default 180-minute floor (get_wc_
 * player_scatter — lib/queries/wc/scatter.ts); the component's own minutes
 * slider can only tighten further within that already-fetched pool (same
 * established behaviour as the EPL scatter it's modelled on).
 */
export default async function WorldCupStatsPage() {
  const players = await getWcPlayerScatter(180);

  return (
    <WcShell>
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-sm text-text-muted transition-colors hover:text-accent"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0">
            <path
              d="M10 12L6 8L10 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Back
        </Link>
        <div className="flex items-center gap-2">
          <img
            src="/2026_FIFA_World_Cup.svg"
            alt="FIFA World Cup 2026"
            className="h-8 w-auto opacity-80"
          />
          <span className="text-[11px] font-bold uppercase tracking-wider text-text-primary/50">
            World Cup 2026
          </span>
        </div>
      </div>

      <header className="mb-6 md:mb-8">
        <p className="mb-2 font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25">
          Player Comparison
        </p>
        <h1 className="text-[26px] font-black tracking-tight text-text-primary/90 md:text-[32px]">
          Explore the Tournament&apos;s Numbers
        </h1>
      </header>

      {players.length > 0 ? (
        <>
          <Shareable
            filename="flickstat-wc-player-comparison"
            shareTitle="World Cup 2026 Player Comparison — FlickStat"
            exportContext={
              <>
                <span>World Cup Player Comparison</span>
                <span>·</span>
                <span>FIFA World Cup 2026</span>
              </>
            }
          >
            <WcPlayerScatter players={players} />
          </Shareable>

          {/* Deliberately OUTSIDE <Shareable> — it wraps everything inside
              it into the downloaded/shared image, and this help text isn't
              meant to appear there, only on the live page. */}
          <div className="mt-5 max-w-3xl">
            <p className="font-mono text-[9.5px] font-bold uppercase tracking-[1.5px] text-text-primary/35 mb-2">
              How to read this chart
            </p>
            <ul className="space-y-1 text-[10.5px] text-text-primary/50 leading-relaxed">
              <li>&middot; Each badge is a player&apos;s nation, not their photo — badge size scales with minutes played.</li>
              <li>&middot; Tap any badge for their exact numbers. In Compare mode, tap two to see them head-to-head.</li>
              <li>&middot; Use the &minus;/+ buttons above the chart to zoom into a crowded cluster, then drag to pan around.</li>
              <li>&middot; Players who never engaged in either stat at all (e.g. a goalkeeper on a shooting chart) are left off — not faded, genuinely excluded.</li>
              <li>&middot; The diagonal line is the trend across everyone shown; R&sup2; closer to 1 means the two stats move together more tightly.</li>
            </ul>
          </div>
        </>
      ) : (
        <p className="text-sm text-text-muted">
          Not enough tournament data yet — check back once more matches have been played.
        </p>
      )}
    </WcShell>
  );
}
