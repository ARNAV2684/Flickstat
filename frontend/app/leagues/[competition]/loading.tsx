import {
  WeeklyPerformersSkeleton,
  FixturesSkeleton,
  TableSkeleton,
  GoldenBootSkeleton,
  XgSplitsSkeleton,
} from "./skeletons";

/**
 * Route-level loading UI for the competition hub.
 *
 * This is the file that fixes the league-switch delay. `setLeague` in
 * lib/home/league-scope.tsx does a `router.push("/leagues/<id>")`, and without
 * a loading.tsx Next has nothing to show during a client-side navigation, so
 * the OLD league's page sits frozen on screen until the new RSC payload lands
 * — the page looks stuck on the league you just left. With this file the
 * transition paints immediately and the shell is correct from frame one.
 *
 * The `<Suspense>` boundaries inside home-content.tsx do NOT cover this case.
 * They start streaming only once the server has begun rendering the new route;
 * this covers the gap before that.
 *
 * DELIBERATELY SHORTER THAN THE PAGE.
 *
 * Only the sections above the fold get skeletons. Rendering all ten would
 * reserve ~4000px of pulsing grey for a transition that usually resolves in
 * well under a second, which reads as a broken page rather than a loading one
 * — and the page's own per-section boundaries take over the moment render
 * begins, so the lower sections are covered anyway.
 */
export default function CompetitionHubLoading() {
  return (
    <div className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-5 md:py-8">
      {/* Hero is static page furniture — real text, not a grey bar. It is
          identical on every league, so faking it would be a downgrade. */}
      <div className="text-center mb-6 md:mb-10">
        <h1 className="text-[22px] md:text-[28px] font-black tracking-tight mb-0.5">
          <span className="text-accent">flick</span>
          <span className="text-text-primary/90">stat</span>
        </h1>
        <p className="text-[12px] md:text-[13px] text-text-primary/30 font-medium">
          Stats that hit different.
        </p>
      </div>

      <div className="space-y-8 md:space-y-10">
        <WeeklyPerformersSkeleton />
        <FixturesSkeleton />
        <TableSkeleton />
        <div className="space-y-8">
          <GoldenBootSkeleton />
          <XgSplitsSkeleton />
        </div>
      </div>
    </div>
  );
}
