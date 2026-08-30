import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/auth/dal";
import { getCompetitions } from "@/lib/queries/competitions";
import { supabase } from "@/lib/supabase/client";
import {
  FavouritesForm,
  type OnboardingTeam,
} from "@/components/auth/favourites-form";

/**
 * Onboarding.
 *
 * This used to ask for a username. That was for the World Cup prediction game,
 * where a name had to sit on a leaderboard next to other people's. Club
 * football has no such surface, so it was asking every new user to invent an
 * identifier nothing would ever display.
 *
 * It asks for a favourite league instead — which the home page opens on — and
 * a club, which nothing reads yet. Both earn a screen; a username no longer
 * did.
 */
export const metadata: Metadata = {
  title: "Pick your league · FlickStat",
  robots: { index: false },
};

export default function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <Suspense fallback={<div className="h-64" />}>
          <WelcomeContent searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function WelcomeContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getUser();
  if (!user) redirect("/login");

  const { next } = await searchParams;
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const profile = await getProfile();
  // Already chosen → nothing to do. Onboarding is a one-time gate, not a
  // settings screen; changing it later belongs on the account page.
  if (profile?.favourite_competition_id) redirect(safeNext);

  const competitions = (await getCompetitions()).filter((c) => c.has_data);

  // Clubs for every live competition, fetched once and filtered in the form.
  // One request for ~40 rows beats a round trip per league.
  const { data: teamRows } = await supabase
    .from("team_competition_seasons")
    .select(
      "lens_team_id, teams!inner(name, badge_url), seasons!inner(start_year, competition_id)",
    )
    .eq("seasons.start_year", 2026);

  const teams: OnboardingTeam[] = (teamRows ?? []).flatMap((row) => {
    const team = row.teams as unknown as {
      name: string;
      badge_url: string | null;
    } | null;
    const season = row.seasons as unknown as { competition_id: string } | null;
    if (!team || !season) return [];
    return [
      {
        lens_team_id: row.lens_team_id as string,
        name: team.name,
        badge_url: team.badge_url,
        competition_id: season.competition_id,
      },
    ];
  });

  return (
    <>
      <div className="mb-7 text-center">
        <Link
          href="/"
          aria-label="FlickStat home"
          className="mb-6 inline-flex items-center justify-center"
        >
          <Image src="/logo.png" alt="FlickStat" width={56} height={56} priority />
        </Link>
        <h1 className="text-[22px] font-semibold text-text-primary">
          Make it yours
        </h1>
        <p className="mt-1.5 text-[13px] text-text-primary/45">
          We&apos;ll open FlickStat on your league every time.
        </p>
      </div>

      <FavouritesForm
        competitions={competitions}
        teams={teams}
        next={safeNext}
      />
    </>
  );
}
