"use server";

import { getUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

/**
 * Star or unstar a player for the signed-in user.
 *
 * The user comes from the session, never the caller, and RLS on
 * `fpl_watchlist` scopes the write again. The arguments are `unknown` because
 * a server action is a public endpoint; a code that is not a real FPL player
 * is refused by the table's foreign key.
 */
export async function setFplWatched(
  code: unknown,
  watched: unknown,
): Promise<{ ok: boolean }> {
  if (!Number.isSafeInteger(code) || (code as number) <= 0) return { ok: false };
  if (typeof watched !== "boolean") return { ok: false };

  const user = await getUser();
  if (!user) return { ok: false };

  const supabase = await createClient();
  const { error } = watched
    ? await supabase
        .from("fpl_watchlist")
        // Ignoring a duplicate rather than updating it: the table grants no
        // UPDATE, and starring twice should be a no-op.
        .upsert(
          { user_id: user.id, fpl_code: code },
          { onConflict: "user_id,fpl_code", ignoreDuplicates: true },
        )
    : await supabase
        .from("fpl_watchlist")
        .delete()
        .eq("user_id", user.id)
        .eq("fpl_code", code);

  if (error) {
    console.error("setFplWatched error:", error);
    return { ok: false };
  }
  return { ok: true };
}
