import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";

import { getUclMatch, getAllUclEventIds } from "@/lib/queries/ucl";
import { UclMatchHeader }     from "@/components/ucl/ucl-match-header";
import { UclKeyEvents }       from "@/components/ucl/ucl-key-events";
import { UclLineup }          from "@/components/ucl/ucl-lineup";
import { UclShotMap }         from "@/components/ucl/ucl-shot-map";
import { UclTeamStats }       from "@/components/ucl/ucl-team-stats";
import { UclMomentumChart }   from "@/components/ucl/ucl-momentum-chart";
import { UclXgCurve }         from "@/components/ucl/ucl-xg-curve";
import { UclPlayerRatings }   from "@/components/ucl/ucl-player-ratings";

interface PageProps {
  params: Promise<{ season: string; event_id: string }>;
}

export async function generateStaticParams() {
  const ids = await getAllUclEventIds();
  return ids.map((id) => ({ season: "2025-26", event_id: String(id) }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { event_id } = await params;
  const data = await getUclMatch(Number(event_id));
  if (!data) return { title: "UCL Match | FlickStat" };

  const { match, home_team, away_team } = data;
  const played = match.home_score !== null && match.away_score !== null;
  const headline = played
    ? `${home_team.name} ${match.home_score}-${match.away_score} ${away_team.name}`
    : `${home_team.name} vs ${away_team.name}`;
  const description = `${headline} · UEFA Champions League · ${match.round_name ?? ""}`;
  return {
    title: `${headline} | UCL | FlickStat`,
    description,
    openGraph: { title: `${headline} | UEFA Champions League`, description },
  };
}

export default async function UclMatchPage({ params }: PageProps) {
  const { season, event_id } = await params;
  const data = await getUclMatch(Number(event_id));
  if (!data) notFound();

  const { match, home_team, away_team, lineups, shots, incidents, player_stats } = data;
  const haveTeamStats = (match.team_stats_home || match.team_stats_away);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#06122e] via-[#050b22] to-[#020613]">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <Link href={`/ucl/${season}`} className="inline-flex items-center gap-1 text-sm text-text-primary/55 hover:text-text-primary">
          ← UCL 2025/26
        </Link>

        <UclMatchHeader data={data} />

        {incidents.length > 0 && <UclKeyEvents incidents={incidents} />}

        {haveTeamStats && (
          <UclTeamStats match={match} homeTeam={home_team} awayTeam={away_team} />
        )}

        {match.momentum && (
          <UclMomentumChart momentum={match.momentum} homeTeam={home_team} awayTeam={away_team} />
        )}

        {match.xg_per_minute && (
          <UclXgCurve data={match.xg_per_minute} homeTeam={home_team} awayTeam={away_team} />
        )}

        {shots.length > 0 && (
          <UclShotMap shots={shots} homeTeam={home_team} awayTeam={away_team} />
        )}

        {lineups.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-text-primary/55">Lineups</h2>
            <UclLineup lineups={lineups} homeTeam={home_team} awayTeam={away_team} />
          </section>
        )}

        {player_stats.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-text-primary/55">Player ratings</h2>
            <UclPlayerRatings playerStats={player_stats} homeTeam={home_team} awayTeam={away_team} />
          </section>
        )}
      </div>
    </div>
  );
}
