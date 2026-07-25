import { getWcGroupsWithStandings } from "@/lib/queries/wc/groups";
import { getWcBracketPreview } from "@/lib/queries/wc/matches";
import {
  getWcUpcomingFixtures,
  getWcTopScorers,
  getWcLegends,
  getWcMatchdayHeroes,
  getWcFeaturedMatch,
  getWcChampion,
} from "@/lib/queries/wc/landing";
import Link from "next/link";
import { WcShell } from "@/components/wc/wc-shell";
import { WcFeaturedMatch } from "@/components/wc/wc-featured-match";
import { WcHero } from "@/components/wc/wc-hero";    
import { WcChampionCelebration } from "@/components/wc/wc-champion-celebration";
import { GroupsGrid } from "@/components/wc/groups-grid";
import { BracketTeaser } from "@/components/wc/bracket-teaser";
import { WcMatchdayHeroes } from "@/components/wc/wc-matchday-heroes";
import { WcStandoutGrades } from "@/components/wc/wc-standout-grades";
import { WcFixturesStrip } from "@/components/wc/wc-fixtures-strip";
import { WcTopScorers } from "@/components/wc/wc-top-scorers";
import { WcLastDance } from "@/components/wc/wc-last-dance";
import { TrendingRail } from "@/components/home/trending-rail";
import { getWcTrendingRail } from "@/lib/queries/wc/media";
import { resolveFixtureTeams } from "@/lib/wc/bracket/tournament";

/**
 * World Cup 2026 tournament hub — now the archived tournament view at
 * `/worldcup` (the homepage `/` reverted to the Premier League hub once the WC
 * ended; mirrors the `/ucl/2025-26` archive). Ordered by what a returning
 * visitor wants first: the final result (featured match), tournament top
 * performers, fixtures recap, trending highlights, The Last Dance (household-
 * name legends), the golden boot, the 12 groups, and the bracket.
 *
 * Data is anon-read + cached (cacheTag "wc"). The tournament is complete, so
 * the once-live sections now show final data.
 */
export async function WcHubContent() {
  const [
    groups,
    bracket,
    upcoming,
    scorers,
    legends,
    heroes,
    featured,
    trending,
    champion,
  ] = await Promise.all([
    getWcGroupsWithStandings(),
    getWcBracketPreview(),
    getWcUpcomingFixtures(10),
    getWcTopScorers(10),
    getWcLegends(8),
    getWcMatchdayHeroes(),
    getWcFeaturedMatch(),
    getWcTrendingRail(12),
    getWcChampion(),
  ]);

  return (
    <WcShell>
      {/* Archive marker — the WC is complete and this hub is a static archive
          (the homepage is now the Premier League hub). */}
      <div className="mb-6 flex items-center justify-center gap-2.5 rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.02] px-4 py-2.5 text-center">
        <span className="text-[13px]" aria-hidden>🏆</span>
        <p className="font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/45">
          World Cup 2026 · Completed — Spain Champions · Archived Hub
        </p>
      </div>
      {/* Once-ever toast announcing the Final's winner — null (renders
          nothing) until the Final actually finishes. */}
      {champion && <WcChampionCelebration champion={champion} />}
      <WcHero champion={champion} />

      <div className="space-y-10 md:space-y-14">
        {/* 1 — the live score (or last result / next kickoff) + predict bar. */}
        <WcFeaturedMatch featured={featured} />
        {/* 2 — top performers (last-3-match form, not career totals), right
            under the live score (fills in once matches finish; renders null
            pre-data). */}
        <WcMatchdayHeroes heroes={heroes} />
        {/* 3 — what's next. Resolve knockout slot labels ("Winner Group E") to
            the qualified nations so R32 fixtures show real names + flags,
            same as the bracket. Recent Results was dropped post-tournament. */}
        <WcFixturesStrip upcoming={resolveFixtureTeams(upcoming, groups)} />
        {/* 4 — golden boot right under the fixtures catch-up.
            Empty pre-kickoff (renders null). */}
        <WcTopScorers scorers={scorers} />
        {/* 4.5 — Flickstat Grades standout leaderboards, below fixtures/results
            AND golden boot (renders null pre-data). */}
        <WcStandoutGrades />
        {/* 4.7 — teaser linking to the full player-comparison scatter tool
            (/worldcup/stats). Deliberately NOT the full interactive tool
            embedded here — too heavy for the hub; a mini scatter-plot
            graphic hints at what's behind the tap instead. Pure CSS
            (animate-pulse + delays) — no client component needed. */}
        <div className="lg:max-w-3xl lg:mx-auto w-full">
          <Link
            href="/worldcup/stats"
            className="group relative flex items-center justify-between gap-4 overflow-hidden rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] px-5 py-5 transition-all hover:border-white/[0.12] hover:bg-white/[0.03] hover:-translate-y-0.5"
          >
            {/* Spark glow — same blue+gold radial treatment as the hero */}
            <div
              className="pointer-events-none absolute -left-10 -top-16 h-40 w-40 rounded-full opacity-[0.14] blur-3xl transition-opacity group-hover:opacity-[0.22]"
              style={{ background: "radial-gradient(circle, #0B5FFF 0%, transparent 70%)" }}
            />
            <div
              className="pointer-events-none absolute -right-6 -bottom-14 h-36 w-36 rounded-full opacity-[0.12] blur-3xl transition-opacity group-hover:opacity-[0.2]"
              style={{ background: "radial-gradient(circle, #F5C518 0%, transparent 70%)" }}
            />

            <div className="relative z-[1]">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35 mb-1.5">
                Player Comparison
              </p>
              <p className="text-[14px] font-bold text-text-primary/85 mb-1">
                Explore Every Player&apos;s Numbers
              </p>
              <p className="text-[12px] font-medium text-text-primary/50">
                Clinical finishers, line-breakers, duel winners &amp; more — tap to open the scatter plot
              </p>
            </div>

            {/* Mini scatter-plot graphic — a lightweight hint at the real
                chart, not a functional preview. A few dots gently pulse on
                a staggered delay so the card reads as "alive"/interactive
                before the user even taps it. */}
            <div className="relative z-[1] hidden shrink-0 sm:block">
              <svg width="92" height="70" viewBox="0 0 92 70" fill="none" className="overflow-visible">
                <line x1="4" y1="62" x2="86" y2="10" stroke="rgba(255,255,255,0.15)" strokeWidth="1" strokeDasharray="3 3" />
                <circle cx="14" cy="56" r="3" fill="#5B6478" opacity="0.7" />
                <circle cx="24" cy="50" r="4" fill="#0B5FFF" opacity="0.55" />
                <circle cx="34" cy="44" r="3" fill="#5B6478" opacity="0.6" />
                <circle cx="47" cy="34" r="5" fill="#F5C518" className="animate-pulse" style={{ animationDelay: "0ms", animationDuration: "2200ms" }} />
                <circle cx="58" cy="28" r="3.5" fill="#0B5FFF" opacity="0.65" />
                <circle cx="68" cy="20" r="4.5" fill="#F5C518" opacity="0.85" className="animate-pulse" style={{ animationDelay: "500ms", animationDuration: "2200ms" }} />
                <circle cx="80" cy="14" r="6" fill="#FF4F38" className="animate-pulse" style={{ animationDelay: "1000ms", animationDuration: "2200ms" }} />
              </svg>
            </div>

            <svg width="18" height="18" viewBox="0 0 16 16" fill="none" className="relative z-[1] shrink-0 text-text-primary/40 transition-transform group-hover:translate-x-1">
              <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        </div>
        {/* 5 — the household names chasing one final World Cup. */}
        <WcLastDance legends={legends} />
        {/* 6 — trending highlights: see the score/scorers above, watch the
            goals here. */}
        {trending.length > 0 && (
          <div className="lg:max-w-3xl lg:mx-auto w-full">
            <TrendingRail media={trending} />
          </div>
        )}
        <GroupsGrid groups={groups} />
        <BracketTeaser matches={bracket} />
      </div>
    </WcShell>
  );
}
