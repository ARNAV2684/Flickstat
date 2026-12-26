import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/actions";
import { getProfile, getUser } from "@/lib/auth/dal";
import { getProfileStats, getMyPredictions, type MyPrediction } from "@/lib/queries/predictions";
import { ProfileAvatar } from "@/components/account/avatar";
import { FplTeamSection } from "@/components/account/fpl-team-section";
import { UsernameEditor } from "@/components/account/username-editor";

export const metadata: Metadata = {
  title: "Your profile · FlickStat",
  robots: { index: false },
};

// The prediction game is switched off on this page for now: the rank badge, the
// Tactical CV, "Your predictions" and the leaderboard link. Set to true to bring
// them back.
const SHOW_PREDICTIONS: boolean = false;

const SPECIALIST_TITLES: Record<string, string> = {
  shots_on_target: "Clinical Eye",
  possession: "Tempo Reader",
  flanks: "Flank Hawk",
  shot_map: "Shot Reader",
  pass_links: "Link Reader",
  formation: "Shape Caller",
};

export default function AccountPage() {
  return (
    <main className="mx-auto max-w-md px-5 py-10 sm:py-12">
      <Suspense fallback={<div className="h-48" />}>
        <AccountContent />
      </Suspense>
    </main>
  );
}

async function AccountContent() {
  const user = await getUser();
  if (!user) redirect("/login?next=/account");

  const [profile, stats, predictions] = await Promise.all([
    getProfile(),
    SHOW_PREDICTIONS ? getProfileStats(user.id) : null,
    SHOW_PREDICTIONS ? getMyPredictions(user.id) : [],
  ]);

  const displayName = profile?.display_name ?? profile?.username ?? "You";
  const specialist = stats?.specialist_dimension
    ? SPECIALIST_TITLES[stats.specialist_dimension] ?? null
    : null;
  const hasPlayed = stats != null && stats.matches_played > 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.02] p-6">
        <div
          className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-orange-100 dark:bg-orange-500/[0.12] blur-3xl"
          aria-hidden
        />
        <div className="relative flex items-center gap-4">
          <ProfileAvatar
            avatarUrl={profile?.avatar_url ?? null}
            name={displayName}
            size={64}
            className="ring-2 ring-text-primary/10"
          />
          <div className="min-w-0">
            <h1 className="truncate text-title-large text-text-primary">
              {displayName}
            </h1>
            <p className="mt-0.5 truncate text-body-medium text-text-primary/50">
              {profile?.username ? `@${profile.username}` : user.email}
            </p>
            {profile?.username && (
              <p className="truncate text-body-small text-text-primary/35">{user.email}</p>
            )}
          </div>
        </div>

        {stats && hasPlayed && stats.rank && (
          <div className="relative mt-5 flex items-center gap-2">
            <span className="rounded-full bg-orange-100 dark:bg-orange-500/15 px-2.5 py-1 text-stat-xs text-orange-500">
              #{stats.rank}
            </span>
            <span className="text-body-medium text-text-primary/55">
              on the global leaderboard
            </span>
          </div>
        )}
      </section>

      {/* Tactical CV */}
      {stats && (
        <section>
          <p className="mb-2.5 text-eyebrow text-text-primary/35">
            Tactical CV
          </p>
          {hasPlayed ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <StatTile
                  label="Global rank"
                  value={stats.rank ? `#${stats.rank}` : "—"}
                />
                <StatTile
                  label="Total points"
                  value={Math.round(stats.total_points).toString()}
                />
                <StatTile
                  label="Tactical accuracy"
                  value={stats.accuracy == null ? "—" : `${Math.round(stats.accuracy)}%`}
                />
                <StatTile
                  label="Matches predicted"
                  value={stats.matches_played.toString()}
                />
              </div>

              {(specialist || stats.called_it > 0) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {specialist && (
                    <Badge>
                      {specialist}
                      <span className="ml-1.5 text-text-primary/45">
                        {stats.specialist_accuracy}%
                      </span>
                    </Badge>
                  )}
                  {stats.called_it > 0 && <Badge>Called It ×{stats.called_it}</Badge>}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5 text-body-medium text-text-primary/55">
              No scored matches yet. Predict a match — your accuracy, rank, and
              titles build up here as results come in.
            </div>
          )}
        </section>
      )}

      {/* Your predictions — tap any to see prediction vs what happened */}
      {SHOW_PREDICTIONS && predictions.length > 0 && (
        <section>
          <p className="mb-2.5 text-eyebrow text-text-primary/35">
            Your predictions
          </p>
          <div className="flex flex-col gap-2">
            {predictions.map((p) => (
              <PredictionRow key={p.match_no} p={p} />
            ))}
          </div>
        </section>
      )}

      {/* Its own boundary: it may have to ask FPL for the names. */}
      {profile?.fpl_manager_id && (
        <Suspense fallback={null}>
          <FplTeamSection managerId={profile.fpl_manager_id} />
        </Suspense>
      )}

      {/* Username — claim or change */}
      <section className="rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] p-5">
        <UsernameEditor current={profile?.username ?? null} />
      </section>

      {/* Actions */}
      <div className="flex flex-col gap-3">
        {SHOW_PREDICTIONS && (
          <Link
            href="/worldcup/leaderboard"
            className="flex items-center justify-between rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] px-5 py-4 text-label-medium text-text-primary/85 transition hover:bg-text-primary/[0.03]"
          >
            <span>View leaderboard</span>
            <span aria-hidden className="text-text-primary/40">
              →
            </span>
          </Link>
        )}

        <form action={signOut}>
          <button
            type="submit"
            className="w-full rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] px-5 py-3.5 text-label-medium text-text-primary/70 transition hover:border-red-500/30 hover:bg-red-500/[0.06] hover:text-red-300"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-text-primary/[0.06] bg-text-primary/[0.018] p-4">
      <div className="text-stat-medium text-text-primary">
        {value}
      </div>
      <div className="mt-1.5 text-eyebrow text-text-primary/40">
        {label}
      </div>
    </div>
  );
}

function PredictionRow({ p }: { p: MyPrediction }) {
  const scored = p.status === "scored";
  const kickedOff = p.kicked_off;

  // Right-side state: scored → points; locked (kicked off, awaiting release);
  // open (still editable before kickoff).
  let right: React.ReactNode;
  if (scored) {
    right = (
      <span className="text-stat-small text-text-primary">
        {p.total_score == null ? "—" : Math.round(p.total_score)}
        <span className="ml-1 text-body-small text-text-primary/40">pts</span>
      </span>
    );
  } else if (kickedOff) {
    right = <span className="text-body-small text-text-primary/40">Awaiting results</span>;
  } else {
    right = <span className="text-body-small text-amber-300/80">Open · editable</span>;
  }

  return (
    <Link
      href={`/worldcup/match/${p.match_no}/predict`}
      className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] px-4 py-3 transition hover:bg-text-primary/[0.03]"
    >
      <span className="min-w-0">
        <span className="block truncate text-body-medium text-text-primary/90">{p.label}</span>
        <span className="text-eyebrow text-text-primary/35">
          {scored ? "Tap to see your prediction vs actual" : `Match ${p.match_no}`}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        {right}
        <span aria-hidden className="text-text-primary/30">→</span>
      </span>
    </Link>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-amber-400/30 bg-amber-400/[0.08] px-3 py-1 text-label-small text-amber-200">
      {children}
    </span>
  );
}
