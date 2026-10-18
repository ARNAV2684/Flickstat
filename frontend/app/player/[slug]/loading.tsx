export default function PlayerLoading() {
  return (
    <div className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-4 animate-pulse">
      {/* Back link placeholder */}
      <div className="h-4 w-12 bg-bg-elevated dark:bg-greys-700 rounded mb-4" />

      {/* Header skeleton */}
      <div className="bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] p-5 pb-6">
        <div className="flex items-start gap-4">
          <div className="w-20 h-20 rounded-full bg-bg-elevated dark:bg-greys-700 shrink-0" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-5 w-40 bg-bg-elevated dark:bg-greys-700 rounded" />
            <div className="h-4 w-32 bg-bg-elevated dark:bg-greys-700 rounded" />
            <div className="h-3 w-24 bg-bg-elevated dark:bg-greys-700 rounded" />
          </div>
        </div>
        <div className="flex gap-3 mt-4">
          <div className="h-14 w-16 bg-bg-elevated dark:bg-greys-700 rounded-[var(--radius-badge)]" />
          <div className="h-14 w-16 bg-bg-elevated dark:bg-greys-700 rounded-[var(--radius-badge)]" />
          <div className="h-14 w-20 bg-bg-elevated dark:bg-greys-700 rounded-[var(--radius-badge)]" />
        </div>
      </div>

      {/* Season stats skeleton */}
      <div className="mt-6">
        <div className="h-3 w-24 bg-bg-elevated dark:bg-greys-700 rounded mb-3" />
        <div className="bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] h-32" />
      </div>

      {/* Key numbers skeleton */}
      <div className="mt-6">
        <div className="h-3 w-24 bg-bg-elevated dark:bg-greys-700 rounded mb-3" />
        <div className="flex gap-2">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="h-16 w-[72px] bg-bg-card dark:bg-greys-800 rounded-[var(--radius-badge)] shrink-0"
            />
          ))}
        </div>
      </div>

      {/* Shot map skeleton */}
      <div className="mt-6">
        <div className="h-3 w-20 bg-bg-elevated dark:bg-greys-700 rounded mb-3" />
        <div className="bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] h-52" />
      </div>
    </div>
  );
}
