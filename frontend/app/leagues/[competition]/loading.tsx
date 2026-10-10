import { HubLoadingScope } from "@/lib/home/hub-route";
import { HubThemeScope } from "@/components/home/hub-backdrop";
import { HubHero } from "@/components/home/hub-hero";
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
 * lib/home/hub-chrome.tsx does a `router.push("/leagues/<id>")`, and without
 * a loading.tsx Next has nothing to show during a client-side navigation, so
 * the OLD league's page sits frozen on screen until the new RSC payload lands
 * — the page looks stuck on the league you just left. With this file the
 * transition paints immediately and the shell is correct from frame one.
 *
 * The `<Suspense>` boundaries inside home-content.tsx do NOT cover this case.
 * They start streaming only once the server has begun rendering the new route;
 * this covers the gap before that.
 *
 * THE HERO IS THE PAGE'S OWN (components/home/hub-hero.tsx), themed for the
 * league being switched TO — HubLoadingScope reads the root's optimistic
 * selection, or the URL's slug on a cold load. It used to be a plain wordmark
 * with no glow, no crest and no switcher, so a switch that waited on the
 * server went themed -> neutral -> themed. The switcher here is a `preview`:
 * same cards, but it neither drives nor pairs with the docked header chip.
 * No facts line — there are no numbers yet, and the page's facts fade in when
 * they land.
 *
 * DELIBERATELY SHORTER THAN THE PAGE.
 *
 * Only the sections above the fold get skeletons. Rendering all ten would
 * reserve ~4000px of pulsing grey for a transition that usually resolves in
 * well under a second, which reads as a broken page rather than a loading one
 * — and the page's own per-section boundaries take over the moment render
 * begins, so the lower sections are covered anyway. A keep-position switch
 * from mid-page restores the reader's section once the page itself registers
 * (lib/home/hub-chrome.tsx), so the short skeleton costs them nothing.
 */
export default function CompetitionHubLoading() {
  return (
    <HubLoadingScope>
      <HubThemeScope
        themed
        className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 pb-5 md:pb-8"
      >
        <HubHero themed preview />

        <div className="space-y-8 md:space-y-10">
          <WeeklyPerformersSkeleton />
          <FixturesSkeleton />
          <TableSkeleton />
          <div className="space-y-8">
            <GoldenBootSkeleton />
            <XgSplitsSkeleton />
          </div>
        </div>
      </HubThemeScope>
    </HubLoadingScope>
  );
}
