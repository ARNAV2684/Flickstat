import { WcShell } from "@/components/world-cup/wc-shell";

/**
 * Bracket route skeleton — a scrubber bar + a few ghost columns, consistent
 * with the dark glass theme. Shown while the server composes TournamentData.
 */
export default function Loading() {
  return (
    <WcShell>
      <div className="mb-8">
        <div className="h-4 w-24 rounded bg-text-primary/[0.06]" />
        <div className="mt-4 h-9 w-64 rounded bg-text-primary/[0.06]" />
        <div className="mt-2 h-4 w-80 max-w-full rounded bg-text-primary/[0.04]" />
      </div>

      {/* scrubber placeholder */}
      <div className="mb-5 h-[72px] rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.02]" />

      {/* ghost columns */}
      <div className="-mx-4 flex gap-6 overflow-hidden px-4 md:-mx-8 md:px-8">
        {[248, 168, 168, 140].map((w, i) => (
          <div key={i} className="shrink-0 space-y-2" style={{ width: w }}>
            {Array.from({ length: 5 - i }).map((_, j) => (
              <div
                key={j}
                className="h-12 rounded-[10px] border border-text-primary/[0.05] bg-text-primary/[0.018]"
              />
            ))}
          </div>
        ))}
      </div>
    </WcShell>
  );
}
