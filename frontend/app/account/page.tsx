import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/actions";
import { getProfile, getUser } from "@/lib/auth/dal";
import { getProfileStats } from "@/lib/queries/predictions";

export const metadata: Metadata = {
  title: "Your profile · FlickStat",
  robots: { index: false },
};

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
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-6 px-5 py-12">
      <Suspense fallback={<div className="h-48" />}>
        <AccountContent />
      </Suspense>
    </main>
  );
}

async function AccountContent() {
  const user = await getUser();
  if (!user) redirect("/login?next=/account");

  const [profile, stats] = await Promise.all([
    getProfile(),
    getProfileStats(user.id),
  ]);

  const displayName = profile?.display_name ?? profile?.username ?? "You";
  const specialist = stats.specialist_dimension
    ? SPECIALIST_TITLES[stats.specialist_dimension] ?? null
    : null;
  const hasPlayed = stats.matches_played > 0;

  return (
    <>
      <header>
        <h1 className="text-[22px] font-semibold text-white">{displayName}</h1>
        <p className="text-[13px] text-white/45">{user.email}</p>
      </header>

      {/* Tactical CV */}
      <section>
        <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[2px] text-white/35">
          Tactical CV
        </p>
        {hasPlayed ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <StatTile
                label="Global rank"
                value={stats.rank ? `#${stats.rank}` : "—"}
              />
              <StatTile label="Total points" value={Math.round(stats.total_points).toString()} />
              <StatTile
                label="Tactical accuracy"
                value={stats.accuracy == null ? "—" : `${Math.round(stats.accuracy)}%`}
              />
              <StatTile label="Matches predicted" value={stats.matches_played.toString()} />
            </div>

            {(specialist || stats.called_it > 0) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {specialist && (
                  <Badge>
                    {specialist}
                    <span className="ml-1.5 text-white/45">
                      {stats.specialist_accuracy}%
                    </span>
                  </Badge>
                )}
                {stats.called_it > 0 && (
                  <Badge>
                    Called It ×{stats.called_it}
                  </Badge>
                )}
              </div>
            )}
            <Link
              href="/worldcup/leaderboard"
              className="mt-3 inline-block text-[13px] text-white/55 underline underline-offset-4 hover:text-white/85"
            >
              View leaderboard →
            </Link>
          </>
        ) : (
          <div className="rounded-[var(--radius-card)] border border-white/[0.06] bg-white/[0.018] p-5 text-[14px] text-white/55">
            No scored matches yet. Predict a match — your accuracy, rank, and titles
            build up here as results come in.
          </div>
        )}
      </section>

      {/* Account details */}
      <section>
        <dl className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-white/[0.018] p-5">
          <Row label="Username" value={profile?.username ?? "Not set"} />
          <Row label="User ID" value={user.id} mono />
        </dl>
      </section>

      <form action={signOut}>
        <button
          type="submit"
          className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-[14px] font-medium text-white transition hover:bg-white/[0.06]"
        >
          Sign out
        </button>
      </form>
    </>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.018] p-4">
      <div className="font-mono text-[24px] font-extrabold leading-none text-white">
        {value}
      </div>
      <div className="mt-1.5 text-[11px] uppercase tracking-wide text-white/40">
        {label}
      </div>
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-amber-400/30 bg-amber-400/[0.08] px-3 py-1 text-[12px] font-semibold text-amber-200">
      {children}
    </span>
  );
}

function Row({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-[12px] uppercase tracking-wide text-white/40">{label}</dt>
      <dd
        className={`text-[14px] text-white/85 ${mono ? "font-mono text-[12px]" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}
