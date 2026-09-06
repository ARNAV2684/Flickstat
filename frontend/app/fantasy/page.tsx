import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/auth/dal";

/**
 * Fantasy — placeholder, plus the one thing that is real: connecting a team.
 *
 * The bottom nav needs a fourth destination now that Leagues has become the
 * home page, and Fantasy is what goes there. The feature itself is not built:
 * it is Premier League only, suggestion-led rather than a prediction model,
 * and behind a mandatory sign-in.
 *
 * The page stays readable signed-out on purpose — this is the pitch, and it is
 * what convinces someone to make an account. Only the CTA changes with auth
 * state, and only /fantasy/connect is gated (see proxy.ts). The CTA is in its
 * own Suspense boundary so reading the session does not hold up the static
 * copy around it.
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
          <Suspense fallback={<div className="h-11.5" />}>
            <ConnectCta />
          </Suspense>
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
 * The CTA into the connect flow, in three states.
 *
 * Signed out it still points at /fantasy/connect rather than /login — the
 * middleware bounces the user to /login with `next` set, so they land back on
 * the form after signing in instead of on the home page having forgotten what
 * they were doing. Sending them to /login directly from here would work too,
 * but it puts the sign-in ask before the thing they asked for.
 */
async function ConnectCta() {
  const user = await getUser();
  const profile = user ? await getProfile() : null;
  const linked = profile?.fpl_manager_id ?? null;

  return (
    <div className="flex flex-col items-center gap-2">
      <Link
        href="/fantasy/connect"
        className="inline-block rounded-lg bg-text-primary px-6 py-3 text-[14px] font-semibold text-bg-primary transition hover:bg-text-primary/90"
      >
        {linked ? "Change your team" : "Connect your FPL team"}
      </Link>
      <p className="text-[12px] text-text-primary/35">
        {linked ? (
          <>
            Connected ·{" "}
            <span className="font-mono text-text-primary/55">ID {linked}</span>
          </>
        ) : user ? (
          "Add your team ID now — suggestions land against your squad."
        ) : (
          "Takes a sign-in and your FPL team ID."
        )}
      </p>
    </div>
  );
}
