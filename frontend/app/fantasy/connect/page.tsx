import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ManagerIdForm } from "@/components/fantasy/manager-id-form";
import { FantasyShowcase } from "@/components/fantasy/showcase/fantasy-showcase";
import { ConnectSkeleton } from "@/components/fantasy/skeletons/connect-skeleton";
import { ShowcaseSkeleton } from "@/components/fantasy/skeletons/showcase-skeleton";
import { getProfile, getUser } from "@/lib/auth/dal";

/**
 * Connect an FPL team.
 *
 * Sign-in is enforced twice on purpose. `proxy.ts` redirects here-bound
 * requests from signed-out users straight to /login, so nobody sees a form they
 * cannot submit; this page checks again because middleware is a routing
 * convenience, not a security boundary (and the Server Action behind the form
 * is its own entry point, so it checks a third time).
 *
 * noindex: nothing to rank, and an indexed page that redirects to /login is
 * worse than no page.
 */
export const metadata: Metadata = {
  title: "Connect your FPL team | FlickStat",
  robots: { index: false },
};

/**
 * `?from=price-changes` means someone followed "Link your team" from the
 * price-changes page and should land back there. Matched against this one
 * value, never used as a path, so the query cannot redirect anywhere else.
 */
type SearchParams = Promise<{ from?: string }>;

const PRICE_CHANGES_SQUAD = "/fantasy/fpl-price-changes?view=squad";

export default function ConnectPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto max-w-sm px-5 py-16 md:max-w-5xl md:px-8">
      <Suspense fallback={<ConnectSkeleton />}>
        <ConnectContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ConnectContent({ searchParams }: { searchParams: SearchParams }) {
  const fromPrices = (await searchParams).from === "price-changes";

  const user = await getUser();
  if (!user) {
    const back = `/fantasy/connect${fromPrices ? "?from=price-changes" : ""}`;
    redirect(`/login?next=${encodeURIComponent(back)}`);
  }

  const profile = await getProfile();

  const linked = Boolean(profile?.fpl_manager_id);

  // Signed out when they clicked, and it turns out they already have a team:
  // there is nothing to do here.
  if (linked && fromPrices) redirect(PRICE_CHANGES_SQUAD);

  return (
    <>
      {/* A signed-in user with no team yet has not seen what the team ID
          unlocks — the carousel shows them, above the form that unlocks it.
          Someone coming back to CHANGE their team already knows, and gets the
          form alone, exactly as before. */}
      {!linked && (
        <div className="mb-12">
          <Suspense fallback={<ShowcaseSkeleton />}>
            <FantasyShowcase />
          </Suspense>
        </div>
      )}

      <div className="mx-auto max-w-sm">
        <div className="mb-7">
          <p className="mb-2 text-eyebrow text-orange-400 dark:text-orange-500/70">
            Fantasy
          </p>
          <h1 className="text-h1 text-text-primary/90">
            {profile?.fpl_manager_id
              ? "Your FPL team"
              : "Connect your FPL team"}
          </h1>
          <p className="mt-2 text-body-medium text-text-primary/45">
            {profile?.fpl_manager_id
              ? "Change the team your suggestions are built against, or disconnect it."
              : "Add your team ID and suggestions get made against the players you actually own."}
          </p>
        </div>

        <ManagerIdForm
          current={profile?.fpl_manager_id ?? null}
          returnTo={fromPrices ? PRICE_CHANGES_SQUAD : undefined}
        />

        <div className="mt-8 flex flex-col items-center gap-3">
          {/* A signed-in user with no team never sees /fantasy, so this is
              their way in. */}
          <Link
            href="/fantasy/fpl-price-changes"
            className="text-body-medium text-text-primary/65 underline underline-offset-2 transition-colors hover:text-orange-500"
          >
            See price changes
          </Link>
          <Link
            href="/fantasy"
            className="text-body-medium text-text-primary/40 transition-colors hover:text-text-primary/70"
          >
            Back to Fantasy
          </Link>
        </div>
      </div>
    </>
  );
}
