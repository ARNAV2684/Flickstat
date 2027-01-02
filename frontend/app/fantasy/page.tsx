import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/auth/dal";
import { FantasyShowcase } from "@/components/fantasy/showcase/fantasy-showcase";
import { ShowcaseSkeleton } from "@/components/fantasy/skeletons/showcase-skeleton";

/**
 * Fantasy — a signpost for signed-in users, the pitch for everyone else.
 *
 * A SIGNED-IN USER NORMALLY NEVER REACHES THIS PAGE. Tapping Fantasy in the nav
 * should land on the thing they came for, not on a page about the thing:
 *
 *   linked FPL team  →  /fantasy/team
 *   no linked team   →  /fantasy/connect
 *
 * `proxy.ts` makes that redirect, before anything here renders.
 * `SignedInRedirect` below repeats it for the one case the proxy lets through,
 * a failed profile read.
 *
 * SIGNED-OUT USERS STILL GET THE PITCH, and that is deliberate rather than an
 * oversight in the redirect. `proxy.ts` documents why `/fantasy` is the one
 * route in this area left ungated: it is what convinces someone to make an
 * account, and bouncing a first-time visitor straight into a login wall would
 * throw that away. A signed-out user has no profile row to read a manager id
 * from, so there is nothing to route on anyway.
 *
 * THE PITCH IS STATIC, SO IT IS IN THE FIRST BYTES OF THE RESPONSE. Nothing in
 * the page body may read the session: the whole page used to wait on that read
 * behind an empty fallback, and all anyone saw meanwhile was the footer. The
 * read now sits alone in its own `<Suspense>`, which `cacheComponents` requires
 * of any uncached read, and it holds up nothing.
 *
 * THE PITCH IS A CAROUSEL OF THE REAL THING. A squad on the pitch, a
 * head-to-head and a player dossier, rendered from live data by the same
 * components a signed-in manager gets — see `FantasyShowcase`. It replaced an
 * "in progress" placeholder once the tools behind the gate were built.
 *
 * NO GAME BRAND NAME ON THIS PAGE, by decision: the copy describes what the
 * tools do, never whose fantasy game they serve.
 *
 * noindex because there is nothing here worth ranking, and an indexed empty
 * page is worse than no page. Link previews ignore that, so the share copy
 * below still matters: it is what a shared /fantasy link shows. Its picture is
 * opengraph-image.png in this folder, drawn from docs/design/share-cards.
 */
const TITLE = "Fantasy football, decided by data";
const DESCRIPTION =
  "See your whole squad on the pitch, compare any two players, and check form, fixtures, price and xG before the deadline.";

export const metadata: Metadata = {
  title: `${TITLE} | FlickStat`,
  description: DESCRIPTION,
  robots: { index: false },
  openGraph: {
    title: `${TITLE} — FlickStat`,
    description: DESCRIPTION,
    type: "website",
    url: "/fantasy",
    siteName: "FlickStat",
  },
};

/**
 * The backstop behind the redirect in `proxy.ts`. Renders nothing.
 *
 * A signed-in user who gets this far sees the pitch until the read lands. That
 * is the accepted cost of a rare path: hiding the pitch until the session is
 * known is what used to leave the page blank for everyone.
 *
 * `redirect()` THROWS, so it must not be wrapped in a try/catch —
 * `NEXT_REDIRECT` would be swallowed as an error and the user would silently
 * stay on the wrong page. There is no catch here, and there should not be one.
 */
async function SignedInRedirect() {
  const user = await getUser();
  if (!user) return null;

  const profile = await getProfile();
  redirect(profile?.fpl_manager_id ? "/fantasy/team" : "/fantasy/connect");
}

export default function FantasyPage() {
  return (
    <main className="mx-auto max-w-lg px-4 py-14 md:max-w-5xl md:px-8">
      <Suspense fallback={null}>
        <SignedInRedirect />
      </Suspense>

      <div className="text-center">
        <p className="mb-3 text-eyebrow text-orange-300 dark:text-orange-500/80">
          Fantasy
        </p>
        <h1 className="mb-3 text-h1 text-text-primary/90">
          Fantasy, decided by data
        </h1>
        <p className="mx-auto max-w-xl text-body-large text-text-primary/50">
          Your squad, the players you are weighing up and the fixtures ahead,
          read through the same xG, shot maps and Flickstat Grades behind the
          rest of the site. Suggestions, never predictions.
        </p>

        <div className="mt-7">
          <ConnectCta />
        </div>
        <Link
          href="/fantasy/fpl-price-changes"
          className="mt-4 inline-block text-body-medium text-text-primary/65 underline underline-offset-2 transition-colors hover:text-orange-500"
        >
          See tonight&apos;s price changes
        </Link>
      </div>

      {/* Its own boundary: the headline and the button paint immediately, and
          the carousel streams in beneath them. The skeleton copies the
          carousel's boxes so the page does not jump when it lands. */}
      <div className="mt-12">
        <Suspense fallback={<ShowcaseSkeleton />}>
          <FantasyShowcase />
        </Suspense>
      </div>

      <div className="mt-12 text-center">
        <ConnectCta />
      </div>

      <div className="mt-8 text-center">
        <Link
          href="/"
          className="inline-block rounded-lg border border-text-primary/[0.08] px-4 py-2 text-label-medium text-text-primary/50 transition-colors hover:border-text-primary/[0.14] hover:text-text-primary/80"
        >
          Back to the leagues
        </Link>
      </div>
    </main>
  );
}

function ConnectCta() {
  return (
    <div className="flex flex-col items-center gap-2">
      <Link
        href="/fantasy/connect"
        className="inline-block rounded-lg bg-text-primary px-6 py-3 text-label-medium text-bg-primary transition hover:bg-text-primary/90"
      >
        Connect your team
      </Link>
      <p className="text-body-small text-text-primary/40">
        Takes a sign-in and your team ID.{" "}
        <Link
          href="/fantasy/fpl-team-id"
          className="text-text-primary/65 underline underline-offset-2 transition-colors hover:text-orange-500"
        >
          Where do I find it?
        </Link>
      </p>
    </div>
  );
}
