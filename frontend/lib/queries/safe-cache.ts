/**
 * Wrap a `"use cache"` function so RPC failures don't poison the cache.
 *
 * Background
 *   Next.js `"use cache"` caches whatever value the function returns.
 *   That includes `null`. So the historical pattern in this folder —
 *
 *     export async function getThing() {
 *       "use cache";
 *       cacheLife("max");
 *       const { data, error } = await supabase.rpc(...);
 *       if (error) {
 *         console.error("getThing error:", error);
 *         return null;
 *       }
 *       return data ?? null;
 *     }
 *
 *   has a trap: a single transient RPC failure (build-time timeout,
 *   network blip, anything) returns null, which gets cached forever
 *   under `cacheLife("max")`. Subsequent requests serve the poisoned
 *   null until someone manually revalidates the tag. That's how the
 *   Manchester City team analytics page ended up blank in production
 *   while every other team rendered fine, and while local dev (no
 *   cache layer) worked correctly.
 *
 * Fix
 *   Split each query into two functions:
 *     1. An inner cached function that THROWS on RPC error.
 *     2. An outer un-cached wrapper that catches and returns the
 *        graceful fallback (null, [], etc).
 *
 *   Next.js does not persist errored cache streams via the default
 *   handler — see node_modules/next/dist/server/use-cache/
 *   use-cache-wrapper.js (collectResult). So when the inner function
 *   throws, the cache slot stays empty and the next request retries
 *   the underlying RPC instead of forever serving the failure.
 *
 *   `safeFallback` is the outer wrapper. Use it like:
 *
 *     async function _getThingCached(): Promise<X | null> {
 *       "use cache";
 *       cacheLife("max");
 *       cacheTag("...");
 *       const { data, error } = await supabase.rpc(...);
 *       if (error) throw new Error(`getThing RPC failed: ${error.message}`);
 *       return data ?? null;
 *     }
 *
 *     export async function getThing(): Promise<X | null> {
 *       return safeFallback(() => _getThingCached(), null, "getThing");
 *     }
 */
export async function safeFallback<T>(
  fn: () => Promise<T>,
  fallback: T,
  context: string,
): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    console.error(`${context} error:`, e);
    return fallback;
  }
}
