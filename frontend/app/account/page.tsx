import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountSettings } from "@/components/account/account-settings";
import { ApiKeyCard } from "@/components/account/api-key-card";
import { ClubCard } from "@/components/account/club-card";
import { FavouritesEditor } from "@/components/account/favourites-editor";
import { FplJourneySection } from "@/components/account/fpl-journey-section";
import {
  FplConnectPrompt,
  FplSeasonSection,
} from "@/components/account/fpl-season-section";
import { PredictionsSection } from "@/components/account/predictions-section";
import { ProfileHeader } from "@/components/account/profile-header";
import { Skeleton, SkeletonCard } from "@/components/ui/skeleton";
import { getProfile, getUser } from "@/lib/auth/dal";
import { getLiveCompetitions } from "@/lib/queries/competitions";
import { getFavouriteClub, getPickableTeams } from "@/lib/queries/favourites";
import { getLiveKeyInfo } from "@/lib/viz/keys";

export const metadata: Metadata = {
  title: "Your profile · FlickStat",
  robots: { index: false },
};

// The prediction game is switched off on this page for now: the rank badge, the
// Tactical CV, "Your predictions" and the leaderboard link. Set to true to bring
// them back.
const SHOW_PREDICTIONS: boolean = false;

export default function AccountPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <Suspense fallback={<AccountSkeleton />}>
        <AccountContent />
      </Suspense>
    </main>
  );
}

async function AccountContent() {
  const user = await getUser();
  if (!user) redirect("/login?next=/account");

  const [profile, competitions, teams, apiKey] = await Promise.all([
    getProfile(),
    getLiveCompetitions(),
    getPickableTeams(),
    getLiveKeyInfo(user.id),
  ]);

  const competitionId = profile?.favourite_competition_id ?? null;
  const teamId = profile?.favourite_team_id ?? null;
  const managerId = profile?.fpl_manager_id ?? null;
  const league =
    competitions.find((c) => c.competition_id === competitionId) ?? null;
  const club = teamId ? await getFavouriteClub(teamId, league) : null;

  return (
    // The league scope gives everything inside the user's league colour.
    <div className={league ? `league-${league.slug}` : undefined}>
      <ProfileHeader
        name={profile?.display_name ?? profile?.username ?? "You"}
        username={profile?.username ?? null}
        email={user.email ?? null}
        avatarUrl={profile?.avatar_url ?? null}
        leagueName={league?.name ?? null}
        club={club}
      />

      {/* On a phone: club, FPL, settings. On a desktop the FPL column takes the
          left and the other two stack beside it; `auto 1fr` keeps them together
          at the top however tall that column gets. */}
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr]">
        <section aria-labelledby="club" className="lg:col-start-2">
          <h2 id="club" className="mb-3 text-title-small text-text-primary">
            Your club
          </h2>
          {club ? (
            <ClubCard club={club} leagueName={league?.name ?? null} />
          ) : (
            <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-4">
              <FavouritesEditor
                competitions={competitions}
                teams={teams}
                competitionId={competitionId}
                teamId={teamId}
                action="Pick a club"
              >
                <p className="text-body-medium text-text-primary/75">
                  See your club&apos;s position, form and next match here.
                </p>
              </FavouritesEditor>
            </div>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-8 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {managerId ? (
            // Their own boundary: they may have to wait for FPL. One for both,
            // because they wait for the same request.
            <Suspense fallback={<SectionSkeleton className="h-96" />}>
              <FplSeasonSection managerId={managerId} />
              <FplJourneySection managerId={managerId} />
            </Suspense>
          ) : (
            <FplConnectPrompt />
          )}
          {SHOW_PREDICTIONS && (
            <Suspense fallback={<SectionSkeleton className="h-48" />}>
              <PredictionsSection userId={user.id} />
            </Suspense>
          )}
        </div>

        <div className="lg:col-start-2">
          <AccountSettings
            competitions={competitions}
            teams={teams}
            competitionId={competitionId}
            teamId={teamId}
            leagueName={league?.name ?? null}
            clubName={club?.name ?? null}
            username={profile?.username ?? null}
            hasFplTeam={managerId !== null}
          />
          <div className="mt-8">
            <ApiKeyCard prefix={apiKey?.prefix ?? null} createdAt={apiKey?.createdAt ?? null} />
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionSkeleton({ className }: { className: string }) {
  return (
    <div role="status" aria-label="Loading">
      <Skeleton className="mb-3 h-6 w-32" />
      <SkeletonCard className={className} />
    </div>
  );
}

function AccountSkeleton() {
  return (
    <>
      <SkeletonCard className="flex items-center gap-4 p-5 sm:gap-6 sm:p-7">
        <Skeleton className="size-18 rounded-full" />
        <div className="flex-1">
          <Skeleton className="h-7 w-48 max-w-full" />
          <Skeleton className="mt-3 h-4 w-32" />
        </div>
      </SkeletonCard>
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <SectionSkeleton className="h-96" />
        <SectionSkeleton className="h-64" />
      </div>
    </>
  );
}
