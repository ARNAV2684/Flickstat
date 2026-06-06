import type { Metadata } from "next";
import Link from "next/link";

import { WC_THEME } from "@/lib/constants/wc";

export async function generateStaticParams() {
  return "abcdefghijkl".split("").map((id) => ({ id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Group ${id.toUpperCase()} — World Cup 2026 | FlickStat`,
  };
}

export default async function WcGroupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div
      className="min-h-screen px-4 md:px-8 py-10"
      style={{ background: WC_THEME.bgDeep }}
    >
      <div className="mx-auto max-w-5xl">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-sm text-white/60 hover:text-white"
        >
          ← World Cup
        </Link>
        <h1 className="mt-6 text-3xl font-black text-white">
          Group {id.toUpperCase()}
        </h1>
        <p className="mt-3 text-sm text-white/50">
          Fixtures, standings and head-to-heads for this group are coming next.
        </p>
      </div>
    </div>
  );
}
