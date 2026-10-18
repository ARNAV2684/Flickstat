import type { SearchRowItem } from "./search-result-row";

/** How many recent picks the palette keeps, in either store. */
export const RECENT_MAX = 7;

/**
 * Snapshots are client-written; drop anything that would not render safely.
 *
 * Shared by the browser (reading localStorage) and the server actions
 * (validating before a write), so both stores accept exactly the same shape.
 */
export function isRowItem(v: unknown): v is SearchRowItem {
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
