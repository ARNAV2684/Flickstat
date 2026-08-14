import { Suspense } from "react";
import type { Metadata } from "next";
import { WcShell } from "@/components/wc/wc-shell";
import { WcHubContent } from "./wc-hub-content";

export const metadata: Metadata = {
  title: "World Cup 2026 — Spain Champions | FlickStat",
  description:
    "FlickStat's 2026 FIFA World Cup hub: Spain's title run, all 12 groups, the full knockout bracket, squads, legends and match analysis.",
  openGraph: {
    title: "FlickStat — World Cup 2026",
    description:
      "Spain's title run, groups, bracket, squads, legends and match analysis for the 2026 FIFA World Cup.",
    type: "website",
  },
};

export default function Home() {
  return (
    <Suspense
      fallback={
        <WcShell>
          <div className="flex items-center justify-center py-24">
            <div className="w-5 h-5 border-2 border-text-primary/10 border-t-text-primary/40 rounded-full animate-spin" />
          </div>
        </WcShell>
      }
    >
      <WcHubContent />
    </Suspense>
  );
}
