import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Supabase client for Server Components, Server Actions, and Route Handlers.
 *
 * Cookie-based auth session (via @supabase/ssr). This is separate from the
 * anon, no-store client in `lib/supabase/client.ts` used by the public static
 * pages — that one stays as-is.
 *
 * Always create a fresh client per request (cookies are request-scoped).
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // `setAll` was called from a Server Component. This can be ignored
            // when there is middleware (proxy.ts) refreshing the session.
          }
        },
      },
    },
  );
}
