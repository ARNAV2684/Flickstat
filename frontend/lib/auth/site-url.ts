/**
 * Canonical site origin for auth redirects (returned without a trailing slash).
 *
 * Why this exists: Supabase auth cookies — including the PKCE *code-verifier*
 * written when a sign-in begins — are host-only (no `Domain` attribute). The
 * verifier and the `/auth/callback` handler that consumes it MUST run on the
 * same host, or the verifier cookie isn't sent and `exchangeCodeForSession`
 * fails before it even reaches Supabase's `/token` endpoint — the user lands
 * back on `/login` and no session is ever established.
 *
 * In production the app is canonical on `www.flickstat.com` while the apex
 * `flickstat.com` 307-redirects there (preserving path + query). Deriving the
 * redirect origin from the incoming request therefore splits the flow across
 * apex ↔ www and silently drops the cookie. Pinning every auth redirect to one
 * host via `NEXT_PUBLIC_SITE_URL` keeps the whole flow inside a single cookie
 * jar.
 *
 * Local dev: leave `NEXT_PUBLIC_SITE_URL` unset so `fallback` (the request
 * origin, e.g. http://localhost:3000) is used instead.
 */
export function siteOrigin(fallback: string): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  return (configured ?? fallback).replace(/\/+$/, "");
}
