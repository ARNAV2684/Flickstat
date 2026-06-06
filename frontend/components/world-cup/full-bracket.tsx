import { BracketTwoSided } from "./bracket-two-sided";
import { BracketColumns } from "./bracket-columns";
import { BracketMatchCard } from "./bracket-match-card";
import { PannableRow } from "./pannable-row";
import { buildBracketLayout, buildTwoSidedBracket } from "@/lib/utils/wc-bracket";
import type { WcBracketNode } from "@/types/wc";

/**
 * Full knockout bracket. Hybrid: two-sided connected tree on desktop (lg+,
 * left + right halves meeting at the centre Final, horizontally scrollable),
 * round-by-round stacked columns on mobile. The third-place play-off is its
 * own labelled section below (a side game off the SF losers).
 */
export function FullBracket({ nodes }: { nodes: WcBracketNode[] }) {
  const { rounds, thirdPlace } = buildBracketLayout(nodes);
  const { left, right, final } = buildTwoSidedBracket(nodes);

  if (rounds.length === 0) {
    return (
      <div className="rounded-[var(--radius-card)] border border-white/10 bg-white/[0.02] p-8 text-center text-[14px] text-white/50">
        The bracket will appear here.
      </div>
    );
  }

  return (
    <div className="space-y-12">
      {/* Desktop: two-sided connected tree. Wider than the viewport by design
          (readable labels), so it's drag-to-pan — no scrollbar. The inner
          px-6 leaves breathing room at both ends when panned; edge fades hint
          there's more to reveal. */}
      <div className="hidden lg:block">
        <div className="relative -mx-4 md:-mx-8">
          <PannableRow className="px-4 md:px-8">
            <BracketTwoSided left={left} right={right} final={final} />
          </PannableRow>
          <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#1A1819] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#1A1819] to-transparent" />
        </div>
        <p className="mt-4 text-center font-mono text-[11px] uppercase tracking-[2px] text-white/25">
          Drag to explore the bracket
        </p>
      </div>

      {/* Mobile: stacked round sections */}
      <div className="lg:hidden">
        <BracketColumns rounds={rounds} />
      </div>

      {/* Third-place play-off — its own section */}
      {thirdPlace && (
        <section>
          <p className="font-mono text-[11px] uppercase tracking-[2.5px] text-white/30 mb-3">
            Third-place play-off
          </p>
          <div className="max-w-sm">
            <BracketMatchCard node={thirdPlace} />
          </div>
        </section>
      )}
    </div>
  );
}
