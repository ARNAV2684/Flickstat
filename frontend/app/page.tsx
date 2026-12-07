import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCompetitions, type Competition } from "@/lib/queries/competitions";
import { getProfile } from "@/lib/auth/dal";
import { isLeagueId } from "@/lib/constants/leagues";
import { HomeContent } from "./leagues/[competition]/home-content";
import { HubSkeleton } from "./leagues/[competition]/hub-skeleton";

/**
 * Home — the user's league.
 *
 * The World Cup hub held `/` while the tournament was the product, and for a
 * moment this was the leagues INDEX. Neither is right: a grid of two cards is
 * a menu, not a home page, and it made everyone take a second tap to reach the
 * thing they came for.
 *
 * So `/` renders a league hub directly. Which one is the user's choice,
 * collected at onboarding (see app/(auth)/welcome). Signed out, or signed in
 * without a preference, it is the first competition in display order — the
 * Premier League today, and whatever the registry says tomorrow.
 *
 * RENDERED, NOT REDIRECTED
 *
 * The obvious shape is `redirect('/leagues/' + slug)`, and it is worse in two
 * ways: every visitor pays a round trip before seeing anything, and the root
 * URL — the one people type, share and link — would hold no content of its
 * own. Rendering the same component keeps `/` a real page.
 *
 * The cost is that this content also lives at /leagues/premier-league, so the
 * canonical below points there. One page, one canonical URL, and search
 * engines are not asked to choose.
 */
export const metadata: Metadata = {
  title: "FlickStat — Premier League & La Liga Analytics",
  description:
    "Shot maps, xG, heatmaps, Flickstat Grades and match analysis for the Premier League and La Liga.",
  openGraph: {
    title: "FlickStat — Premier League & La Liga Analytics",
    description:
      "Shot maps, xG, heatmaps, Flickstat Grades and match analysis for the Premier League and La Liga.",
    type: "website",
  },
};

/** The competition this visitor's home page should open on. */
async function resolveHomeCompetition(
  competitions: Competition[],
): Promise<Competition | null> {
  const live = competitions.filter((c) => c.has_data);
  if (live.length === 0) return null;

  // getProfile returns null when signed out, which is the common case and not
  // an error — it simply means we have no preference to honour.
  const profile = await getProfile().catch(() => null);
  const chosen = profile?.favourite_competition_id
    ? live.find((c) => c.competition_id === profile.favourite_competition_id)
    : null;

  // A preference pointing at a competition that no longer has data falls back
  // rather than rendering an empty hub.
  return chosen ?? live[0];
}

/**
 * LOADING: THE HUB SKELETON, NOT A SPINNER.
 *
 * Which league to show depends on the visitor's profile, which reads cookies
 * and calls Supabase Auth, so everything inside the boundary is request-time.
 * The fallback is the prerendered shell, and it used to be a centred spinner:
 * a cold load went spinner -> hub skeleton -> page, because the hub's own
 * per-section skeletons only appear once HomeContent renders.
 *
 * The fallback is now the same skeleton the competition hub's loading screen
 * shows. The registry comes from the cached getCompetitions(), so it is in the
 * shell; the league is the signed-out default (first with data). A signed-in
 * visitor whose favourite is another league sees that league's colours once
 * the page arrives.
 */
export default async function Home() {
  const competitions = await getCompetitions();
  const defaultSlug = competitions.find((c) => c.has_data)?.slug;
  const defaultLeague =
    defaultSlug && isLeagueId(defaultSlug) ? defaultSlug : undefined;

  return (
    <Suspense
      fallback={
        <HubSkeleton league={defaultLeague} competitions={competitions} />
      }
    >
      <HomeForViewer competitions={competitions} />
    </Suspense>
  );
}

async function HomeForViewer({
  competitions,
}: {
  competitions: Competition[];
}) {
  const competition = await resolveHomeCompetition(competitions);
  if (!competition) notFound();

  return <HomeContent competition={competition} competitions={competitions} />;
}
