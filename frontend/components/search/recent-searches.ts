import {
  clearRecentAction,
  loadRecentAction,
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

/** Who owns the recents (user id, or null for localStorage) and the list. */
export interface RecentState {
  owner: string | null;
  items: SearchRowItem[];
}

function readLocal(): SearchRowItem[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isRowItem) : [];
  } catch {
    return [];
  }
}

/**
 * One server round trip: the action checks the session and, when signed in,
 * returns the rows with it. Signed out (or the action failed), the list comes
 * from localStorage. Never rejects.
 */
export async function loadRecent(): Promise<RecentState> {
  try {
    const state = await loadRecentAction();
    return state.owner ? state : { owner: null, items: readLocal() };
  } catch {
    return { owner: null, items: readLocal() };
  }
}

/**
 * A recents load started ahead of time (the header pill starts one on mount,
 * so the palette opens with the list ready). `value` is filled in once it
 * settles, which lets the palette render it on its first frame.
 */
export interface RecentCache {
  promise: Promise<RecentState>;
  value: RecentState | null;
}

export function prefetchRecent(): RecentCache {
  const cache: RecentCache = { promise: loadRecent(), value: null };
  void cache.promise.then((v) => {
    cache.value = v;
  });
  return cache;
}

/** A cache that is already settled, for after a local pick or clear. */
export function settledRecent(state: RecentState): RecentCache {
  return { promise: Promise.resolve(state), value: state };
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
