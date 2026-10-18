/**
 * Suspense fallback for /compare/[slugA]/[slugB]. Skeleton mirrors the
 * compare page layout — two player chips, radar card, stat table —
 * so the screen stays roughly stable as the data streams in. Also
 * required by Next.js 16 PPR: the route has no generateStaticParams,
 * so the framework needs a static shell to prerender, and a sibling
 * loading.tsx satisfies that contract automatically.
 */
export default function CompareLoading() {
  return (
    <div className="max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-4 animate-pulse">
      {/* Back link */}
      <div className="h-4 w-32 bg-bg-elevated dark:bg-greys-700 rounded mb-4" />

      {/* Two player chips */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-bg-card dark:bg-greys-800 p-3.5"
          >
            <div className="w-14 h-14 rounded-full bg-bg-elevated dark:bg-greys-700 mb-3" />
            <div className="h-4 w-28 bg-bg-elevated dark:bg-greys-700 rounded mb-2" />
            <div className="h-3 w-20 bg-bg-elevated dark:bg-greys-700 rounded mb-2" />
            <div className="h-3 w-16 bg-bg-elevated dark:bg-greys-700 rounded" />
          </div>
        ))}
      </div>

      {/* Radar card */}
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-bg-card dark:bg-greys-800 p-4 pb-12 mb-5">
        <div className="h-3 w-24 bg-bg-elevated dark:bg-greys-700 rounded mb-3" />
        <div className="aspect-square w-full max-w-md mx-auto bg-bg-elevated/40 dark:bg-greys-700/40 rounded-full" />
      </div>

      {/* Stat table card */}
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-bg-card dark:bg-greys-800 overflow-hidden">
        {[0, 1, 2].map((cat) => (
          <div key={cat} className="border-b border-text-primary/[0.04]">
            <div className="px-4 pt-3 pb-1">
              <div className="h-3 w-24 bg-bg-elevated dark:bg-greys-700 rounded" />
            </div>
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="px-4 py-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3"
              >
                <div className="h-4 w-12 bg-bg-elevated dark:bg-greys-700 rounded justify-self-end" />
                <div className="h-3 w-20 bg-bg-elevated dark:bg-greys-700 rounded" />
                <div className="h-4 w-12 bg-bg-elevated dark:bg-greys-700 rounded justify-self-start" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
