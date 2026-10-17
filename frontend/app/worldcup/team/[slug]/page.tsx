import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { getAllWcTeamSlugs, getWcTeamProfile } from "@/lib/queries/wc/teams";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { BackLink } from "@/components/match/back-link";
import { WcTeamHeader } from "@/components/wc/wc-team-header";
import { WcTeamGroup } from "@/components/wc/wc-team-group";
import { WcSquad } from "@/components/wc/wc-squad";
import { WcTeamHistory } from "@/components/wc/wc-team-history";
import { WcTabs } from "@/components/wc/wc-tabs";
import { WcTeamLineups } from "@/components/wc/wc-team-lineups";
import { WcTeamAnalytics } from "@/components/wc/wc-team-analytics";
import { WcTeamMedia } from "@/components/wc/wc-team-media";

interface PageProps {
  params: Promise<{ slug: string }>;
}

const ACCENT_FALLBACK = "#FF4F38";

// LAZY / ON-DEMAND ISR, same pattern as the PL routes (see app/match/[slug]/page.tsx
// and RENDERING_STRATEGY_PLAN.md Part A). The tournament is over, so these 48 nation
// pages are an archive: prebuild ONE at deploy and let the rest render on first visit
// and cache forever (cacheLife "max"), refreshed by the "wc" revalidate tag.
// Prebuilding all of them meant ~48 heavy reads on every deploy, which is what tips the
// build over when the database is under pressure. `dynamicParams` stays default true,
// so every nation still resolves.
export async function generateStaticParams() {
  const slugs = await getAllWcTeamSlugs();
  return slugs.slice(0, 1).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const team = await getWcTeamProfile(slug);
  if (!team) return { title: "Nation Not Found | FlickStat" };
  const title = `${team.country_name} — World Cup 2026 | FlickStat`;
  const description = `${team.country_name}'s World Cup 2026 squad, group${
    team.group_label ? ` ${team.group_label}` : ""
  }, and all-time World Cup record.`;
  return { title, description, openGraph: { title, description } };
}

export default async function WcTeamPage({ params }: PageProps) {
  const { slug } = await params;
  const team = await getWcTeamProfile(slug);
  if (!team) notFound();

  const accent = lightenIfVisible(
    team.colour_primary ?? team.colour_secondary ?? ACCENT_FALLBACK,
  );

  // JSON-LD structured data — same pattern as the EPL team page
  // (app/team/[slug]/page.tsx), memberOf swapped to the WC organisation.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsTeam",
    name: team.country_name,
    url: `https://www.flickstat.com/worldcup/team/${slug}`,
    sport: "Football",
    description: `${team.country_name}'s World Cup 2026 squad, group${
      team.group_label ? ` ${team.group_label}` : ""
    }, and all-time World Cup record.`,
    memberOf: {
      "@type": "SportsOrganization",
      name: "FIFA World Cup 2026",
    },
    ...(team.badge_url && { logo: team.badge_url }),
  };

  return (
    <div className="min-h-screen relative">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(to bottom, ${accent}1f 0%, ${accent}0A 45%, transparent 100%)`,
        }}
      />
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] mix-blend-lighten" style={{
        backgroundImage: "url('/2026_FIFA_World_Cup.svg')",
        backgroundPosition: "center 200px",
        backgroundSize: "900px",
        backgroundRepeat: "no-repeat",
      }} />

      <div className="relative max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-4">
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

        <div className="space-y-6">
          <WcTeamHeader team={team} accent={accent} />

          <WcTabs
            accent={accent}
            tabs={[
              {
                label: "Squad",
                content: <WcSquad squad={team.squad} accent={accent} />,
              },
              {
                label: "Standings",
                content: (
                  <WcTeamGroup
                    groupLabel={team.group_label}
                    rows={team.groupStandings}
                    accent={accent}
                  />
                ),
              },
              {
                label: "History",
                content: <WcTeamHistory rows={team.history} />,
              },
              {
                label: "Lineups",
                content: <WcTeamLineups team={team} />,
              },
              {
                label: "Analytics",
                content: <WcTeamAnalytics team={team} accent={accent} />,
              },
              {
                label: "Highlights",
                content: <WcTeamMedia team={team} accent={accent} />,
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
