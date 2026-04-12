import { Suspense } from "react";
import { MatchesClient } from "./matches-client";

export default function MatchesPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-lg mx-auto px-4 py-5">
          <div className="text-center mb-5">
            <h1 className="text-[18px] font-black tracking-tight text-white/90 mb-0.5">
              Matches
            </h1>
            <p className="text-[11px] text-white/25 font-medium">
              EPL 2025/26 fixture calendar
            </p>
          </div>
          <div className="flex items-center justify-center py-16">
            <div className="w-5 h-5 border-2 border-white/10 border-t-white/40 rounded-full animate-spin" />
          </div>
        </div>
      }
    >
      <MatchesClient />
    </Suspense>
  );
}
