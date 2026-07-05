import { Suspense } from "react";
import { WcShell } from "@/components/world-cup/wc-shell";
import { WcHubContent } from "./wc-hub-content";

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
