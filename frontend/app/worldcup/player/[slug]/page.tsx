import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

import { getAllWcPlayerSlugs, getWcPlayerProfile } from "@/lib/queries/wc/players";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { WcPlayerHeader } from "@/components/world-cup/wc-player-header";
import { WcSeasonTotals } from "@/components/world-cup/wc-season-totals";
import { WcSeasonFormTable } from "@/components/world-cup/wc-season-form";
import { WcJourney } from "@/components/world-cup/wc-player-journey";
import { WcPlayerMaps } from "@/components/world-cup/wc-player-maps";
import { WcPlayerRadar } from "@/components/world-cup/wc-player-radar";
import { WcPlayerGrades } from "@/components/world-cup/wc-player-grades";
import { WcCompareButton } from "@/components/world-cup/wc-compare-button";
import { getWcCompareCandidates } from "@/lib/queries/wc/compare";
import { wcPositionBucket } from "@/lib/utils/wc-radar-axes";
import { WcTournamentStats } from "@/components/world-cup/wc-tournament-stats";
import { WcTrophyCabinet } from "@/components/world-cup/wc-trophy-cabinet";
import { WcTrophyList } from "@/components/world-cup/wc-trophy-list";
import { BackLink } from "@/components/match/back-link";

interface PageProps {
  params: Promise<{ slug: string }>;
}

const ACCENT_FALLBACK = "#FF4F38";

export async function generateStaticParams() {
  const slugs = await getAllWcPlayerSlugs();
  return slugs.slice(0, 1).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const player = await getWcPlayerProfile(slug);
  if (!player) return { title: "Player Not Found | FlickStat" };

  const bits = [player.position, player.nation?.country_name, player.club_team]
    .filter(Boolean)
    .join(" · ");
  const title = `${player.full_name}${bits ? ` — ${bits}` : ""} | FlickStat`;
  const description = `${player.full_name} — World Cup 2026 profile: ${
    player.nation?.country_name ?? "national team"
  } squad, club form${player.is_legend ? ", honours" : ""}.`;

  return {
    title,
    description,
    openGraph: { title, description },
  };
}

export default async function WcPlayerPage({ params }: PageProps) {
  const { slug } = await params;
  const player = await getWcPlayerProfile(slug);
  if (!player) notFound();

  const accent = lightenIfVisible(
    player.nation?.colour_primary ??
      player.nation?.colour_secondary ??
      ACCENT_FALLBACK,
  );

  // Head-to-head compare candidates — same position bucket, radar-pool only.
  // Show the Compare button only when THIS player is in the pool (otherwise the
  // comparison radar would collapse to an empty polygon).
  const compareCandidates = await getWcCompareCandidates(
    wcPositionBucket(player.position),
  );
  const canCompare = compareCandidates.some(
    (c) => c.lens_wc_player_id === player.lens_wc_player_id,
  );

  // JSON-LD structured data — same pattern as the EPL player page
  // (app/player/[slug]/page.tsx), ported to WC's richer nation/club shape.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: player.full_name,
    url: `https://www.flickstat.com/worldcup/player/${slug}`,
    description: `${player.full_name} — World Cup 2026 profile: ${
      player.nation?.country_name ?? player.nationality ?? "national team"
    } squad member${player.club_team ? `, plays for ${player.club_team}` : ""}.`,
    ...(player.nationality && { nationality: player.nationality }),
    ...(player.date_of_birth && { birthDate: player.date_of_birth }),
    ...(player.position && { jobTitle: player.position }),
    ...(player.nation && {
      memberOf: { "@type": "SportsTeam", name: player.nation.country_name },
    }),
    ...(player.photo_url && { image: player.photo_url }),
  };

  return (
    <div className="min-h-screen relative">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* Nation-colour ambient glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(to bottom, ${accent}20 0%, ${accent}0A 45%, transparent 100%)`,
        }}
      />
      {/* World Cup crest watermark */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03] mix-blend-lighten"
        style={{
          backgroundImage: "url('/2026_FIFA_World_Cup.svg')",
          backgroundPosition: "center 200px",
          backgroundSize: "900px",
          backgroundRepeat: "no-repeat",
        }}
      />

      <div className="relative max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-4">
        {/* Back + WC banner */}
        <div className="flex items-center justify-between mb-4">
          <BackLink className="inline-flex items-center gap-1 text-text-muted text-sm hover:text-accent transition-colors" />
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/2026_FIFA_World_Cup.svg"
              alt="FIFA World Cup 2026"
              className="h-8 w-auto opacity-80"
            />
            <span className="text-[11px] font-bold tracking-wider text-text-primary/50 uppercase">
              World Cup 2026
            </span>
          </div>
        </div>

        <div className="space-y-8 stagger-children">
          <WcPlayerHeader player={player} accent={accent} />

          {/* Tournament radar — percentile profile vs this WC's pool (data-gated).
              Sits directly under the header as the player's at-a-glance profile. */}
          <WcPlayerRadar player={player} />

          {/* Head-to-head compare entry (same-position picker → overlay radar). */}
          {canCompare && (
            <WcCompareButton
              currentPlayerSlug={player.slug}
              currentPlayerName={player.full_name}
              candidates={compareCandidates}
              teamColour={accent}
            />
          )}

          {/* Dual cross-link → EPL club profile (deep match viz) */}
          {player.eplSlug && (
            <Link
              href={`/player/${player.eplSlug}`}
              data-cursor="wrap"
              className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 rounded-[var(--radius-card)] border border-text-primary/[0.07] bg-text-primary/[0.02] px-4 py-3 hover:bg-text-primary/[0.04] transition-colors"
            >
              <span className="text-[13px] leading-snug text-text-primary/70">
                Also in the Premier League — see club shot maps, xG &amp; advanced
                stats
              </span>
              <span
                className="shrink-0 text-[13px] font-semibold whitespace-nowrap"
                style={{ color: accent }}
              >
                Club profile →
              </span>
            </Link>
          )}

          {/* Tournament totals (this World Cup) lead; club-season stats follow. */}
          <WcTournamentStats player={player} />

          {/* Flickstat Grade — proprietary aspect scores + overall (data-gated). */}
          <WcPlayerGrades player={player} />

          {player.seasonTotals && <WcSeasonTotals totals={player.seasonTotals} />}

          <WcSeasonFormTable form={player.seasonForm} />

          {/* Legend WC journey (render nothing otherwise) */}
          <WcJourney journey={player.journey} />

          {/* Trophies: legends get the rich cabinet, everyone else the TM list */}
          {player.is_legend ? (
            <WcTrophyCabinet honours={player.honours} teamColour={accent} />
          ) : (
            <WcTrophyList trophies={player.tmTrophies} accent={accent} />
          )}

          {/* Per-tournament event maps (shot/touch/pass/defensive); falls back
              to the empty-state scaffold until the player has on-pitch data. */}
          <WcPlayerMaps player={player} />
        </div>
      </div>
    </div>
  );
}
