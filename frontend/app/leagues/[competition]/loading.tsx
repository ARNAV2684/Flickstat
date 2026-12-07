import { HubSkeleton } from "./hub-skeleton";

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
 * The skeleton itself, and why it is themed and shorter than the page, is
 * ./hub-skeleton.tsx -- shared with the home page's fallback (app/page.tsx).
 * It used to be a plain wordmark with no glow, no crest and no switcher, so a
 * switch that waited on the server went themed -> neutral -> themed.
 */
export default function CompetitionHubLoading() {
  return <HubSkeleton />;
}
