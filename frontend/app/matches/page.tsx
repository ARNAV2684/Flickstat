import { Suspense } from "react";
import type { Metadata } from "next";
import { getCompetitions } from "@/lib/queries/competitions";
import { MatchesClient } from "./matches-client";

/**
 * Matches calendar.
 *
 * The competition list is fetched here rather than in the client so the filter
 * reads from public.competitions like every other league control on the site,
 * rather than becoming another hardcoded copy of the registry. Only
 * competitions with data are offered — a filter option that returns an empty
 * month is not a filter.
 */
export const metadata: Metadata = {
  title: "Matches | FlickStat",
  description:
    "Premier League and La Liga fixtures and results, month by month.",
};

export default function MatchesPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-5">
          <div className="text-center mb-5">
            <h1 className="text-[18px] font-black tracking-tight text-text-primary/90 mb-0.5">
              Matches
            </h1>
            <p className="text-[11px] text-text-primary/25 font-medium">
              Premier League and La Liga fixture calendar
            </p>
          </div>
          <div className="flex items-center justify-center py-16">
            <div className="w-5 h-5 border-2 border-text-primary/10 border-t-text-primary/40 rounded-full animate-spin" />
          </div>
        </div>
      }
    >
      <MatchesContent />
    </Suspense>
  );
}

async function MatchesContent() {
  const competitions = await getCompetitions();
  return <MatchesClient competitions={competitions.filter((c) => c.has_data)} />;
}
