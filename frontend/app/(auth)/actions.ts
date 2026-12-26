"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/auth/site-url";

export type AuthFormState = {
  error?: string;
  success?: boolean;
};

/**
 * Origin used to build auth redirect URLs. Prefers the canonical
 * NEXT_PUBLIC_SITE_URL (see siteOrigin) so the PKCE verifier set here and the
 * /auth/callback that reads it stay on the same host; falls back to the
 * request origin for local dev where the env var is unset.
 */
async function getOrigin() {
  const h = await headers();
  const requestOrigin =
    h.get("origin") ??
    `${h.get("x-forwarded-proto") ?? "https"}://${
      h.get("x-forwarded-host") ?? h.get("host")
    }`;
  return siteOrigin(requestOrigin);
}

/** Only allow same-origin relative paths as the post-login destination. */
function sanitizeNext(value: FormDataEntryValue | null | undefined): string {
  const s = typeof value === "string" ? value : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

/** Magic-link sign in. Wired to useActionState in the login form. */
export async function signInWithMagicLink(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Enter your email address." };
  const next = sanitizeNext(formData.get("next"));

  const supabase = await createClient();
  const origin = await getOrigin();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error) return { error: error.message };
  return { success: true };
}

/** OAuth sign in (Google / Apple). Bound to a provider and used as a form action. */
export async function signInWithOAuth(
  provider: "google" | "apple",
  formData?: FormData,
): Promise<void> {
  const supabase = await createClient();
  const origin = await getOrigin();
  const next = sanitizeNext(formData?.get("next"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  if (data?.url) redirect(data.url);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

/**
 * Save the favourite league (and club) chosen during onboarding.
 *
 * The league is what the home page opens on, and the club is the one the account
 * page follows. Onboarding sets both and then moves on to `next`; the account
 * page sends `stay` instead, to update in place.
 *
 * Both are written as foreign keys to competitions/teams rather than codes or
 * names, so adding the Bundesliga later needs no change here, and a renamed
 * club does not orphan a preference.
 *
 * profiles carries a self-update RLS policy (auth.uid() = id), so this cannot
 * write to anyone else's row even if the id were tampered with — the update is
 * scoped by the session, not by anything the form sends.
 */
export async function saveFavourites(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const competitionId = String(formData.get("competition_id") ?? "").trim();
  const teamIdRaw = String(formData.get("team_id") ?? "").trim();
  const next = sanitizeNext(formData.get("next"));

  if (!competitionId) return { error: "Pick a league to continue." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase
    .from("profiles")
    .update({
      favourite_competition_id: competitionId,
      // The club is optional: someone may follow a league without a side, and
      // blocking onboarding on it would cost more than the field is worth.
      favourite_team_id: teamIdRaw || null,
    })
    .eq("id", user.id);

  if (error) return { error: error.message };

  if (formData.get("stay") === "1") {
    refresh();
    return { success: true };
  }
  redirect(next);
}
