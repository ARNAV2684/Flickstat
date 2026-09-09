import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/auth/dal";

/**
 * Fantasy — a signpost for signed-in users, the pitch for everyone else.
 *
 * FOR A SIGNED-IN USER THIS PAGE IS NEVER SEEN. Tapping Fantasy in the nav
 * should land on the thing they came for, not on a page about the thing:
 *
 *   linked FPL team  →  /fantasy/team
 *   no linked team   →  /fantasy/connect
 *
 * SIGNED-OUT USERS STILL GET THE PITCH, and that is deliberate rather than an
 * oversight in the redirect. `proxy.ts` documents why `/fantasy` is the one
 * route in this area left ungated: it is what convinces someone to make an
 * account, and bouncing a first-time visitor straight into a login wall would
 * throw that away. A signed-out user has no profile row to read a manager id
 * from, so there is nothing to route on anyway.
 *
 * THE WHOLE PAGE SITS INSIDE ONE `<Suspense>`, WHICH IS A `cacheComponents`
 * REQUIREMENT AND NOT A STYLE CHOICE. The session and profile are uncached
 * reads; touching them in the page body makes the whole route block and fails
 * the build with "Uncached data was accessed outside of <Suspense>". Wrapping
 * only the CTA — which is what this page used to do — is not enough once the
 * REDIRECT depends on that read, because the decision has to be made before
 * any of the copy is worth showing. Hence one boundary around everything, with
 * a fallback that commits to no content.
 *
 * Deliberately says nothing about WHEN. Every dated promise on the old leagues
 * index ("Coming Q3 2026", "Researching") was a guess that quietly went stale,
 * and this page would age the same way. It says what it will do and that it is
 * being built; that is all we can stand behind.
 *
 * noindex because there is nothing here worth ranking, and an indexed empty
 * page is worse than no page.
 */
export const metadata: Metadata = {
  title: "Fantasy | FlickStat",
  description:
    "Fantasy tools for the Premier League — squad suggestions built on the same data behind the rest of FlickStat.",
  robots: { index: false },
};

const PLANNED = [
  {
    title: "Suggestions, not predictions",
    body: "Where the numbers disagree with the crowd — a defender whose underlying volume says more than his price does.",
  },
  {
    title: "Every route to points",
    body: "A full-back scores differently from a centre-back: assists, clean sheets and defensive contributions are not one profile.",
  },
  {
    title: "Your own squad",
    body: "Bring your team in and get suggestions against the players you actually own, not a generic top ten.",
  },
];

export default function FantasyPage() {
  return (
    <Suspense fallback={<PitchFallback />}>
      <FantasyGate />
    </Suspense>
  );
}

/**
 * Reserves the page while the session is read.
 *
 * COMMITS TO NO CONTENT ON PURPOSE. A signed-in user is about to be redirected
 * away, so anything rendered here is something they see and then lose — and
 * "Fantasy is being built" flashing at a user who has a squad linked is worse
 * than a blank moment. It keeps only the outer spacing, so a signed-out user
 * gets no layout jump when the pitch resolves into the same box.
 */
function PitchFallback() {
  return <main className="mx-auto max-w-lg px-4 py-16 md:max-w-2xl md:px-8" />;
}

/**
 * Routes a signed-in user to where they actually wanted to go.
 *
 * `redirect()` THROWS, so nothing below it runs and the pitch never renders
 * for a signed-in user. That also means it must not be wrapped in a try/catch
 * — `NEXT_REDIRECT` would be swallowed as an error and the user would silently
 * land on the wrong page. There is no catch here, and there should not be one.
 */
async function FantasyGate() {
  const user = await getUser();

  if (user) {
    const profile = await getProfile();
    redirect(profile?.fpl_manager_id ? "/fantasy/team" : "/fantasy/connect");
  }

  return <FantasyPitch />;
}

/** The signed-out pitch. Never reached by a signed-in user — see FantasyGate. */
function FantasyPitch() {
  return (
    <main className="mx-auto max-w-lg px-4 py-16 md:max-w-2xl md:px-8">
      <div className="text-center">
        <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-[2.5px] text-accent/70">
          In progress
        </p>
        <h1 className="mb-3 text-[26px] font-black tracking-tight text-text-primary/90 md:text-[32px]">
          Fantasy is being built
        </h1>
        <p className="mx-auto max-w-md text-[14px] leading-relaxed text-text-primary/45">
          Premier League fantasy tools, built on the same shot maps, xG and
          Flickstat Grades behind the rest of the site. It is not ready yet, and
          we would rather ship it right than early.
        </p>

        <div className="mt-7">
          <ConnectCta />
        </div>
      </div>

      <ul className="mt-10 space-y-3">
        {PLANNED.map((item) => (
          <li
            key={item.title}
            className="rounded-xl border border-text-primary/[0.06] bg-text-primary/[0.015] p-4"
          >
            <h2 className="mb-1 text-[13px] font-bold text-text-primary/80">
              {item.title}
            </h2>
            <p className="text-[13px] leading-relaxed text-text-primary/40">
              {item.body}
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-10 text-center">
        <Link
          href="/"
          className="inline-block rounded-lg border border-text-primary/[0.08] px-4 py-2 text-[13px] font-semibold text-text-primary/50 transition-colors hover:border-text-primary/[0.14] hover:text-text-primary/80"
        >
          Back to the leagues
        </Link>
      </div>
    </main>
  );
}

/**
 * The CTA into the connect flow. ONE STATE NOW, WHERE THERE USED TO BE THREE.
 *
 * The "Change your team" and "Connected · ID …" variants are gone because they
 * were only ever shown to a signed-in user, and a signed-in user no longer
 * reaches this page — `FantasyGate` redirects them first. Leaving the branches
 * in would have been dead code that reads like live behaviour, which is the
 * kind of thing someone later trusts and debugs against. Changing a linked
 * team is still reachable: /fantasy/connect renders the current id and takes a
 * new one.
 *
 * It points at /fantasy/connect rather than /login — the middleware bounces
 * the user to /login with `next` set, so they land back on the form after
 * signing in instead of on the home page having forgotten what they were
 * doing. Sending them to /login directly from here would work too, but it puts
 * the sign-in ask before the thing they asked for.
 */
function ConnectCta() {
  return (
    <div className="flex flex-col items-center gap-2">
      <Link
        href="/fantasy/connect"
        className="inline-block rounded-lg bg-text-primary px-6 py-3 text-[14px] font-semibold text-bg-primary transition hover:bg-text-primary/90"
      >
        Connect your FPL team
      </Link>
      <p className="text-[12px] text-text-primary/35">
        Takes a sign-in and your FPL team ID.
      </p>
    </div>
  );
}
