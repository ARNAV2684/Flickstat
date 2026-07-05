export default function MatchLoading() {
  return (
    <div className="min-h-screen relative">
      <div className="relative max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-4">
        {/* Back link placeholder */}
        <div className="h-4 w-12 bg-text-primary/5 rounded mb-4 animate-pulse" />

        <div className="space-y-6">
          {/* ── Match header skeleton ── */}
          <div className="relative rounded-[var(--radius-card)] overflow-hidden bg-text-primary/[0.03] animate-pulse">
            <div className="p-5 pb-6">
              {/* Competition + date */}
              <div className="flex justify-center mb-4">
                <div className="h-2.5 w-36 bg-text-primary/5 rounded" />
              </div>

              {/* Teams + score row */}
              <div className="flex items-center justify-center gap-4">
                {/* Home team */}
                <div className="flex-1 flex flex-col items-center gap-2">
                  <div className="w-[52px] h-[52px] rounded-full bg-text-primary/[0.06]" />
                  <div className="h-3.5 w-20 bg-text-primary/5 rounded" />
                </div>

                {/* Score */}
                <div className="shrink-0">
                  <div className="h-8 w-24 bg-text-primary/[0.04] rounded-lg" />
                </div>

                {/* Away team */}
                <div className="flex-1 flex flex-col items-center gap-2">
                  <div className="w-[52px] h-[52px] rounded-full bg-text-primary/[0.06]" />
                  <div className="h-3.5 w-20 bg-text-primary/5 rounded" />
                </div>
              </div>

              {/* Date line */}
              <div className="flex justify-center mt-4">
                <div className="h-2 w-28 bg-text-primary/[0.03] rounded" />
              </div>
            </div>
            <div className="h-[2px] bg-text-primary/[0.03]" />
          </div>

          {/* ── xG bar skeleton ── */}
          <div className="rounded-[var(--radius-card)] bg-text-primary/[0.02] border border-text-primary/[0.04] p-4 animate-pulse">
            <div className="h-2 w-16 bg-text-primary/5 rounded mb-3" />
            <div className="h-5 w-full bg-text-primary/[0.03] rounded-full" />
          </div>

          {/* ── Tab pills skeleton ── */}
          <div className="flex gap-2 animate-pulse">
            <div className="h-8 w-24 bg-text-primary/5 rounded-full" />
            <div className="h-8 w-16 bg-text-primary/[0.02] rounded-full" />
          </div>

          {/* ── Key events timeline skeleton ── */}
          <div className="rounded-[var(--radius-card)] bg-text-primary/[0.018] border border-text-primary/[0.04] p-5 animate-pulse">
            <div className="h-2.5 w-32 bg-text-primary/5 rounded mb-4" />
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="h-3 w-8 bg-text-primary/[0.04] rounded" />
                  <div className="flex-1 h-[1px] bg-text-primary/[0.03]" />
                  <div className="h-3 w-24 bg-text-primary/[0.04] rounded" />
                </div>
              ))}
            </div>
          </div>

          {/* ── Shot map skeleton ── */}
          <div className="rounded-[var(--radius-card)] bg-text-primary/[0.018] border border-text-primary/[0.04] overflow-hidden animate-pulse">
            <div className="p-5">
              <div className="h-2.5 w-28 bg-text-primary/5 rounded mb-2" />
              <div className="h-4 w-20 bg-text-primary/[0.04] rounded" />
            </div>
            <div className="mx-2.5 mb-3 h-[200px] bg-text-primary/[0.012] rounded-xl" />
          </div>

          {/* ── Momentum skeleton ── */}
          <div className="rounded-[var(--radius-card)] bg-text-primary/[0.018] border border-text-primary/[0.04] overflow-hidden animate-pulse">
            <div className="p-5">
              <div className="h-2.5 w-36 bg-text-primary/5 rounded mb-2" />
              <div className="h-4 w-28 bg-text-primary/[0.04] rounded" />
            </div>
            <div className="mx-2.5 mb-4 h-[160px] bg-text-primary/[0.012] rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
