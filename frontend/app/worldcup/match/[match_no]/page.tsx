import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

/** Prerender all 104 match numbers so the route is static (matches the
 *  group/bracket placeholder pattern). The real match page — lineups,
 *  shot/pass/heat maps, live score — comes later (post-kickoff data). */
export async function generateStaticParams() {
  return Array.from({ length: 104 }, (_, i) => ({ match_no: `${i + 1}` }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ match_no: string }>;
}): Promise<Metadata> {
  const { match_no } = await params;
  return { title: `Match ${match_no} — World Cup 2026 | FlickStat` };
}

export default async function WcMatchPage({
  params,
}: {
  params: Promise<{ match_no: string }>;
}) {
  const { match_no } = await params;
  const n = Number(match_no);
  if (!Number.isInteger(n) || n < 1 || n > 104) notFound();

  return (
    <div className="px-4 md:px-8 py-10">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-[13px] text-white/50 hover:text-white/80 transition-colors"
        >
          ← World Cup
        </Link>
        <h1 className="mt-4 text-3xl font-black text-white">Match {n}</h1>
        <p className="mt-3 text-sm text-white/50">
          The full match page — lineups, shot &amp; pass maps, heatmaps, momentum
          and live score — arrives once the tournament kicks off.
        </p>
      </div>
    </div>
  );
}
