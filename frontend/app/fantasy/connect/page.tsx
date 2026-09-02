import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ManagerIdForm } from "@/components/fantasy/manager-id-form";
import { getProfile, getUser } from "@/lib/auth/dal";

/**
 * Connect an FPL team.
 *
 * Sign-in is enforced twice on purpose. `proxy.ts` redirects here-bound
 * requests from signed-out users straight to /login, so nobody sees a form they
 * cannot submit; this page checks again because middleware is a routing
 * convenience, not a security boundary (and the Server Action behind the form
 * is its own entry point, so it checks a third time).
 *
 * noindex: nothing to rank, and an indexed page that redirects to /login is
 * worse than no page.
 */
export const metadata: Metadata = {
  title: "Connect your FPL team | FlickStat",
  robots: { index: false },
};

export default function ConnectPage() {
  return (
    <main className="mx-auto max-w-sm px-5 py-16">
      <Suspense fallback={<div className="h-72" />}>
        <ConnectContent />
      </Suspense>
    </main>
  );
}

async function ConnectContent() {
  const user = await getUser();
  if (!user) redirect("/login?next=/fantasy/connect");

  const profile = await getProfile();

  return (
    <>
      <div className="mb-7">
        <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[2.5px] text-accent/70">
          Fantasy
        </p>
        <h1 className="text-[24px] font-black tracking-tight text-text-primary/90">
          {profile?.fpl_manager_id ? "Your FPL team" : "Connect your FPL team"}
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-text-primary/45">
          {profile?.fpl_manager_id
            ? "Change the team your suggestions are built against, or disconnect it."
            : "Add your team ID and suggestions get made against the players you actually own."}
        </p>
      </div>

      <ManagerIdForm current={profile?.fpl_manager_id ?? null} />

      <div className="mt-8 text-center">
        <Link
          href="/fantasy"
          className="text-[13px] text-text-primary/40 transition-colors hover:text-text-primary/70"
        >
          Back to Fantasy
        </Link>
      </div>
    </>
  );
}
