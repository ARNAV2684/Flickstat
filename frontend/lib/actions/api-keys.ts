"use server";

import { getUser } from "@/lib/auth/dal";
import { issueKey } from "@/lib/viz/keys";

export type IssueKeyResult = { ok: true; key: string } | { ok: false; error: string };

/**
 * Make the signed-in user a new API key for the viz API and the MCP
 * connector, revoking their previous one. The key is returned once, here;
 * only its hash is stored.
 */
export async function issueApiKey(): Promise<IssueKeyResult> {
  const user = await getUser();
  if (!user || user.is_anonymous) return { ok: false, error: "Sign in to get an API key." };
  try {
    return { ok: true, key: await issueKey(user.id) };
  } catch {
    return { ok: false, error: "That didn't work. Please try again." };
  }
}
