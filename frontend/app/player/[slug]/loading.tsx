export default function PlayerLoading() {
  return (
    <div className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-4 animate-pulse">
      {/* Back link placeholder */}
      <div className="h-4 w-12 bg-bg-elevated rounded mb-4" />

      {/* Header skeleton — portrait column + name block, the same grid and
          resting height as <PlayerHeader> so the swap doesn't shift the page. */}
      <div className="grid min-h-[156px] grid-cols-[124px_minmax(0,1fr)] overflow-hidden bg-bg-card rounded-[var(--radius-card)] sm:grid-cols-[168px_minmax(0,1fr)]">
        <div className="bg-bg-elevated" />
        <div className="flex flex-col justify-center gap-2.5 px-4 py-[18px] sm:px-6 sm:py-[22px]">
          <div className="h-3 w-28 bg-bg-elevated rounded" />
          <div className="h-6 w-44 max-w-full bg-bg-elevated rounded" />
          <div className="h-4 w-32 bg-bg-elevated rounded" />
          <div className="h-3 w-40 max-w-full bg-bg-elevated rounded" />
        </div>
      </div>

      {/* Season stats skeleton */}
      <div className="mt-6">
        <div className="h-3 w-24 bg-bg-elevated rounded mb-3" />
        <div className="bg-bg-card rounded-[var(--radius-card)] h-32" />
      </div>

      {/* Key numbers skeleton */}
      <div className="mt-6">
        <div className="h-3 w-24 bg-bg-elevated rounded mb-3" />
        <div className="flex gap-2">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="h-16 w-[72px] bg-bg-card rounded-[var(--radius-badge)] shrink-0"
            />
          ))}
        </div>
      </div>

      {/* Shot map skeleton */}
      <div className="mt-6">
        <div className="h-3 w-20 bg-bg-elevated rounded mb-3" />
        <div className="bg-bg-card rounded-[var(--radius-card)] h-52" />
      </div>
    </div>
  );
}
