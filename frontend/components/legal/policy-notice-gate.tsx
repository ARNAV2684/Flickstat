import { getUser } from "@/lib/auth/dal";
import { hasAcceptedPolicies } from "@/lib/policies";
import { PolicyNotice } from "./policy-notice";

/**
 * Mounts the policy notice only for signed-in users who haven't accepted the
 * current policies (anonymous Supabase sessions count as not signed in).
 *
 * Reads cookies (dynamic), so the layout wraps it in <Suspense>, the same way
 * it does LoginPromptGate.
 */
export async function PolicyNoticeGate() {
  const user = await getUser();
  if (!user || user.is_anonymous) return null;
  if (hasAcceptedPolicies(user.user_metadata)) return null;
  return <PolicyNotice />;
}
