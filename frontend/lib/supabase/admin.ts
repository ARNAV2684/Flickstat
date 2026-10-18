import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Service-role Supabase client — SERVER ONLY. Bypasses RLS, so never import
 * this into client code and never expose SUPABASE_SERVICE_ROLE_KEY to the
 * browser (it is NOT prefixed NEXT_PUBLIC). Used by admin actions like
 * results release / scoring, which must write past RLS and the kickoff lock.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "Missing SUPABASE_SERVICE_ROLE_KEY (or URL). Add it to .env.local (server-only).",
    );
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
