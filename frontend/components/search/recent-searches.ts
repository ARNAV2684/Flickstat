import {
  clearRecentAction,
  loadRecentAction,
  recentOwnerAction,
  saveRecentAction,
} from "./recent-searches-actions";
import { RECENT_MAX, isRowItem } from "./recent-item";
import type { SearchRowItem } from "./search-result-row";

/**
 * Where the search palette's "Recent" list lives — one place, two stores:
 *
 *   - Signed out: localStorage, so it stays on this device and browser.
 *   - Signed in: the `search_recents` table ONLY (migration 0135), keyed by
 *     user id and private to that user by RLS. Nothing about a signed-in
 *     user's picks is written to localStorage.
 *
 * The signed-in store is reached through server actions
 * (recent-searches-actions.ts), so this file never needs a Supabase client
 * and the database key never reaches the browser.
 *
 * A device's localStorage list is not merged into the account on sign-in;
 * it simply comes back if the user signs out again.
 */

export { RECENT_MAX };
const RECENT_KEY = "fs-search-recent";

/** Signed-in user id, or null. The server reads it from the session cookie. */
export async function getRecentOwner(): Promise<string | null> {
  try {
    return await recentOwnerAction();
  } catch {
    return null;
  }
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

  try {
    return await loadRecentAction();
  } catch {
    return [];
  }
}

/**
 * Persist a pick. `next` is the full list after it (what localStorage
 * stores); the table only needs the one row.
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

  try {
    await saveRecentAction(item);
  } catch {
    // Recents are a convenience; a failed write must not break navigation.
  }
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

  try {
    await clearRecentAction();
  } catch {
    // See saveRecent.
  }
}
