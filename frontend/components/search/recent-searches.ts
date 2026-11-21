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
    // console.log(state.items);
    // console.log(state.owner);
    return state.owner ? state : { owner: null, items: readLocal() };
  } catch {
    return { owner: null, items: readLocal() };
  }
}

/**
 * A recents load started ahead of time. `value` is filled in once it
 * settles, which lets the palette render it on its first frame.
 */
export interface RecentCache {
  promise: Promise<RecentState>;
  value: RecentState | null;
}

/**
 * The page's ONE recents load, shared by every caller in this tab.
 *
 * It lives at module level on purpose. Starting it from component state
 * (a useState initializer) fired a server action per render attempt:
 * StrictMode runs initializers twice, the header's Suspense fallback pill
 * and the real pill each mounted, and React may retry hydration, so one page
 * load sent four to six identical requests. Here, whoever asks first starts
 * it and everyone after gets the same promise, however many times React
 * renders.
 */
let shared: RecentCache | null = null;

/** The shared load if one has started, else null. No side effects: safe in render. */
export function peekRecentCache(): RecentCache | null {
  return shared;
}

/**
 * Start the load if nothing has yet; otherwise return the one in flight.
 * Starting it calls a server action, so call this from an effect or an event
 * handler, NEVER during render (see peekRecentCache).
 */
export function getRecentCache(): RecentCache {
  if (!shared) {
    const cache: RecentCache = { promise: loadRecent(), value: null };
    void cache.promise.then((v) => {
      cache.value = v;
    });
    shared = cache;
  }
  return shared;
}

/** Replace the shared copy after a local pick or clear (no request). */
export function setRecentState(state: RecentState): void {
  shared = { promise: Promise.resolve(state), value: state };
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
