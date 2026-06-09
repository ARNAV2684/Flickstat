import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { getUser } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Sign in · FlickStat",
  robots: { index: false },
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-[22px] font-semibold text-white">
            Sign in to FlickStat
          </h1>
          <p className="mt-2 text-[14px] text-white/55">
            Make your pre-match predictions and climb the leaderboard.
          </p>
        </div>
        <Suspense fallback={<div className="h-64" />}>
          <LoginContent searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const user = await getUser();
  if (user) redirect(safeNext);

  return <LoginForm providerError={error} next={safeNext} />;
}
