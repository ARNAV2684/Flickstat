import {
  Skeleton,
  SkeletonCard,
  SectionSkeleton,
  SkeletonRows,
} from "@/components/ui/skeleton";

/**
 * Per-section loading states for the competition hub.
 *
 * These are shaped, not generic. The hub's sections have wildly different
 * heights — the bento grid is a fixed 540px on desktop, the table is ~20 rows,
 * the trending rail is one row of cards — so a single shared "grey box" would
 * make the page grow and jump as each Suspense boundary resolved in whatever
 * order its queries happened to finish. Each skeleton below reserves roughly
 * its real section's box, so streaming fills the page in place.
 *
 * They live beside the route rather than in components/home/ because they
 * describe THIS page's composition. A section component doesn't know it sits
 * fourth on the hub; this file does.
 */

/* ── 1 · This Week's Top Performers ──────────────────────────────────────
   Mirrors <BentoGrid>'s exact track definition (see
   components/home/weekly-performers-bento.tsx:64) rather than approximating
   it, because this is the tallest section on the page and the one most likely
   to still be loading when the user starts scrolling — getting its height
   wrong moves everything below it. */
export function WeeklyPerformersSkeleton() {
  return (
    <section role="status" aria-label="Loading this week's top performers">
      <div className="flex items-baseline justify-between gap-3 mb-3 px-0.5">
        <p className="font-mono text-[14px] uppercase tracking-[2.5px] text-text-primary/25">
          This Week&apos;s Top Performers
        </p>
        <Skeleton className="h-3 w-24" />
      </div>

      <div className="flex gap-1.5 mb-4">
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 rounded-full" />
        ))}
      </div>

      {/* Phones: one <TopperMostMobileCard> plus the carousel's controls
          (components/home/toppermost-mobile.tsx), not the stacked bento. */}
      <div className="md:hidden">
        <SkeletonCard className="p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-3 w-12 opacity-60" />
          </div>
          <Skeleton className="w-full rounded-xl opacity-40" style={{ aspectRatio: "360 / 220" }} />
          <div className="flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-24 opacity-60" />
            </div>
          </div>
          <Skeleton className="h-[72px] w-full rounded-xl opacity-50" />
        </SkeletonCard>
        <div className="mt-3 flex items-center gap-2">
          <Skeleton className="h-11 w-11 rounded-full" />
          <div className="flex flex-1 flex-col items-center gap-1.5">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-2.5 w-12 opacity-60" />
          </div>
          <Skeleton className="h-11 w-11 rounded-full" />
        </div>
        <div className="mt-1 flex h-11 items-center gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[3px] flex-1 rounded-full" />
          ))}
        </div>
      </div>

      <div className="hidden md:grid md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-[repeat(3,minmax(0,1fr))] md:h-[540px] gap-3">
        <BentoSlot className="md:col-start-1 md:row-start-1 md:row-span-3" big />
        <BentoSlot className="md:col-start-2 md:col-span-2 md:row-start-1" />
        <BentoSlot className="md:col-start-2 md:row-start-2" />
        <BentoSlot className="md:col-start-3 md:row-start-2" />
        <BentoSlot className="md:col-start-2 md:col-span-2 md:row-start-3" />
      </div>
    </section>
  );
}

function BentoSlot({ className, big }: { className?: string; big?: boolean }) {
  return (
    <SkeletonCard className={className}>
      <div className="p-3.5 h-full flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className={big ? "h-11 w-11 rounded-full" : "h-8 w-8 rounded-full"} />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-2.5 w-16 opacity-60" />
          </div>
        </div>
        {/* The viz thumb — a pitch/shot map in the real card. */}
        <Skeleton className="flex-1 min-h-[48px] rounded-lg opacity-40" />
      </div>
    </SkeletonCard>
  );
}

/* ── 2+3 · Matchweek panel (results + fixtures) ──────────────────────────
   One full-width panel with its own big <h2>, unlike the mono eyebrows the
   rest of the page uses — so this skeleton carries the heading at that size
   rather than going through <SectionSkeleton>. */
export function FixturesSkeleton() {
  return (
    <section role="status" aria-label="Loading the matchweek panel">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-3">
        <Skeleton className="h-[22px] w-44" />
        <div className="flex gap-1.5">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-11 rounded-full" />
          ))}
        </div>
      </div>
      <SkeletonCard>
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-text-primary/[0.03]">
          {["Results", "Upcoming"].map((col) => (
            <div key={col} className="p-3.5 space-y-3">
              <Skeleton className="h-2.5 w-16 opacity-70" />
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-2.5">
                  <Skeleton className="h-5 w-5 rounded-full shrink-0" />
                  <Skeleton className="h-3 flex-1 max-w-[38%]" />
                  <Skeleton className="h-3 w-8 opacity-70" />
                  <Skeleton className="h-3 flex-1 max-w-[38%]" />
                  <Skeleton className="h-5 w-5 rounded-full shrink-0" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </SkeletonCard>
    </section>
  );
}

/* ── 4 · Table ───────────────────────────────────────────────────────────
   20 rows: the hub renders the full standings collapsed to a scroller, and a
   short skeleton here would let the page settle ~600px taller than the
   skeleton implied. */
export function TableSkeleton() {
  return (
    <SectionSkeleton title="Table">
      <SkeletonCard>
        <SkeletonRows rows={20} />
      </SkeletonCard>
    </SectionSkeleton>
  );
}

/* ── 5 · Flickstat Grades (role leaderboard + season tiers) ──────────────
   Both halves are skeletoned together because they render as one conditional
   block (`hasGrades`) off one Promise.all. */
export function GradesSkeleton() {
  return (
    <div className="space-y-8 md:space-y-10">
      <SectionSkeleton title="Flickstat Grades" filterPills={0}>
        <div className="flex gap-1.5 mb-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-7 w-20 rounded-full" />
          ))}
        </div>
        <SkeletonCard>
          <SkeletonRows rows={5} />
        </SkeletonCard>
      </SectionSkeleton>

      <SectionSkeleton title="Season Tiers" filterPills={0}>
        <SkeletonCard>
          <div className="p-3.5 space-y-3">
            {["S", "A", "B", "C"].map((tier) => (
              <div key={tier} className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-lg shrink-0" />
                <div className="flex gap-2 flex-1 overflow-hidden">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-10 rounded-full shrink-0" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SkeletonCard>
      </SectionSkeleton>
    </div>
  );
}

/* ── 6 · Golden Boot ─────────────────────────────────────────────────────
   Leader panel (a horizontal hero) above the chasing pack, matching
   components/home/golden-boot-race.tsx. */
export function GoldenBootSkeleton() {
  return (
    <SectionSkeleton title="Golden Boot">
      <SkeletonCard>
        <div className="flex items-center gap-3.5 p-3.5 border-b border-text-primary/[0.03]">
          <Skeleton className="h-14 w-14 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-2.5 w-24 opacity-60" />
          </div>
          <Skeleton className="h-8 w-12" />
        </div>
        <SkeletonRows rows={8} />
      </SkeletonCard>
    </SectionSkeleton>
  );
}

/* ── 7 · xG Performance ──────────────────────────────────────────────────
   Ten-column sortable table — the header row is faked too, since the column
   labels arrive with the component rather than being static page furniture. */
export function XgSplitsSkeleton() {
  return (
    <SectionSkeleton title="xG Performance">
      <SkeletonCard>
        <div className="flex items-center gap-3 px-3.5 py-2.5 border-b border-text-primary/[0.03]">
          <Skeleton className="h-2.5 w-28 opacity-70" />
          <div className="ml-auto flex gap-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-2.5 w-7 opacity-50" />
            ))}
          </div>
        </div>
        <SkeletonRows rows={20} />
      </SkeletonCard>
    </SectionSkeleton>
  );
}

/* ── 8 · Season Player Comparison (scatter) ──────────────────────────────
   A fixed-aspect plot area with axis-toggle rails, constrained to the same
   lg:max-w-3xl the real section uses (applied by the caller). */
export function ScatterSkeleton() {
  return (
    <SectionSkeleton title="Season Player Comparison">
      <SkeletonCard>
        <div className="p-3.5 space-y-3">
          <div className="flex gap-1.5 flex-wrap">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-6 w-16 rounded-full" />
            ))}
          </div>
          <Skeleton className="h-[320px] w-full rounded-lg opacity-40" />
        </div>
      </SkeletonCard>
    </SectionSkeleton>
  );
}

/* ── 9 · Featured Match In-Depth ─────────────────────────────────────────
   The deepest fetch chain on the page (slug -> match -> pass network + player
   stats + shots), so this is the boundary most likely to be visible longest.
   It gets a scoreline header and a viz block. */
export function FeaturedMatchSkeleton() {
  return (
    <SectionSkeleton title="Featured Match" filterPills={0}>
      <SkeletonCard>
        <div className="flex items-center justify-center gap-4 p-4 border-b border-text-primary/[0.03]">
          <div className="flex items-center gap-2.5 flex-1 justify-end">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-8 rounded-full shrink-0" />
          </div>
          <Skeleton className="h-7 w-14 shrink-0" />
          <div className="flex items-center gap-2.5 flex-1">
            <Skeleton className="h-8 w-8 rounded-full shrink-0" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
        <div className="p-3.5 space-y-3">
          <div className="flex gap-1.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-6 w-16 rounded-full" />
            ))}
          </div>
          <Skeleton className="h-[260px] w-full rounded-lg opacity-40" />
        </div>
      </SkeletonCard>
    </SectionSkeleton>
  );
}

/* ── 10 · Trending This Week ─────────────────────────────────────────────
   A horizontal rail — the skeleton keeps it one row and lets it clip, so it
   reserves height without implying a scrollbar's worth of content. */
export function TrendingSkeleton() {
  return (
    <SectionSkeleton title="Trending This Week" filterPills={0}>
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} className="w-[180px] shrink-0">
            <Skeleton className="h-[110px] w-full rounded-none opacity-40" />
            <div className="p-2.5 space-y-1.5">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-2.5 w-2/3 opacity-60" />
            </div>
          </SkeletonCard>
        ))}
      </div>
    </SectionSkeleton>
  );
}
