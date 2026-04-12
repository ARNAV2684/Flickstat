import { Suspense } from "react";
import { HomeContent } from "./home-content";

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="max-w-lg mx-auto px-4 py-5">
          <div className="text-center mb-6">
            <h1 className="text-[22px] font-black tracking-tight mb-0.5">
              <span className="text-accent">flick</span>
              <span className="text-white/90">stat</span>
            </h1>
            <p className="text-[12px] text-white/30 font-medium">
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
