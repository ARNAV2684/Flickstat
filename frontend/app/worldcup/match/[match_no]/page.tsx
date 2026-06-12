import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getWcMatch } from "@/lib/queries/wc/matches";
import { getWcMatchKeyEvents, getWcMatchHighlights } from "@/lib/queries/wc/match-analysis";
import { BackLink } from "@/components/match/back-link";
import { WcMatchHeader } from "@/components/world-cup/wc-match-header";
import { WcMatchHighlights } from "@/components/world-cup/wc-match-highlights";
import { WcMatchAnalysis } from "@/components/world-cup/wc-match-analysis";
import { WcLiveRegion } from "@/components/world-cup/wc-live-region";
import { PredictCta } from "@/components/predict/predict-cta";

/** Prerender all 104 match numbers (stable FIFA 1–104). */
export async function generateStaticParams() {
  return Array.from({ length: 104 }, (_, i) => ({ match_no: `${i + 1}` }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ match_no: string }>;
}): Promise<Metadata> {
  const { match_no } = await params;
  const match = await getWcMatch(Number(match_no));
  if (!match) return { title: `Match ${match_no} — World Cup 2026 | FlickStat` };
  const home = match.home?.country_name ?? match.home_slot_label ?? "TBD";
  const away = match.away?.country_name ?? match.away_slot_label ?? "TBD";
  const title = `${home} vs ${away} — World Cup 2026 | FlickStat`;
  return {
    title,
    description: `${home} vs ${away} — ${match.stage}${
      match.stadium ? ` at ${match.stadium}` : ""
    }. Lineups, shot maps and stats once the match is played.`,
  };
}

export default async function WcMatchPage({
  params,
}: {
  params: Promise<{ match_no: string }>;
}) {
  const { match_no } = await params;
  const n = Number(match_no);
  if (!Number.isInteger(n) || n < 1 || n > 104) notFound();

  const match = await getWcMatch(n);
  if (!match) notFound();

  // Key events feed the header (goalscorers + red cards); highlights sit up top.
  const [keyEvents, highlights] = await Promise.all([
    getWcMatchKeyEvents(n),
    getWcMatchHighlights(n),
  ]);

  return (
    <div className="min-h-screen relative">
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03] mix-blend-lighten"
        style={{
          backgroundImage: "url('/2026_FIFA_World_Cup.svg')",
          backgroundPosition: "center 160px",
          backgroundSize: "800px",
          backgroundRepeat: "no-repeat",
        }}
      />
      <div className="relative max-w-lg md:max-w-3xl lg:max-w-5xl mx-auto px-4 md:px-8 py-4">
        <div className="flex items-center justify-between mb-4">
          <BackLink className="inline-flex items-center gap-1 text-text-muted text-sm hover:text-accent transition-colors" />
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/2026_FIFA_World_Cup.svg" alt="" className="h-8 w-auto opacity-80" />
            <span className="text-[11px] font-bold tracking-wider text-white/50 uppercase">
              World Cup 2026
            </span>
          </div>
        </div>

        <div className="space-y-8 stagger-children">
          <WcMatchHeader match={match} keyEvents={keyEvents} />
          {highlights.length > 0 && <WcMatchHighlights clips={highlights} />}
          <WcLiveRegion
            lensMatchId={match.lens_wc_match_id}
            homeName={match.home?.country_name ?? match.home_slot_label ?? "Home"}
            awayName={match.away?.country_name ?? match.away_slot_label ?? "Away"}
          />
          <Suspense fallback={null}>
            <PredictCta matchNo={n} />
          </Suspense>
          <WcMatchAnalysis match={match} />
        </div>
      </div>
    </div>
  );
}
