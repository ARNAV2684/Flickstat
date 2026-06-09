"use server";

import { getUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export type UsernameResult = { ok: true } | { ok: false; error: string };

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

/** Claim/update the signed-in user's username (unique, lowercase handle). */
export async function setUsername(formData: FormData): Promise<UsernameResult> {
  const user = await getUser();
  if (!user) return { ok: false, error: "You're not signed in." };

  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase();

  if (!USERNAME_RE.test(username)) {
    return {
      ok: false,
      error: "3–20 characters: lowercase letters, numbers, or underscore.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ username })
    .eq("id", user.id);

  if (error) {
    if (error.code === "23505") return { ok: false, error: "That username is taken." };
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
