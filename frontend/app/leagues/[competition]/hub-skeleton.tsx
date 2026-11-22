import type { LeagueId } from "@/lib/constants/leagues";
import type { Competition } from "@/lib/queries/competitions";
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
 * The league hub before its data: the page's own themed hero over
 * section-shaped skeletons.
 *
 * Rendered by the competition hub's loading screen (./loading.tsx) and by the
 * home page's fallback (app/page.tsx), which waits on the visitor's profile to
 * pick their league. Both used to differ: `/` showed a centred spinner and
 * only then the skeletons, so a cold load went spinner -> skeleton -> page.
 *
 * THE HERO IS THE PAGE'S OWN (components/home/hub-hero.tsx), themed for the
 * league HubLoadingScope resolves -- the root's optimistic selection, the
 * URL's slug, or the `league` the server passes when the URL names none. The
 * switcher is a `preview`: same cards, but it neither drives nor pairs with
 * the docked header chip. No facts line -- there are no numbers yet, and the
 * page's facts fade in when they land.
 *
 * `competitions` is the server's league registry, for a cold load where the
 * root has none yet; without it the preview switcher renders nothing and the
 * hero jumps when the page arrives.
 *
 * DELIBERATELY SHORTER THAN THE PAGE.
 *
 * Only the sections above the fold get skeletons. Rendering all ten would
 * reserve ~4000px of pulsing grey for a transition that usually resolves in
 * well under a second, which reads as a broken page rather than a loading one
 * -- and the page's own per-section boundaries take over the moment render
 * begins, so the lower sections are covered anyway. A keep-position switch
 * from mid-page restores the reader's section once the page itself registers
 * (lib/home/hub-chrome.tsx), so the short skeleton costs them nothing.
 */
export function HubSkeleton({
  league,
  competitions,
}: {
  league?: LeagueId;
  competitions?: Competition[];
}) {
  return (
    <HubLoadingScope league={league} competitions={competitions}>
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
