import {
  ShowcaseSkeleton,
  SkeletonBar,
  SkeletonCopy,
} from "@/components/fantasy/skeletons/showcase-skeleton";

/**
 * /fantasy/connect while the session is read: the carousel, then the form.
 *
 * IT SHOWS THE LAYOUT FOR SOMEONE WITH NO TEAM LINKED. The fallback is
 * prerendered, so it cannot know which it is, and `/fantasy` only sends people
 * with no team here. Someone coming back to change their team sees the carousel
 * placeholder give way to the form alone.
 *
 * At least a screen tall, so the footer is never in view while it loads.
 *
 * The spacing and copy come from `app/fantasy/connect/page.tsx` and
 * `manager-id-form.tsx`. Change one and change the other.
 */
export function ConnectSkeleton() {
  return (
    <div className="min-h-dvh">
      <div className="mb-12">
        <ShowcaseSkeleton />
      </div>

      <div
        role="status"
        aria-label="Loading the team ID form"
        className="mx-auto max-w-sm"
      >
        <div aria-hidden>
          <div className="mb-7">
            <p className="mb-2 text-eyebrow text-orange-400 dark:text-orange-500/70">
              Fantasy
            </p>
            <div className="flex h-7.5 items-center md:h-9">
              <SkeletonBar className="h-5 w-62 md:h-6 md:w-82" />
            </div>
            <SkeletonCopy className="mt-2 text-body-medium">
              Add your team ID and suggestions get made against the players you
              actually own.
            </SkeletonCopy>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex h-3.5 items-center">
              <SkeletonBar className="h-2 w-20" />
            </div>

            {/* The field, in its real frame. */}
            <div className="flex h-12.5 items-center rounded-lg border border-text-primary/[0.08] bg-text-primary/[0.02] px-3.5">
              <SkeletonBar className="h-3 w-16" />
            </div>

            <SkeletonCopy className="text-body-medium">
              Open your team on the FPL site and look at the address:{" "}
              <span className="text-stat-xs">/entry/1234567/</span> — that
              number. Pasting the whole link works too.
            </SkeletonCopy>
            <SkeletonCopy className="text-body-medium">
              We&rsquo;ll save your FPL manager name and your team&rsquo;s
              history to power your fantasy features. See our Privacy Policy.
            </SkeletonCopy>

            <SkeletonBar className="mt-1 h-11 w-full rounded-lg" />

            <div className="mt-2 flex gap-2.5">
              <SkeletonBar className="mt-0.5 size-4 shrink-0 rounded-full" />
              <SkeletonCopy className="flex-1 text-body-medium">
                Your team ID is public: it&rsquo;s the number in your own FPL
                address. We never ask for your FPL password.{" "}
                <span className="text-label-medium">
                  Where do I find my ID?
                </span>
              </SkeletonCopy>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center gap-3">
            <div className="flex h-5 items-center">
              <SkeletonBar className="h-2.5 w-30" />
            </div>
            <div className="flex h-5 items-center">
              <SkeletonBar className="h-2.5 w-27" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
