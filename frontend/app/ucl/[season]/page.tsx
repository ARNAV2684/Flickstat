import type { Metadata } from "next";
import Link from "next/link";

import { getUclFixtures } from "@/lib/queries/ucl";
import { UclBracket } from "@/components/ucl/ucl-bracket";

/** Only one season exists for this archival route — adding generateStaticParams
 *  prerenders the landing at build time so the layout's client-side hooks
 *  (usePathname etc.) don't trigger Cache Components' uncached-data error. */
export async function generateStaticParams() {
  return [{ season: "2025-26" }];
}

export const metadata: Metadata = {
  title: "UEFA Champions League 2025/26 | FlickStat",
  description:
    "FlickStat's coverage of the UEFA Champions League 2025/26 knockout finale — match analysis, shot maps, lineups, ratings.",
  openGraph: {
    title: "UEFA Champions League 2025/26 — Knockout finale on FlickStat",
    description:
      "Final-stretch UCL coverage: shot maps, goals timeline, ratings, formations.",
  },
};

export default async function UclLandingPage({
  params,
}: {
  params: Promise<{ season: string }>;
}) {
  const { season } = await params;
  const fixtures = await getUclFixtures();

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#06122e] via-[#050b22] to-[#020613]">
      {/* Hero */}
      <header className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-25 bg-[radial-gradient(circle_at_30%_-10%,rgba(0,80,255,0.55),transparent_50%),radial-gradient(circle_at_70%_-10%,rgba(255,200,0,0.25),transparent_50%)]" />
        <div className="relative mx-auto max-w-6xl px-4 pt-12 pb-10 text-text-primary">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-sm text-text-primary/60 hover:text-text-primary"
          >
            ← FlickStat
          </Link>
          <div className="mt-6 flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.3em] text-text-primary/60">
              UEFA Champions League · 2025/26
            </span>
            <h1 className="text-3xl font-bold sm:text-5xl">
              Knockout finale,
              <br />
              live on FlickStat.
            </h1>
            <p className="mt-3 max-w-2xl text-sm text-text-primary/70 sm:text-base">
              We&apos;re covering the final stretch of this season&apos;s UCL — both semi-final
              ties and the final. Full UCL competition coverage starts 2026/27 alongside
              La Liga, Serie A, Bundesliga, and Ligue 1.
            </p>
          </div>
        </div>
      </header>

      {/* Bracket */}
      <main className="mx-auto max-w-6xl px-4 pb-16">
        <UclBracket fixtures={fixtures} season={season} />
      </main>
    </div>
  );
}
