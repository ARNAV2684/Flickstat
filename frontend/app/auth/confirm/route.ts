import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/auth/site-url";

/**
 * Magic-link confirmation. Verifies the emailed token_hash, then redirects.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  // Stay on the canonical host so the verified session cookie is readable.
  const base = siteOrigin(origin);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const rawNext = searchParams.get("next") ?? "/";
  const next =
    rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  if (token_hash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) return NextResponse.redirect(`${base}${next}`);
  }

  return NextResponse.redirect(
    `${base}/login?error=${encodeURIComponent("Link expired or invalid.")}`,
  );
}
