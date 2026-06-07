import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { getAllWcTeamSlugs, getWcTeamProfile } from "@/lib/queries/wc/teams";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { BackLink } from "@/components/match/back-link";
import { WcTeamHeader } from "@/components/world-cup/wc-team-header";
import { WcTeamGroup } from "@/components/world-cup/wc-team-group";
import { WcSquad } from "@/components/world-cup/wc-squad";
import { WcTeamHistory } from "@/components/world-cup/wc-team-history";
import { WcTabs } from "@/components/world-cup/wc-tabs";
import { WcComingSoon } from "@/components/world-cup/wc-coming-soon";

interface PageProps {
  params: Promise<{ slug: string }>;
}

const ACCENT_FALLBACK = "#FF4F38";

export async function generateStaticParams() {
  const slugs = await getAllWcTeamSlugs();
  return slugs.map((slug) => ({ slug }));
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

  return (
    <div className="min-h-screen relative">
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
          <BackLink className="inline-flex items-center gap-1 text-text-muted text-sm hover:text-accent transition-colors" />
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/2026_FIFA_World_Cup.svg" alt="" className="h-8 w-auto opacity-80" />
            <span className="text-[11px] font-bold tracking-wider text-white/50 uppercase">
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
                content: (
                  <WcComingSoon
                    title="Lineups"
                    description={`Starting XI and formation for each of ${team.country_name}'s matches, as they're played.`}
                    footer="From the group stage · June 11"
                  />
                ),
              },
              {
                label: "Analytics",
                content: (
                  <WcComingSoon
                    title="Team analytics"
                    description="Shot maps, pass networks, xG and momentum — populated once matches are played."
                    footer="Live once the tournament begins"
                  />
                ),
              },
              {
                label: "Highlights",
                content: (
                  <WcComingSoon
                    title="Highlights"
                    description={`Match highlights and clips for ${team.country_name} will appear here as they're published.`}
                    footer="Released during the tournament"
                  />
                ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
