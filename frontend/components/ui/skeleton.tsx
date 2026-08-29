import { cn } from "@/lib/utils";

/**
 * Skeleton primitives.
 *
 * No library. Every option worth considering (shadcn/ui, Preline, DaisyUI,
 * react-loading-skeleton) ships the same thing this file does — a div with a
 * pulsing translucent fill — and the repo was already hand-rolling it in five
 * loading.tsx files (`bg-text-primary/5 rounded animate-pulse`). Adding a
 * dependency to own one div, in the one place where the fill has to be a house
 * token rather than shadcn's `bg-accent`, is the wrong trade. This is that
 * idiom, named, so the loading states stop drifting apart.
 *
 * The fill is `--fs-text-primary` at low alpha, so it inverts with the theme
 * for free and reads on both the light `#17151A` and dark `#FFFFFF` values.
 *
 * `aria-hidden` throughout: a screen reader should hear the section's own
 * loading announcement, not a tree of empty boxes. The regions that stream in
 * carry the announcement (see `<SectionSkeleton>`).
 */
export function Skeleton({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn(
        "animate-pulse rounded bg-text-primary/[0.06]",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The house card shell, empty.
 *
 * Matches the real sections' container exactly — `rounded-[var(--radius-card)]
 * border border-text-primary/[0.04] bg-text-primary/[0.018]` — so the border
 * and corner radius do NOT move when content swaps in. Only the contents
 * inside it are pulsing placeholders; the frame is the real frame.
 */
export function SkeletonCard({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * A section header line, skeletoned to match `components/home/*`.
 *
 * The mono eyebrow ("Table", "Golden Boot") is passed through as REAL text
 * rather than a grey bar. It is static — it does not depend on the fetch — and
 * showing it means a loading page still tells you what is loading and in what
 * order, instead of presenting an anonymous stack of grey. Only the league
 * filter rail to its right is faked, since that one does depend on the
 * registry.
 *
 * `role="status"` + `aria-label` put the announcement here, once per section,
 * which is why every `<Skeleton>` beneath is aria-hidden.
 */
export function SectionSkeleton({
  title,
  filterPills = 2,
  children,
}: {
  title: string;
  /** Width of the faked filter rail, in pills. 0 omits it. */
  filterPills?: number;
  children: React.ReactNode;
}) {
  return (
    <section role="status" aria-label={`Loading ${title}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-3">
        <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25">
          {title}
        </p>
        {filterPills > 0 && (
          <div className="flex gap-1.5">
            {Array.from({ length: filterPills }).map((_, i) => (
              <Skeleton key={i} className="h-6 w-11 rounded-full" />
            ))}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

/**
 * `rows` table-ish lines inside a card, at the house row height.
 *
 * Row count matters more than it looks: the skeleton has to reserve close to
 * the real section's height or the page jumps as each boundary resolves, which
 * is the exact jank skeletons exist to prevent. Callers pass the row count
 * their section actually renders.
 */
export function SkeletonRows({
  rows,
  rowClassName,
}: {
  rows: number;
  rowClassName?: string;
}) {
  return (
    <div className="divide-y divide-text-primary/[0.03]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-3.5 py-2.5">
          <Skeleton className="h-3 w-4 shrink-0 opacity-60" />
          <Skeleton className="h-5 w-5 shrink-0 rounded-full" />
          <Skeleton className={cn("h-3 flex-1 max-w-[42%]", rowClassName)} />
          <div className="ml-auto flex gap-2">
            <Skeleton className="h-3 w-7 opacity-70" />
            <Skeleton className="h-3 w-7 opacity-50" />
            <Skeleton className="hidden sm:block h-3 w-7 opacity-40" />
          </div>
        </div>
      ))}
    </div>
  );
}
