"use server";

import { getUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export type ManagerIdResult = { ok: true } | { ok: false; error: string };

/**
 * FPL entry ids are plain positive integers, currently ~8 digits (about 11M
 * managers). 9 allows a decade of growth; anything longer is a paste of
 * something else — a league id with a suffix, a whole URL, a phone number.
 */
const MANAGER_ID_RE = /^\d{1,9}$/;

/**
 * Pull the entry id out of whatever the user pasted.
 *
 * People copy the URL, not the number — fantasy.premierleague.com/entry/123/event/7
 * is what the address bar gives them, and rejecting it would be us being fussy
 * about a detail we can resolve ourselves. Handles the bare id, the full URL,
 * and the /entry/<id> fragment; anything else falls through to validation.
 */
function extractManagerId(raw: string): string {
  const input = raw.trim();
  const fromUrl = input.match(/\/entry\/(\d+)/);
  return (fromUrl?.[1] ?? input).replace(/^\/+|\/+$/g, "");
}

/**
 * Link (or relink) the signed-in user's FPL team.
 *
 * Writes to profiles, the one row-per-user table. The update is scoped by
 * `auth.uid() = id` in RLS as well as the `.eq()` here, so a tampered request
 * cannot write to somebody else's row.
 *
 * The id is NOT verified against the FPL API yet — a typo that happens to be a
 * real entry silently links the wrong team. Worth a `GET /api/entry/<id>/`
 * check once the fantasy data layer exists and there is something to call.
 */
export async function saveFplManagerId(
  formData: FormData,
): Promise<ManagerIdResult> {
  const user = await getUser();
  // Middleware redirects signed-out users off /fantasy/connect, but a Server
  // Action is its own public endpoint — it has to check for itself.
  if (!user) return { ok: false, error: "You're not signed in." };

  const managerId = extractManagerId(String(formData.get("manager_id") ?? ""));

  if (!MANAGER_ID_RE.test(managerId)) {
    return {
      ok: false,
      error: "That doesn't look like an FPL team ID — it's the number in your team's URL.",
    };
  }

  const value = Number(managerId);
  if (value < 1) return { ok: false, error: "Enter a valid FPL team ID." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ fpl_manager_id: value })
    .eq("id", user.id);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** Unlink the FPL team. Clearing is a normal thing to want, not a support ticket. */
export async function clearFplManagerId(): Promise<ManagerIdResult> {
  const user = await getUser();
  if (!user) return { ok: false, error: "You're not signed in." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ fpl_manager_id: null })
    .eq("id", user.id);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
