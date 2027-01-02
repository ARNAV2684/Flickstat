"use server";

import { updateTag } from "next/cache";
import { getUser } from "@/lib/auth/dal";
import { FplApiError, getEntry } from "@/lib/fpl";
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
 * Make this browser forget where `/fantasy` leads. Call after a successful
 * write to `fpl_manager_id`.
 *
 * `proxy.ts` redirects `/fantasy` by whether a team is linked, and the client
 * router remembers a prefetched redirect for five minutes. Without this, the
 * next tap on Fantasy after linking opens on the connect page's skeleton before
 * the server corrects it. `router.refresh()` is no help: it keeps remembered
 * routes and drops only the data inside them.
 *
 * The tag is on no cache entry, on purpose. Expiring ANY tag in a Server Action
 * tells the browser to drop its whole router cache, which is the part we need.
 * `revalidatePath("/fantasy")` would do that too, but it would also expire the
 * prerendered pitch and its carousel for every visitor each time anybody links
 * a team.
 */
function forgetFantasyRedirect(userId: string) {
  updateTag(`fpl-link-${userId}`);
}

/**
 * Link (or relink) the signed-in user's FPL team.
 *
 * Writes to profiles, the one row-per-user table. The update is scoped by
 * `auth.uid() = id` in RLS as well as the `.eq()` here, so a tampered request
 * cannot write to somebody else's row.
 *
 * THE ID IS VERIFIED AGAINST FPL BEFORE IT IS SAVED. Without this, a mistyped
 * digit is accepted here and only fails at /fantasy/team, a page away, as
 * "FPL doesn't recognise that team ID" — a correct diagnosis delivered in the
 * one place the user cannot act on it. The check belongs at the point of entry,
 * where the field they got wrong is still on screen.
 *
 * A DOWN API DOES NOT BLOCK THE SAVE, and that asymmetry is deliberate. Only a
 * 404 — FPL answering, and saying no such entry — is treated as a wrong id.
 * A timeout or a 5xx proves nothing about the number the user typed, and
 * refusing to link a team because FPL is having a bad afternoon would be us
 * inventing an outage of our own. The id is saved, and /fantasy/team's
 * `unavailable` state handles the rest.
 *
 * It still cannot catch a typo that lands on somebody else's real team — no
 * check can, short of asking FPL to confirm ownership, which it offers no way
 * to do. The form shows the linked team's name back to the user for that.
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

  try {
    await getEntry(value);
  } catch (e: unknown) {
    if (e instanceof FplApiError && e.isNotFound) {
      return {
        ok: false,
        error: `FPL has no team with ID ${value}. Check the number in your team's URL.`,
      };
    }
    // Anything else is FPL's problem, not the user's — fall through and save.
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ fpl_manager_id: value })
    .eq("id", user.id);

  if (error) return { ok: false, error: error.message };
  forgetFantasyRedirect(user.id);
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
  forgetFantasyRedirect(user.id);
  return { ok: true };
}
