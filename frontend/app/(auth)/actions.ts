"use server";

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
