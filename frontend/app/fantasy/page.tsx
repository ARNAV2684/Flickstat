import type { Metadata } from "next";
import Link from "next/link";

/**
 * Fantasy — placeholder.
 *
 * The bottom nav needs a fourth destination now that Leagues has become the
 * home page, and Fantasy is what goes there. The feature itself is not built:
 * it is Premier League only, suggestion-led rather than a prediction model,
 * and behind a mandatory sign-in.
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
