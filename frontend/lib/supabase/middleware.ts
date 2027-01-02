import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Refreshes the Supabase auth session on each request and propagates the
 * refreshed cookies onto the response. Called from `proxy.ts`.
 *
 * Returns the user alongside the response so route gating in `proxy.ts` can
 * reuse the `getUser()` this already performs, rather than paying for a second
 * round trip to Supabase on every request.
 *
 * The client comes back too, for the one route in `proxy.ts` that has to read a
 * profile row before it can route. A query may rotate the token, which replaces
 * the response, so the response is handed over as a getter: call `getResponse()`
 * at the moment of returning, never before a query.
 *
 * IMPORTANT (per @supabase/ssr docs): do not run any logic between
 * `createServerClient` and `supabase.auth.getUser()`, and return the
 * `supabaseResponse` object as-is so the session cookies stay in sync. If a
 * caller redirects instead of returning it, it must copy the cookies across —
 * see `redirectWithSession` below.
 */
export async function updateSession(request: NextRequest): Promise<{
  getResponse: () => NextResponse;
  supabase: SupabaseClient;
  user: User | null;
}> {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Refresh the token. Do not add code between this and the line above.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { getResponse: () => supabaseResponse, supabase, user };
}

/**
 * Redirect while keeping whatever cookies the session refresh just wrote.
 *
 * `NextResponse.redirect` starts from an empty cookie jar, so returning one
 * straight out of the middleware would throw away a token Supabase had just
 * rotated — the next request would then arrive with the stale one. Copying the
 * cookies over keeps the refresh and the redirect from cancelling each other.
 */
export function redirectWithSession(
  url: URL,
  sessionResponse: NextResponse,
): NextResponse {
  const redirect = NextResponse.redirect(url);
  for (const cookie of sessionResponse.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  return redirect;
}
