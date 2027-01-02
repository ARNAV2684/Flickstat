import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/auth/dal";
import { getLiveCompetitions } from "@/lib/queries/competitions";
import { getPickableTeams } from "@/lib/queries/favourites";
import { FavouritesForm } from "@/components/auth/favourites-form";
import logoDark from "@/public/logo.png";
import logoLight from "@/public/logo-light.png";

/**
 * Onboarding.
 *
 * This used to ask for a username. That was for the World Cup prediction game,
 * where a name had to sit on a leaderboard next to other people's. Club
 * football has no such surface, so it was asking every new user to invent an
 * identifier nothing would ever display.
 *
 * It asks for a favourite league instead — which the home page opens on — and
 * a club, which the account page follows. Both earn a screen; a username no
 * longer did.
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

  const [competitions, teams] = await Promise.all([
    getLiveCompetitions(),
    getPickableTeams(),
  ]);

  return (
    <>
      <div className="mb-7 text-center">
        <Link
          href="/"
          aria-label="FlickStat home"
          className="mb-6 inline-flex items-center justify-center"
        >
          {/* Same theme swap as the header: the cream panel in logo.png
              disappears on a light page. */}
          <Image src={logoDark} alt="FlickStat" width={56} height={56} priority className="hidden dark:block" />
          <Image src={logoLight} alt="FlickStat" width={56} height={56} priority className="block dark:hidden" />
        </Link>
        <h1 className="text-title-large text-text-primary">
          Make it yours
        </h1>
        <p className="mt-1.5 text-body-medium text-text-primary/45">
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
