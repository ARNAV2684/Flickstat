import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/auth/site-url";

/**
 * Auth callback for both flows:
 *  - PKCE `code` (default email template, OAuth) → exchangeCodeForSession
 *  - `token_hash` + `type` (token-hash email template)  → verifyOtp
 * On success, first-time users (no favourite league yet) are sent to /welcome to pick
 * one; everyone else goes to `next` (same-origin only).
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  // Redirect on the canonical host so the session cookie just set by
  // exchangeCodeForSession (host-only) is the one the next request reads.
  const base = siteOrigin(origin);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const rawNext = searchParams.get("next") ?? "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  // Nothing to exchange — a bare hit on the callback (e.g. a crawler or a
  // reload after the params were stripped). Send them to /login cleanly
  // instead of letting the exchange path throw a 500.
  if (!code && !(tokenHash && type)) {
    return NextResponse.redirect(`${base}/login`);
  }

  const supabase = await createClient();

  let signedIn = false;
  try {
    if (code) {
      signedIn = !(await supabase.auth.exchangeCodeForSession(code)).error;
    } else if (tokenHash && type) {
      signedIn = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
    }
  } catch {
    // Network/transient failure mid-exchange — fall through to the error
    // redirect below rather than surfacing a 500.
    signedIn = false;
  }

  if (signedIn) {
    return NextResponse.redirect(`${base}${await destination(supabase, next)}`);
  }

  return NextResponse.redirect(
    `${base}/login?error=${encodeURIComponent("Could not sign you in. Try a fresh link.")}`,
  );
}

/** First-timers (no favourite league) → /welcome; otherwise the requested next. */
async function destination(
  supabase: SupabaseClient,
  next: string,
): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return next;
  const { data: profile } = await supabase
    .from("profiles")
    .select("favourite_competition_id")
    .eq("id", user.id)
    .maybeSingle();
  // The gate used to be a username, which existed for the World Cup
  // prediction leaderboard. Nothing in club football displays one, so the
  // question that actually earns a screen is which league to open on.
  if (!profile?.favourite_competition_id) {
    return `/welcome?next=${encodeURIComponent(next)}`;
  }
  return next;
}
