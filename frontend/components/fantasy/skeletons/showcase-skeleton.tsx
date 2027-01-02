import type { ReactNode } from "react";
import { FplPitch, rowBottomPct } from "@/components/fantasy/fpl-pitch";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * The /fantasy carousel, empty: `ShowcaseCarousel` resting on its first slide.
 *
 * The boxes, gaps and breakpoints are copied from `showcase-carousel.tsx`, and
 * the copy below from `fantasy-showcase.tsx`, so that nothing moves when the
 * real one replaces it. Change one and change the other.
 */

/** Stronger than the primitive's 6%, which is hard to see on the light page. */
const BAR = "bg-text-primary/[0.12] motion-reduce:animate-none";

export function SkeletonBar({ className }: { className?: string }) {
  return <Skeleton className={cn(BAR, className)} />;
}

/**
 * A paragraph as bars.
 *
 * The real copy is there but invisible, so it wraps exactly where the real
 * paragraph will and the height is right at every width. The bars are stacked
 * from the last line up, and the ones it has no room for are clipped.
 */
export function SkeletonCopy({
  className,
  children,
}: {
  /** The paragraph's typography preset and its spacing. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("relative", className)}>
      <span className="invisible">{children}</span>
      <div className="absolute inset-0 flex flex-col-reverse overflow-hidden">
        {[0, 1, 2, 3, 4, 5].map((line) => (
          // Inline, so the bars follow the paragraph's own text alignment.
          <div key={line} className="h-[1lh] shrink-0">
            <SkeletonBar
              className={cn(
                "inline-block h-2.5 align-middle",
                line === 0 ? "w-3/5" : "w-full",
              )}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The first slide's blurb, which is what the reader sees arrive. */
const FIRST_BLURB =
  "Connect your team once and see all fifteen laid out with their next three fixtures: who plays, who sits and who has the kind run.";

/** The longest blurb of the three. The tallest slide sets the carousel's height. */
const LONGEST_BLURB =
  "Tap anyone in your squad for the full read: availability, returns, price and ownership trends, the run ahead, and the numbers that matter for his position.";

/** Where each row's players stand, keeper first, in % of the pitch's width. */
const ROWS = [[50], [19, 39.7, 60.3, 81], [19, 39.7, 60.3, 81], [33.3, 66.7]];

/** One player: a head over a name plate, sized by the pitch like the real card. */
function PlayerShape() {
  return (
    <div className="flex flex-col items-center gap-[1cqw]">
      <Skeleton className="size-[8.5cqw] rounded-full bg-greys-50/60 motion-reduce:animate-none dark:bg-greys-50/20" />
      <Skeleton className="h-[9.5cqw] w-full bg-greys-50/80 motion-reduce:animate-none dark:bg-greys-50/20" />
    </div>
  );
}

export function ShowcaseSkeleton() {
  return (
    <div role="status" aria-label="Loading a preview of the fantasy tools">
      <div aria-hidden>
        <div className="grid grid-cols-1 overflow-hidden px-0.5 *:col-start-1 *:row-start-1">
          {/* Below md the text sits above the frame, so the longest blurb sets
              the height: this holds it, with the eyebrow and title above it and
              the frame below as padding. */}
          <div className="invisible pt-14 pb-110 text-center md:hidden">
            <p className="mx-auto max-w-md text-body-medium">{LONGEST_BLURB}</p>
          </div>

          <div className="grid items-center gap-5 self-start md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-8">
            <div className="text-center md:text-left">
              <div className="mb-2 flex h-3.5 items-center justify-center md:justify-start">
                <SkeletonBar className="h-2 w-16" />
              </div>
              <div className="flex h-6.5 items-center justify-center md:h-7.5 md:justify-start">
                <SkeletonBar className="h-4.5 w-56 md:h-5 md:w-66" />
              </div>
              <SkeletonCopy className="mx-auto mt-2 max-w-md text-body-medium md:mx-0">
                {FIRST_BLURB}
              </SkeletonCopy>
            </div>

            <div className="relative h-[420px] overflow-hidden rounded-[16px] border border-text-primary/[0.06] bg-bg-primary p-3 shadow-[0_12px_40px_-12px] shadow-greys-950/60 md:h-[460px] dark:bg-greys-900">
              <div className="mx-auto w-full max-w-[222px] md:max-w-[244px]">
                <FplPitch
                  bench={
                    <div className="flex h-full items-end justify-around px-[1.5%] pb-[1.8%]">
                      {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="w-[19.5%]">
                          <PlayerShape />
                        </div>
                      ))}
                    </div>
                  }
                >
                  {ROWS.map((centres, row) =>
                    centres.map((x) => (
                      <div
                        key={`${row}-${x}`}
                        className="absolute w-[19.5%] -translate-x-1/2"
                        style={{ left: `${x}%`, bottom: `${rowBottomPct(row)}%` }}
                      >
                        <PlayerShape />
                      </div>
                    )),
                  )}
                </FplPitch>
              </div>
            </div>
          </div>
        </div>

        {/* The controls: previous, three dots, next, each in its 44px target.
            No pause button, because the carousel adds its own after mounting. */}
        <div className="mt-5 flex items-center justify-center gap-2">
          <div className="flex size-11 items-center justify-center">
            <SkeletonBar className="size-4 rounded-full" />
          </div>
          <div className="flex items-center">
            {["w-6", "w-1.5", "w-1.5"].map((width, i) => (
              <div key={i} className="flex size-11 items-center justify-center">
                <SkeletonBar
                  className={cn("h-1.5 rounded-full bg-text-primary/25", width)}
                />
              </div>
            ))}
          </div>
          <div className="flex size-11 items-center justify-center">
            <SkeletonBar className="size-4 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
