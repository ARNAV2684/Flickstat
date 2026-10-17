import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "@/lib/queries/safe-cache";
import { SEARCH_SUGGESTIONS } from "@/lib/constants/search-suggestions";
import type { SearchResult, TeamSearchResult } from "@/lib/queries/search";
import {
  playerRowItem,
  teamRowItem,
  type SearchRowItem,
} from "@/components/search/search-result-row";

/**
 * Server-side, cached: resolve the curated suggestion names into search rows.
 *
 * Kept out of `lib/queries/search.ts` because that module is imported by the
 * client-side search modal, and this one needs `next/cache`.
 */

function normalise(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");
}

/** The exact-name hit when there is one, otherwise the RPC's top-ranked row. */
function pick<T extends { normalized_name: string }>(
  rows: T[],
  name: string,
): T | undefined {
  const want = normalise(name);
  return rows.find((r) => normalise(r.normalized_name) === want) ?? rows[0];
}

async function _getSearchSuggestionsCached(): Promise<SearchRowItem[]> {
  // REMOTE, not in-memory: this runs on nearly every page, and plain "use
  // cache" lives in each server instance's memory, so every new instance
  // refetched it. Supabase logs on 2026-10-17 showed queries like this one
  // running thousands of times a day behind a "max" cache. The remote cache
  // is shared by every instance.
  "use cache: remote";
  cacheLife("days");
  cacheTag("search-suggestions");

  const resolved = await Promise.all(
    SEARCH_SUGGESTIONS.map(async ({ kind, name }) => {
      const { data, error } = await supabase.rpc(
        kind === "player" ? "search_players" : "search_teams",
        { query: name, lim: 5 },
      );
      // Throw, don't return [] — see safe-cache.ts: a cached empty list
      // would hide the suggestions until the tag is revalidated.
      if (error) {
        throw new Error(`getSearchSuggestions(${name}) failed: ${error.message}`);
      }
      if (kind === "player") {
        const hit = pick((data ?? []) as SearchResult[], name);
        return hit ? playerRowItem({ ...hit, source: "epl" }) : null;
      }
      const hit = pick((data ?? []) as TeamSearchResult[], name);
      return hit ? teamRowItem(hit) : null;
    }),
  );

  // One name can resolve to the same row as another; keep the first.
  const seen = new Set<string>();
  return resolved.filter((r): r is SearchRowItem => {
    if (!r || seen.has(`${r.kind}-${r.id}`)) return false;
    seen.add(`${r.kind}-${r.id}`);
    return true;
  });
}

export async function getSearchSuggestions(): Promise<SearchRowItem[]> {
  return safeFallback(
    () => _getSearchSuggestionsCached(),
    [],
    "getSearchSuggestions",
  );
}
