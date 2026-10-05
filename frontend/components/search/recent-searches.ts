import { createClient } from "@/lib/supabase/browser";
import type { SearchRowItem } from "./search-result-row";

/**
 * Where the search palette's "Recent" list lives — one place, two stores:
 *
 *   - Signed out: localStorage, so it stays on this device and browser.
 *   - Signed in: the `search_recents` table ONLY (migration 0135), keyed by
 *     user id and private to that user by RLS. Nothing about a signed-in
 *     user's picks is written to localStorage.
 *
 * A device's localStorage list is not merged into the account on sign-in;
 * it simply comes back if the user signs out again.
 */

export const RECENT_MAX = 7;
const RECENT_KEY = "fs-search-recent";

/** Signed-in user id, or null. Session read only — RLS does the real check. */
export async function getRecentOwner(): Promise<string | null> {
  try {
    const { data } = await createClient().auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

/** Snapshots are client-written; drop anything that would not render safely. */
function isRowItem(v: unknown): v is SearchRowItem {
  if (!v || typeof v !== "object") return false;
  const r = v as Partial<SearchRowItem>;
  return (
    (r.kind === "player" || r.kind === "team") &&
    typeof r.id === "string" &&
    typeof r.name === "string" &&
    typeof r.href === "string" &&
    r.href.startsWith("/") &&
    !r.href.startsWith("//") &&
    Array.isArray(r.subtitle)
  );
}

export async function loadRecent(
  owner: string | null,
): Promise<SearchRowItem[]> {
  if (!owner) {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(isRowItem) : [];
    } catch {
      return [];
    }
  }

  const { data, error } = await createClient()
    .from("search_recents")
    .select("item")
    .eq("user_id", owner)
    .order("searched_at", { ascending: false })
    .limit(RECENT_MAX);
  if (error) {
    console.error("loadRecent error:", error);
    return [];
  }
  return (data ?? []).map((r) => r.item).filter(isRowItem);
}

/**
 * Persist a pick. `next` is the full list after it (what localStorage
 * stores); the table only needs the one row — the upsert bumps searched_at
 * and a trigger trims to the newest RECENT_MAX.
 */
export async function saveRecent(
  owner: string | null,
  item: SearchRowItem,
  next: SearchRowItem[],
): Promise<void> {
  if (!owner) {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // Private mode / blocked storage — recents are a convenience only.
    }
    return;
  }

  const { error } = await createClient()
    .from("search_recents")
    .upsert(
      {
        user_id: owner,
        kind: item.kind,
        item_id: item.id,
        item,
        searched_at: new Date().toISOString(),
      },
      { onConflict: "user_id,kind,item_id" },
    );
  if (error) console.error("saveRecent error:", error);
}

export async function clearRecent(owner: string | null): Promise<void> {
  if (!owner) {
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
      // See saveRecent.
    }
    return;
  }

  const { error } = await createClient()
    .from("search_recents")
    .delete()
    .eq("user_id", owner);
  if (error) console.error("clearRecent error:", error);
}
