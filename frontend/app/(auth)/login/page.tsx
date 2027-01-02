import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { getUser } from "@/lib/auth/dal";
import logoDark from "@/public/logo.png";
import logoLight from "@/public/logo-light.png";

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
          <Link
            href="/"
            aria-label="FlickStat home"
            className="mb-6 inline-flex items-center justify-center"
          >
            {/* Same theme swap as the header: the cream panel in logo.png
                disappears on a light page. */}
            <Image
              src={logoDark}
              alt="FlickStat"
              width={56}
              height={56}
              priority
              className="hidden dark:block"
            />
            <Image
              src={logoLight}
              alt="FlickStat"
              width={56}
              height={56}
              priority
              className="block dark:hidden"
            />
          </Link>
          <h1 className="text-title-large text-text-primary">
            Sign in to FlickStat
          </h1>
          <p className="mt-2 text-body-medium text-text-primary/55">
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
