export default function SearchLoading() {
  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-3xl mx-auto px-4 md:px-8 py-4 animate-pulse">
      <div className="h-5 w-16 bg-bg-elevated dark:bg-greys-700 rounded mb-4" />
      <div className="h-12 bg-bg-card dark:bg-greys-800 rounded-[var(--radius-card)] mb-4" />
      <div className="space-y-1">
        {[...Array(6)].map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 px-4 py-3"
          >
            <div className="w-10 h-10 rounded-full bg-bg-elevated dark:bg-greys-700 shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-4 w-32 bg-bg-elevated dark:bg-greys-700 rounded" />
              <div className="h-3 w-24 bg-bg-elevated dark:bg-greys-700 rounded" />
            </div>
            <div className="w-5 h-5 bg-bg-elevated dark:bg-greys-700 rounded shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
