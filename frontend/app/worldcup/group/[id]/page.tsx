import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getWcGroupDetail, getWcGroupTopLineup } from "@/lib/queries/wc/groups";
import { WcShell } from "@/components/world-cup/wc-shell";
import { GroupStandingsTable } from "@/components/world-cup/group-standings-table";
import { GroupFixtures } from "@/components/world-cup/group-fixtures";
import { WcGroupTeamOfTheGroup } from "@/components/world-cup/wc-group-team-of-the-group";

const GROUP_IDS = "abcdefghijkl".split("");

export async function generateStaticParams() {
  return GROUP_IDS.map((id) => ({ id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const label = id.toUpperCase();
  return {
    title: `Group ${label} — World Cup 2026 | FlickStat`,
    description: `Group ${label} standings and all six fixtures for the 2026 FIFA World Cup.`,
  };
}

export default async function WcGroupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!GROUP_IDS.includes(id.toLowerCase())) notFound();

  const [detail, lineup] = await Promise.all([
    getWcGroupDetail(id.toLowerCase()),
    getWcGroupTopLineup(id.toLowerCase()),
  ]);

  if (!detail) notFound();

  return (
    <WcShell>
      <div className="mb-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-[13px] text-text-primary/50 hover:text-text-primary/80 transition-colors"
        >
          ← World Cup
        </Link>
        <h1 className="mt-4 text-3xl md:text-4xl font-black tracking-tight text-text-primary">
          Group {detail.group_label}
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-2 space-y-10 md:space-y-12">
          <GroupStandingsTable rows={detail.standings} />
          <GroupFixtures fixtures={detail.fixtures} />
        </div>
        <div className="lg:col-span-1">
          <WcGroupTeamOfTheGroup groupLabel={detail.group_label} players={lineup} />
        </div>
      </div>
    </WcShell>
  );
}

