/**
 * Curated "Suggested" rows for the desktop search palette's empty state.
 *
 * Each entry is a NAME, not an id: `getSearchSuggestions()` resolves it
 * through the same `search_players` / `search_teams` RPCs the palette uses,
 * so photos, badges and links stay live. An exact name match wins, otherwise
 * the top hit; a name that matches nothing is dropped silently, so check the
 * palette after editing. Rendered in this order, clubs first.
 *
 * Changes show up when the "search-suggestions" cache tag is revalidated or
 * on the next deploy.
 */
export interface SearchSuggestion {
  kind: "player" | "team";
  /** At least 3 characters — the RPCs return nothing below that. */
  name: string;
}

export const SEARCH_SUGGESTIONS: SearchSuggestion[] = [
  { kind: "team", name: "Arsenal" },
  { kind: "team", name: "Liverpool" },
  { kind: "team", name: "Manchester City" },
  { kind: "team", name: "Manchester United" },
  { kind: "team", name: "Barcelona" },
  { kind: "team", name: "Real Madrid" },
  { kind: "team", name: "Fulham" },
  { kind: "player", name: "Erling Haaland" },
  { kind: "player", name: "Bukayo Saka" },
  { kind: "player", name: "Cole Palmer" },
  { kind: "player", name: "Kylian Mbappé" },
  { kind: "player", name: "Lamine Yamal" },
  { kind: "player", name: "Pedri" },
  { kind: "player", name: "Bruno Fernandes" },
];
