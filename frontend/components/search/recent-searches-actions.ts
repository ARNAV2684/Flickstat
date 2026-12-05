"use server";

import { createClient } from "@/lib/supabase/server";
import { RECENT_MAX, isRowItem } from "./recent-item";
import type { SearchRowItem } from "./search-result-row";

/**
 * The signed-in half of the search palette's "Recent" list, run on the server.
 *
 * These reads and writes used to happen in the browser through a Supabase
 * client, which needed the database URL and key in the page's JavaScript.
 * They now run here, against the session cookie, and the key stays server
 * side.
 *
 * The user is always taken from the session, never from the caller. The
 * browser used to pass its own user id into these queries; RLS on
 * `search_recents` was what stopped that being abused. It still is, and now
 * there is no id to forge in the first place.
 */

async function sessionUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // console.log(user)
  return { supabase, userId: user?.id ?? null };
}

/**
 * The visitor's recents in one round trip: who owns them (the signed-in user
 * id, or null) and, when signed in, the rows themselves. A null owner tells
 * the caller to read localStorage instead; `items` is then always empty.
 */
export async function loadRecentAction(): Promise<{
  owner: string | null;
  items: SearchRowItem[];
}> {
  const { supabase, userId } = await sessionUser();
  if (!userId) return { owner: null, items: [] };

  const { data, error } = await supabase
    .from("search_recents")
    .select("item")
    .eq("user_id", userId)
    .order("searched_at", { ascending: false })
    .limit(RECENT_MAX);
  if (error) {
    console.error("loadRecent error:", error);
    return { owner: userId, items: [] };
  }
  return {
    owner: userId,
    items: (data ?? []).map((r) => r.item).filter(isRowItem),
  };
}

/**
 * Persist one pick. The upsert bumps `searched_at`, and a trigger trims the
 * table to the newest RECENT_MAX (migration 0135).
 */
export async function saveRecentAction(item: unknown): Promise<void> {
  // A server action is a public endpoint: check the shape here rather than
  // trusting that the caller is our own palette.
  if (!isRowItem(item)) return;

  const { supabase, userId } = await sessionUser();
  if (!userId) return;

  const { error } = await supabase.from("search_recents").upsert(
    {
      user_id: userId,
      kind: item.kind,
      item_id: item.id,
      item,
      searched_at: new Date().toISOString(),
    },
    { onConflict: "user_id,kind,item_id" },
  );
  if (error) console.error("saveRecent error:", error);
}

export async function clearRecentAction(): Promise<void> {
  const { supabase, userId } = await sessionUser();
  if (!userId) return;

  const { error } = await supabase
    .from("search_recents")
    .delete()
    .eq("user_id", userId);
  if (error) console.error("clearRecent error:", error);
}
