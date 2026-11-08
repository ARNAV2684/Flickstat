import { getUser } from "@/lib/auth/dal";
import { LoginPrompt } from "./login-prompt";

/**
 * Mounts the sign-in prompt only for visitors who aren't signed in (anonymous
 * Supabase sessions count as not signed in). Signed-in users never get the
 * component, so their page views aren't tracked either.
 *
 * Reads cookies (dynamic), so the layout wraps it in <Suspense>, the same way
 * it does AccountNav.
 */
export async function LoginPromptGate() {
  const user = await getUser();
  if (user && !user.is_anonymous) return null;
  return <LoginPrompt />;
}
