"use server";

import { getUser } from "@/lib/auth/dal";
import { POLICIES_VERSION, type PolicyMetadata } from "@/lib/policies";
import { createClient } from "@/lib/supabase/server";

export type AcceptPoliciesResult = { ok: true } | { ok: false; error: string };

/**
 * Record that the signed-in user accepted the current policies.
 *
 * Kept in the auth user's metadata rather than on `profiles`, because every
 * profile row is publicly readable. It follows the account, so accepting on
 * one device covers the others.
 */
export async function acceptPolicies(): Promise<AcceptPoliciesResult> {
  const user = await getUser();
  if (!user || user.is_anonymous) {
    return { ok: false, error: "You're not signed in." };
  }

  const accepted: PolicyMetadata = {
    policies_accepted_version: POLICIES_VERSION,
    policies_accepted_at: new Date().toISOString(),
  };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: accepted });

  if (error) return { ok: false, error: "That didn't save. Please try again." };
  return { ok: true };
}
