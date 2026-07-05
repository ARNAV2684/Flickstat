import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getUser } from "@/lib/auth/dal";
import { isAdminEmail } from "@/lib/auth/is-admin";
import { ReleaseControl } from "@/components/admin/release-control";
import { ScoreMatchControl } from "@/components/admin/score-match-control";
import { BuildActualsControl } from "@/components/admin/build-actuals-control";
import { BuildWhoscoredControl } from "@/components/admin/build-whoscored-control";

export const metadata: Metadata = {
  title: "Admin · Release results",
  robots: { index: false },
};

export default function AdminResultsPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="mb-5 text-[20px] font-bold text-text-primary">Admin · Results</h1>
      <Suspense fallback={<div className="h-40" />}>
        <Gate />
      </Suspense>
    </main>
  );
}

async function Gate() {
  const user = await getUser();
  if (!isAdminEmail(user?.email)) notFound();
  return (
    <div className="flex flex-col gap-4">
      <ScoreMatchControl />
      <details className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.012] p-3">
        <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[2px] text-text-primary/35">
          Advanced · per-dimension controls
        </summary>
        <div className="mt-3 flex flex-col gap-4">
          <BuildActualsControl />
          <BuildWhoscoredControl />
          <ReleaseControl />
        </div>
      </details>
    </div>
  );
}
