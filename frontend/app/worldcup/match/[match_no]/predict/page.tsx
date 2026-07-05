import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getUser } from "@/lib/auth/dal";
import { getWcMatch } from "@/lib/queries/wc/matches";
import {
  getMatchActuals,
  getMatchLineups,
  getMatchWindow,
  getMyEntry,
  getNationMatchColours,
} from "@/lib/queries/predictions";
import { earlyOpen, lineupsOpen } from "@/types/prediction";
import { PredictForm } from "@/components/predict/predict-form";
import { PredictionResults } from "@/components/predict/prediction-results";

export const metadata: Metadata = {
  title: "Predict · World Cup 2026 | FlickStat",
  robots: { index: false },
};

/** Prerender all 104 match numbers, mirroring the parent match route. */
export async function generateStaticParams() {
  return Array.from({ length: 104 }, (_, i) => ({ match_no: `${i + 1}` }));
}

export default function PredictPage({
  params,
}: {
  params: Promise<{ match_no: string }>;
}) {
  return (
    <main className="mx-auto max-w-lg px-4 py-6">
      <Suspense fallback={<div className="h-screen" />}>
        <PredictContent params={params} />
      </Suspense>
    </main>
  );
}

async function PredictContent({
  params,
}: {
  params: Promise<{ match_no: string }>;
}) {
  const { match_no } = await params;
  const n = Number(match_no);
  if (!Number.isInteger(n) || n < 1 || n > 104) notFound();

  const [match, window] = await Promise.all([getWcMatch(n), getMatchWindow(n)]);
  if (!match || !window) notFound();

  const backHref = `/worldcup/match/${n}`;

  // Knockout teams not resolved yet.
  if (!match.home || !match.away) {
    return (
      <Shell title="Predict" backHref={backHref}>
        <Notice>Teams aren&apos;t confirmed for this match yet — check back once the bracket fills in.</Notice>
      </Shell>
    );
  }

  const homeName = match.home.country_name;
  const awayName = match.away.country_name;

  // Anyone can play; sign-in is required only at Submit (handled in the form).
  // Load entry (if signed in) + actuals so we can pick the right state.
  const user = await getUser();
  const [{ homeColor, awayColor }, existing, actuals, lineups] = await Promise.all([
    getNationMatchColours(match.home.lens_wc_team_id, match.away.lens_wc_team_id),
    user ? getMyEntry(n) : Promise.resolve(null),
    getMatchActuals(n),
    getMatchLineups(n),
  ]);

  // 1) Results released for this user's entry → prediction vs actual.
  if (existing && existing.entry.status === "scored") {
    return (
      <Shell title={`${homeName} vs ${awayName}`} backHref={backHref}>
        <PredictionResults
          home={{ name: homeName, color: homeColor }}
          away={{ name: awayName, color: awayColor }}
          totalScore={existing.entry.total_score}
          banker={existing.entry.banker_dimension}
          items={existing.items}
          actuals={actuals}
        />
      </Shell>
    );
  }

  // 2) Predictions open → editable form.
  if (earlyOpen(window)) {
    return (
      <Shell title={`${homeName} vs ${awayName}`} backHref={backHref}>
        <PredictForm
          matchNo={n}
          home={{ name: homeName, color: homeColor, badge: match.home.badge_url }}
          away={{ name: awayName, color: awayColor, badge: match.away.badge_url }}
          isAuthed={!!user}
          lineupsOpen={lineupsOpen(window)}
          players={lineups}
          existingItems={existing?.items ?? []}
          existingBanker={existing?.entry.banker_dimension ?? null}
        />
      </Shell>
    );
  }

  // 3) Locked, results not yet released.
  return (
    <Shell title={`${homeName} vs ${awayName}`} backHref={backHref}>
      <Notice>
        {existing
          ? "Your prediction is locked in. Results will appear here once they're released."
          : "Predictions are locked for this match (kickoff has passed)."}
      </Notice>
    </Shell>
  );
}

function Shell({
  title,
  backHref,
  children,
}: {
  title: string;
  backHref: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="mb-5">
        <Link
          href={backHref}
          className="text-[13px] text-text-primary/45 hover:text-text-primary/80 transition-colors"
        >
          ← Back to match
        </Link>
        <h1 className="mt-2 text-[20px] font-bold text-text-primary">{title}</h1>
        <p className="text-[13px] text-text-primary/45">Predict how the game will look. Locks at kickoff.</p>
      </div>
      {children}
    </>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5 text-[14px] text-text-primary/70">
      {children}
    </div>
  );
}
