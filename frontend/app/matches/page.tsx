import { Suspense } from "react";
import { MatchesClient } from "./matches-client";

export default function MatchesPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-5">
          <div className="text-center mb-5">
            <h1 className="text-[18px] font-black tracking-tight text-text-primary/90 mb-0.5">
              Matches
            </h1>
            <p className="text-[11px] text-text-primary/25 font-medium">
              EPL 2025/26 fixture calendar
            </p>
          </div>
          <div className="flex items-center justify-center py-16">
            <div className="w-5 h-5 border-2 border-text-primary/10 border-t-text-primary/40 rounded-full animate-spin" />
          </div>
        </div>
      }
    >
      <MatchesClient />
    </Suspense>
  );
}
