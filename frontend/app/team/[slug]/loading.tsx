export default function TeamLoading() {
  return (
    <div className="min-h-screen">
      <div className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-4 space-y-6">
        {/* Back link placeholder */}
        <div className="h-5 w-12 bg-text-primary/5 rounded animate-pulse" />

        {/* Header skeleton */}
        <div className="rounded-[var(--radius-card)] bg-text-primary/5 p-5 pb-6 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-[52px] h-[52px] rounded-full bg-text-primary/10" />
            <div className="flex-1 space-y-2">
              <div className="h-6 w-40 bg-text-primary/10 rounded" />
              <div className="h-3 w-28 bg-text-primary/5 rounded" />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex-1 h-12 bg-text-primary/5 rounded-xl" />
            ))}
          </div>
        </div>

        {/* Tab pills skeleton */}
        <div className="flex gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-8 w-20 bg-text-primary/5 rounded-full animate-pulse" />
          ))}
        </div>

        {/* Content skeleton */}
        <div className="space-y-4">
          <div className="h-[400px] bg-text-primary/[0.02] rounded-2xl animate-pulse" />
          <div className="h-[200px] bg-text-primary/[0.02] rounded-2xl animate-pulse" />
        </div>
      </div>
    </div>
  );
}
