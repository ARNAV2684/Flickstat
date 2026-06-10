import Link from "next/link";
import { getProfile } from "@/lib/auth/dal";
import { ProfileAvatar } from "@/components/account/avatar";

/**
 * Auth-aware slot for the right side of the header.
 *
 *   signed in  → avatar (Google photo, else an initial) linking to /account
 *   signed out → a "Sign in" pill linking to /login
 *
 * Reads cookies (dynamic), so callers MUST wrap it in <Suspense>. Under
 * cacheComponents the static shell renders <AccountNavFallback/> first and
 * this streams in at request time, keeping pages partially-prerendered.
 */
export async function AccountNav() {
  const profile = await getProfile();

  if (!profile) {
    return (
      <Link
        href="/login"
        className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-white/[0.06]"
      >
        Sign in
      </Link>
    );
  }

  const name = profile.display_name ?? profile.username ?? "You";

  return (
    <Link
      href="/account"
      aria-label="Your account"
      title={name}
      className="flex items-center"
    >
      <ProfileAvatar
        avatarUrl={profile.avatar_url}
        name={name}
        size={32}
        className="ring-1 ring-white/[0.12] transition hover:ring-white/30"
      />
    </Link>
  );
}

/** Neutral placeholder shown while the auth state streams in. */
export function AccountNavFallback() {
  return (
    <div
      className="h-8 w-8 rounded-full bg-white/[0.04] ring-1 ring-white/[0.08]"
      aria-hidden
    />
  );
}
