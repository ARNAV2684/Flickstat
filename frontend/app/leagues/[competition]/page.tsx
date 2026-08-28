import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getCompetitions,
  getCompetitionBySlug,
  type Competition,
} from "@/lib/queries/competitions";
import { HomeContent } from "./home-content";

/**
 * Competition hub.
 *
 * This was a hardcoded /leagues/premier-league folder. That was fine while
 * one league had data and fatal the moment a second did: the leagues index
 * links any competition with `has_data`, so the first La Liga match ingested
 * would have produced a link straight to a 404.
 *
 * The slug comes from public.competitions, so adding a competition to the
 * registry gives it a URL with no code change. An unknown slug is a genuine
 * 404 rather than a redirect to the Premier League — quietly serving one
 * league's numbers under another league's URL is the failure worth designing
 * against here.
 *
 * A competition without matches renders a plain "not yet" panel instead of
 * the hub. The hub's sections would otherwise each render their own empty
 * state, which reads as breakage rather than as a season that hasn't kicked
 * off.
 */

interface PageProps {
  params: Promise<{ competition: string }>;
}

/**
 * Prebuild one inert stub; every real league hub bakes on first visit instead
 * and then caches forever — the same cold-storage pattern the player/team/match
 * routes already use (see frontend/RENDERING_STRATEGY_PLAN.md), which likewise
 * prebuild a single page each.
 *
 * This used to prebuild every competition with data, which put the hub's whole
 * query set on the build's critical path. That set is heavy — `get_top_scorers`
 * alone reads ~394k buffers — and a build renders pages in parallel, so it
 * arrives as the largest burst of concurrent load the database ever sees.
 * Against a free-tier instance that reliably pushed some queries past the
 * statement timeout, which surfaces as `Supabase fetch failed with status 500`
 * and, when the retries run out, a failed deploy.
 *
 * `safeFallback` cannot save this. It catches at runtime, but a throw inside a
 * `"use cache"` scope is already recorded as a failed prerender by then — the
 * catch runs, the fallback returns, and the build still exits non-zero.
 *
 * The load was doubling per league (one hub became two when La Liga landed, and
 * five are planned), so this was going to get worse rather than settle. Taking
 * the hubs off the build removes the burst entirely: the same queries run once,
 * on demand, one league at a time.
 *
 * Cost is one slow first visit per league per deploy. `dynamicParams` stays on
 * — which it already had to be, so a league could light up mid-season without a
 * redeploy — so behaviour is otherwise identical.
 */
export async function generateStaticParams() {
  const competitions = await getCompetitions();

  // Cache Components rejects an empty return, so prebuild exactly one — and
  // prefer a competition with NO data, because that path renders the pending
  // panel and touches nothing else. A competition WITH data would drag its
  // whole query set back onto the build, which is the thing being avoided.
  const stub =
    competitions.find((c) => !c.has_data) ?? competitions[0];

  return stub ? [{ competition: stub.slug }] : [];
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { competition: slug } = await params;
  const c = await getCompetitionBySlug(slug);
  if (!c) return { title: "Leagues | FlickStat" };

  const season = c.current_season_label ?? "";
  const title = `${c.name}${season ? ` ${season}` : ""} | FlickStat`;
  const description = c.has_data
    ? `${c.name} ${season} on FlickStat — shot maps, xG analysis, heatmaps, Flickstat Grades, title race and golden boot.`
    : `${c.name} coverage is being prepared on FlickStat.`;

  return {
    title,
    description,
    openGraph: { title: `${c.name} ${season} — FlickStat`, description },
  };
}

export default async function CompetitionHub({ params }: PageProps) {
  const { competition: slug } = await params;
  // One call, then find in it -- getCompetitionBySlug() is exactly this lookup
  // over the same cached list, so calling both would enter the same "use cache"
  // function twice concurrently for no extra information.
  //
  // Handing the whole registry down to the in-page league filter is therefore
  // free, and it means the filter's names, colours and "is it live yet" all
  // read from the database instead of a hardcoded copy.
  const competitions = await getCompetitions();
  const competition = competitions.find((c) => c.slug === slug) ?? null;

  if (!competition) notFound();

  if (!competition.has_data) {
    return <CompetitionPending competition={competition} />;
  }

  return (
    <Suspense fallback={<HubSkeleton competition={competition} />}>
      <HomeContent competition={competition} competitions={competitions} />
    </Suspense>
  );
}

function HubSkeleton({ competition }: { competition: Competition }) {
  return (
    <div className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-5 md:py-8">
      <div className="text-center mb-6 md:mb-10">
        <h1 className="text-[22px] md:text-[28px] font-black tracking-tight mb-0.5">
          <span className="text-accent">flick</span>
          <span className="text-text-primary/90">stat</span>
        </h1>
        <p className="text-[13px] text-text-primary/30 font-medium">
          {competition.name}
          {competition.current_season_label
            ? ` · ${competition.current_season_label}`
            : ""}
        </p>
      </div>
      <div className="flex items-center justify-center py-16">
        <div className="w-5 h-5 border-2 border-text-primary/10 border-t-text-primary/40 rounded-full animate-spin" />
      </div>
    </div>
  );
}

/**
 * A competition in the registry with no matches yet.
 *
 * Deliberately says nothing about how far along ingestion is. We can't back
 * a claim like "squads are in" per competition yet — team_competition_seasons
 * still carries relegated clubs — and a precise-sounding progress readout
 * that turns out to be wrong is exactly what the old hardcoded
 * "Coming Q3 2026" cards were.
 */
function CompetitionPending({ competition: c }: { competition: Competition }) {
  const accent = c.colour_primary ?? "#818CF8";

  return (
    <div className="max-w-lg md:max-w-2xl mx-auto px-4 md:px-8 py-16 text-center">
      {c.badge_url ? (
        <Image
          src={c.badge_url}
          alt=""
          width={48}
          height={48}
          className="w-12 h-12 object-contain mx-auto mb-4 opacity-40 grayscale"
        />
      ) : (
        <div
          className="w-12 h-12 rounded-xl mx-auto mb-4 flex items-center justify-center"
          style={{ background: `${accent}1F` }}
        >
          <span className="font-mono text-[13px] font-bold" style={{ color: accent }}>
            {c.short_label ?? c.code.slice(0, 3)}
          </span>
        </div>
      )}

      <h1 className="text-[20px] font-black tracking-tight text-text-primary/85 mb-1.5">
        {c.name}
      </h1>
      <p className="text-[13px] text-text-primary/40 mb-1">
        {c.current_season_label
          ? `${c.current_season_label} hasn't started here yet.`
          : "Coverage is being prepared."}
      </p>
      <p className="text-[13px] text-text-primary/30 mb-7 leading-relaxed">
        Tables, shot maps and Flickstat Grades appear once the first matches
        are in.
      </p>

      <Link
        href="/leagues"
        className="inline-block text-[13px] font-semibold px-4 py-2 rounded-lg border border-text-primary/[0.08] text-text-primary/50 hover:text-text-primary/80 hover:border-text-primary/[0.14] transition-colors"
      >
        All leagues
      </Link>
    </div>
  );
}
