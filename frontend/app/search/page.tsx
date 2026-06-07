import { Suspense } from "react";
import type { Metadata } from "next";
import { searchPlayers } from "@/lib/queries/search";
import type { SearchResult, TeamSearchResult } from "@/lib/queries/search";
import { searchWcPlayers } from "@/lib/queries/wc/search";
import { SearchInput } from "@/components/search/search-input";
import { PlayerSearchCard } from "@/components/search/player-search-card";
import { TeamSearchCard } from "@/components/search/team-search-card";

export const metadata: Metadata = {
  title: "Search | FlickStat",
  description: "Search World Cup 2026 players",
};

interface PageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function SearchPage({ searchParams }: PageProps) {
  const { q } = await searchParams;
  const query = q?.trim() ?? "";

  // WC-first + EPL fallback: World Cup squad players are primary (route to
  // /worldcup/player); Premier League players NOT in the WC fall back so
  // they stay reachable (route to /player). Duals (in both) are de-duped by
  // normalized_name, keeping the WC entry. Team search stays paused.
  const [wcPlayers, eplPlayers] =
    query.length >= 2
      ? await Promise.all([searchWcPlayers(query), searchPlayers(query)])
      : [[], []];

  const wcNames = new Set(wcPlayers.map((p) => p.normalized_name.toLowerCase()));
  const eplOnly: SearchResult[] = eplPlayers
    .filter((p) => !wcNames.has(p.normalized_name.toLowerCase()))
    .map((p) => ({ ...p, source: "epl" as const }));

  const players: SearchResult[] = [...wcPlayers, ...eplOnly];
  const teams: TeamSearchResult[] = [];

  const totalResults = players.length + teams.length;

  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-3xl mx-auto px-4 md:px-8 py-4">
      <h1 className="text-lg font-bold text-text-primary mb-4">Search</h1>

      <Suspense>
        <SearchInput />
      </Suspense>

      <div className="mt-4">
        {query.length >= 2 ? (
          totalResults > 0 ? (
            <div className="animate-fade-in">
              <p className="text-text-muted text-xs mb-2 px-1">
                {totalResults} result{totalResults !== 1 ? "s" : ""} for &ldquo;{query}&rdquo;
              </p>

              {teams.length > 0 && (
                <div className="mb-4">
                  <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-white/15 px-1 mb-1">
                    Teams
                  </p>
                  <div className="divide-y divide-white/[0.04]">
                    {teams.map((team) => (
                      <TeamSearchCard key={team.lens_team_id} team={team} />
                    ))}
                  </div>
                </div>
              )}

              {players.length > 0 && (
                <div>
                  {teams.length > 0 && (
                    <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-white/15 px-1 mb-1">
                      Players
                    </p>
                  )}
                  <div className="divide-y divide-white/[0.04]">
                    {players.map((player) => (
                      <PlayerSearchCard key={player.lens_player_id} player={player} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-text-muted text-sm text-center py-8">
              No results found for &ldquo;{query}&rdquo;
            </p>
          )
        ) : query.length > 0 ? (
          <p className="text-text-muted text-sm text-center py-8">
            Type at least 2 characters to search
          </p>
        ) : (
          <p className="text-text-muted text-sm text-center py-8">
            Search players and countries by name
          </p>
        )}
      </div>
    </div>
  );
}
