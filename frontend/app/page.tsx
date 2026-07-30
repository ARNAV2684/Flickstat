import { Suspense } from "react";
import type { Metadata } from "next";
import { HomeContent } from "./home-content";

export const metadata: Metadata = {
  title: "FlickStat — Premier League Stats That Hit Different",
  description:
    "Advanced Premier League analytics on FlickStat — shot maps, xG splits, heatmaps, gameweek leaders, the title race and the golden boot for the 2025/26 season.",
  openGraph: {
    title: "FlickStat — Premier League",
    description:
      "Shot maps, xG, heatmaps and gameweek leaders for the Premier League.",
  },
};

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-5 md:py-8">
          <div className="text-center mb-6 md:mb-10">
            <h1 className="text-[22px] md:text-[28px] font-black tracking-tight mb-0.5">
              <span className="text-accent">flick</span>
              <span className="text-text-primary/90">stat</span>
            </h1>
            <p className="text-[12px] md:text-[13px] text-text-primary/30 font-medium">
              Stats that hit different.
            </p>
          </div>
          <div className="flex items-center justify-center py-16">
            <div className="w-5 h-5 border-2 border-text-primary/10 border-t-text-primary/40 rounded-full animate-spin" />
          </div>
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
