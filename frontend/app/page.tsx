import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCompetitions, type Competition } from "@/lib/queries/competitions";
import { getProfile } from "@/lib/auth/dal";
import { HomeContent } from "./leagues/[competition]/home-content";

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

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-24">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-text-primary/10 border-t-text-primary/40" />
        </div>
      }
    >
      <HomeForViewer />
    </Suspense>
  );
}

async function HomeForViewer() {
  const competitions = await getCompetitions();
  const competition = await resolveHomeCompetition(competitions);
  if (!competition) notFound();

  return <HomeContent competition={competition} competitions={competitions} />;
}
