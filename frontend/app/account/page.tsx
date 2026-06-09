import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/(auth)/actions";
import { getProfile, getUser } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Account · FlickStat",
  robots: { index: false },
};

export default function AccountPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-6 px-5 py-16">
      <h1 className="text-[22px] font-semibold text-white">Your account</h1>
      <Suspense fallback={<div className="h-48" />}>
        <AccountContent />
      </Suspense>
    </main>
  );
}

async function AccountContent() {
  const user = await getUser();
  if (!user) redirect("/login?next=/account");

  const profile = await getProfile();

  return (
    <>
      <dl className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-white/[0.018] p-5">
        <Row label="Email" value={user.email ?? "—"} />
        <Row label="Display name" value={profile?.display_name ?? "—"} />
        <Row label="Username" value={profile?.username ?? "Not set"} />
        <Row label="User ID" value={user.id} mono />
      </dl>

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
      <dt className="text-[12px] uppercase tracking-wide text-white/40">
        {label}
      </dt>
      <dd
        className={`text-[14px] text-white/85 ${mono ? "font-mono text-[12px]" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}
