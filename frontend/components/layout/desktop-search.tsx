import { Suspense } from "react";
import { getSearchSuggestions } from "@/lib/queries/search-suggestions";
import { DesktopSearchPill } from "./desktop-search-pill";

/**
 * Server wrapper for the desktop search pill: resolves the modal's curated
 * suggestions (cached, see lib/queries/search-suggestions.ts) and hands them
 * down. The fallback is the same pill with no suggestions, so a cold cache
 * never delays the header — the empty state just shows Recent alone.
 */
export function DesktopSearch() {
  return (
    <Suspense fallback={<DesktopSearchPill suggestions={[]} />}>
      <DesktopSearchWithSuggestions />
    </Suspense>
  );
}

async function DesktopSearchWithSuggestions() {
  const suggestions = await getSearchSuggestions();
  return <DesktopSearchPill suggestions={suggestions} />;
}
