import { Suspense } from "react";
import { HomeContent } from "./leagues/premier-league/home-content";

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-5 md:py-8">
          <div className="text-center mb-6 md:mb-10">
            <h1 className="text-[22px] md:text-[28px] font-black tracking-tight mb-0.5">
              <span className="text-accent">flick</span>
              <span className="text-white/90">stat</span>
            </h1>
            <p className="text-[12px] md:text-[13px] text-white/30 font-medium">
              Stats that hit different.
            </p>
          </div>
          <div className="flex items-center justify-center py-16">
            <div className="w-5 h-5 border-2 border-white/10 border-t-white/40 rounded-full animate-spin" />
          </div>
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
