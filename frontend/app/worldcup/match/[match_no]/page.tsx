import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getWcMatch } from "@/lib/queries/wc/matches";
import { getWcGroupsWithStandings } from "@/lib/queries/wc/groups";
import { resolveMatchTeams } from "@/lib/wc/bracket/tournament";
import { getWcMatchKeyEvents, getWcMatchHighlights, getWcMatchOutcome } from "@/lib/queries/wc/match-analysis";
import { getWcMatchVideos } from "@/lib/queries/wc/media";
import { getWcPrematchContext, type WcPrematchContext } from "@/lib/queries/wc/prematch";
import { BackLink } from "@/components/match/back-link";
import { WcMatchHeader } from "@/components/wc/wc-match-header";
import { WcMatchHighlights } from "@/components/wc/wc-match-highlights";
import { WcMatchRecap } from "@/components/wc/wc-match-recap";
import { WcMatchAnalysis } from "@/components/wc/wc-match-analysis";
import { WcLiveRegion } from "@/components/wc/wc-live-region";
import { WcLiveBall } from "@/components/wc/wc-live-ball";
import { WcMatchOdds } from "@/components/wc/wc-match-odds";
import { WcPrematchLineups } from "@/components/wc/wc-prematch-lineups";
import { WcCountdown } from "@/components/wc/wc-countdown";
import { WcPrematchStakes } from "@/components/wc/wc-prematch-stakes";
import { WcRoadToHere } from "@/components/wc/wc-road-to-here";
import { WcHistoryComparison } from "@/components/wc/wc-history-comparison";
import { WcTacticalBreakdown } from "@/components/wc/wc-tactical-breakdown";
import { WcPlayersToWatch } from "@/components/wc/wc-players-to-watch";
import { PredictCta } from "@/components/predict/predict-cta";
import { lightenIfVisible } from "@/lib/utils/match-colors";

const NEUTRAL = "#9ca3af";

/** Prerender all 104 match numbers (stable FIFA 1–104). */
// LAZY / ON-DEMAND ISR: prebuild ONE match page, the other 103 render on first visit
// and cache (cacheLife "max"). Full prebuild made every deploy re-render the whole
// finished tournament. `dynamicParams` stays default true.
export async function generateStaticParams() {
  return [{ match_no: "1" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ match_no: string }>;
}): Promise<Metadata> {
  const { match_no } = await params;
  const raw = await getWcMatch(Number(match_no));
  if (!raw) return { title: `Match ${match_no} — World Cup 2026 | FlickStat` };
  // Resolve knockout slot labels ("Winner Group E") to the qualified nations.
  const match = raw.home && raw.away ? raw : resolveMatchTeams(raw, await getWcGroupsWithStandings());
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

import type { WcMatchDetail } from "@/types/wc";

function WcPrematchContent({
  match,
  matchNo,
  homeName,
  awayName,
  homeColour,
  awayColour,
  prematch,
}: {
  match: WcMatchDetail;
  matchNo: number;
  homeName: string;
  awayName: string;
  homeColour: string;
  awayColour: string;
  prematch: WcPrematchContext | null;
}) {
  return (
    <>
      {/* Live region — only shows once match is actually in play */}
      <WcLiveRegion
        lensMatchId={match.lens_wc_match_id}
        homeName={homeName}
        awayName={awayName}
      />
      <WcLiveBall
        lensMatchId={match.lens_wc_match_id}
        homeColour={homeColour}
        awayColour={awayColour}
      />

      {/* Confirmed lineups — shown at the top when available (~90 min pre-KO) */}
      <WcPrematchLineups
        matchNo={matchNo}
        homeName={homeName}
        awayName={awayName}
        homeBadge={match.home?.badge_url ?? null}
        awayBadge={match.away?.badge_url ?? null}
        homeColour={homeColour}
        awayColour={awayColour}
      />

      {/* Countdown to kickoff */}
      {match.kickoff_utc && (
        <div className="flex flex-col items-center gap-3">
          <p className="font-mono text-[10px] uppercase tracking-[2px] text-white/30">
            Kickoff countdown
          </p>
          <WcCountdown target={match.kickoff_utc} />
        </div>
      )}

      {/* Road to here — last 3 results per team */}
      {prematch && (
        <WcRoadToHere
          home={prematch.home}
          away={prematch.away}
          homeColour={homeColour}
          awayColour={awayColour}
        />
      )}

      {/* Odds */}
      <WcMatchOdds
        lensMatchId={match.lens_wc_match_id}
        homeName={homeName}
        awayName={awayName}
        homeColour={homeColour}
        awayColour={awayColour}
      />

      {/* Players to watch */}
      {prematch && (
        <WcPlayersToWatch
          homeStars={prematch.homeStars}
          awayStars={prematch.awayStars}
          homeName={homeName}
          awayName={awayName}
          homeBadge={match.home?.badge_url ?? null}
          awayBadge={match.away?.badge_url ?? null}
          homeColour={homeColour}
          awayColour={awayColour}
        />
      )}

      {/* All-time WC pedigree comparison */}
      {prematch && (
        <WcHistoryComparison
          home={prematch.home}
          away={prematch.away}
          homeColour={homeColour}
          awayColour={awayColour}
        />
      )}

      {/* Tactical breakdown — pass networks + pressing zones side by side */}
      {prematch && (
        <Suspense fallback={null}>
          <WcTacticalBreakdown
            home={prematch.home}
            away={prematch.away}
            homeColour={homeColour}
            awayColour={awayColour}
          />
        </Suspense>
      )}

      {/* Predict CTA */}
      <Suspense fallback={null}>
        <PredictCta matchNo={matchNo} />
      </Suspense>
    </>
  );
}

export default async function WcMatchPage({
  params,
}: {
  params: Promise<{ match_no: string }>;
}) {
  const { match_no } = await params;
  const n = Number(match_no);
  if (!Number.isInteger(n) || n < 1 || n > 104) notFound();

  const raw = await getWcMatch(n);
  if (!raw) notFound();
  // Knockout matches carry null team ids in the DB until the pipeline bridges
  // them; resolve home/away from the group standings so the page shows the
  // qualified nations (e.g. "Germany vs Paraguay"), same as the bracket.
  const match = raw.home && raw.away ? raw : resolveMatchTeams(raw, await getWcGroupsWithStandings());

  // Two distinct pages, mirroring the EPL flow:
  //   • finished  → POST-MATCH: highlights + the rich analysis viz.
  //   • otherwise → PRE-MATCH (scheduled or in-play): the live island (live
  //     score/stats once the relay writes a snapshot) + BSD pre-match odds.
  const finished = match.status === "finished";

  // Key events (header goals/cards) + highlights are post-match only.
  // Highlights: prefer real YouTube match clips (FIFA channel); fall back to
  // BSD's clip feed (press conferences pre-recap) when none are attributed yet.
  const [keyEvents, ytVideos, bsdClips, outcome] = finished
    ? await Promise.all([
        getWcMatchKeyEvents(n),
        getWcMatchVideos(match.lens_wc_match_id),
        getWcMatchHighlights(n),
        getWcMatchOutcome(n),
      ])
    : [[], [], [], null];
  const highlights = ytVideos.length > 0 ? ytVideos : bsdClips;

  const homeName = match.home?.country_name ?? match.home_slot_label ?? "Home";
  const awayName = match.away?.country_name ?? match.away_slot_label ?? "Away";
  const homeColour = lightenIfVisible(match.home?.colour_primary ?? NEUTRAL);
  const awayColour = lightenIfVisible(match.away?.colour_primary ?? NEUTRAL);

  // Prematch context (stakes, form, etc.) — fetched once here so stakes can
  // render directly under the header while the rest still goes to WcPrematchContent.
  const homeTeamId = match.home?.lens_wc_team_id ?? null;
  const awayTeamId = match.away?.lens_wc_team_id ?? null;
  const prematch =
    !finished && homeTeamId && awayTeamId
      ? await getWcPrematchContext(n, homeTeamId, awayTeamId)
      : null;

  // JSON-LD structured data — same pattern as the EPL match page
  // (app/match/[slug]/page.tsx). eventStatus follows schema.org's fixed
  // vocabulary (EventScheduled pre-kickoff, EventCompleted once finished —
  // there's no live sub-status in the spec, so a genuinely live match still
  // reports EventScheduled until full time).
  const scoreText = finished
    ? `${homeName} ${match.home_score}-${match.away_score} ${awayName}`
    : `${homeName} vs ${awayName}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: scoreText,
    url: `https://www.flickstat.com/worldcup/match/${n}`,
    ...(match.kickoff_utc && { startDate: match.kickoff_utc }),
    eventStatus: finished
      ? "https://schema.org/EventCompleted"
      : "https://schema.org/EventScheduled",
    description: `${scoreText} — FIFA World Cup 2026 ${match.stage}${
      match.stadium ? ` at ${match.stadium}` : ""
    }.`,
    homeTeam: { "@type": "SportsTeam", name: homeName },
    awayTeam: { "@type": "SportsTeam", name: awayName },
    location: {
      "@type": "Place",
      name: match.stadium ?? "TBD",
    },
    superEvent: {
      "@type": "SportsEvent",
      name: "FIFA World Cup 2026",
    },
  };

  return (
    <div className="min-h-screen relative">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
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
          <BackLink className="inline-flex items-center gap-1 text-text-muted text-sm hover:text-orange-500 transition-colors" />
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/2026_FIFA_World_Cup.svg" alt="" className="h-8 w-auto opacity-80" />
            <span className="text-[11px] font-bold tracking-wider text-text-primary/50 uppercase">
              World Cup 2026
            </span>
          </div>
        </div>

        <div className="space-y-8 stagger-children">
          <WcMatchHeader match={match} keyEvents={keyEvents} outcome={outcome} />

          {/* Stakes — "Winner advances to Quarter-final" — right below the header */}
          {prematch && (
            <WcPrematchStakes
              stakes={prematch.stakes}
              home={prematch.home}
              away={prematch.away}
            />
          )}

          {finished ? (
            <>
              {highlights.length > 0 && <WcMatchHighlights clips={highlights} />}
              <WcMatchRecap recap={match.recap} homeColour={homeColour} awayColour={awayColour} />
              <WcMatchAnalysis match={match} />
            </>
          ) : (
            <WcPrematchContent
              match={match}
              matchNo={n}
              homeName={homeName}
              awayName={awayName}
              homeColour={homeColour}
              awayColour={awayColour}
              prematch={prematch}
            />
          )}
        </div>
      </div>
    </div>
  );
}
