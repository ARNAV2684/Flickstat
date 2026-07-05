import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getProfile, getUser } from "@/lib/auth/dal";
import { UsernameForm } from "@/components/auth/username-form";

export const metadata: Metadata = {
  title: "Choose your username · FlickStat",
  robots: { index: false },
};

export default function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <Suspense fallback={<div className="h-64" />}>
          <WelcomeContent searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function WelcomeContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getUser();
  if (!user) redirect("/login");

  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const profile = await getProfile();
  // Already has a username → nothing to do here.
  if (profile?.username) redirect(safeNext);

  const suggested = (user.email?.split("@")[0] ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);

  return (
    <>
      <div className="mb-6 text-center">
        <Link
          href="/"
          aria-label="FlickStat home"
          className="mb-6 inline-flex items-center justify-center"
        >
          <Image src="/logo.png" alt="FlickStat" width={56} height={56} priority />
        </Link>
        <h1 className="text-[22px] font-semibold text-text-primary">Pick your username</h1>
        <p className="mt-2 text-[14px] text-text-primary/55">
          One last step — choose the handle you&apos;ll compete under.
        </p>
      </div>
      <UsernameForm suggested={suggested} next={safeNext} />
    </>
  );
}
