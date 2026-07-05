import { Suspense } from "react";
import type { Metadata } from "next";
import { searchPlayers } from "@/lib/queries/search";
import type { SearchResult } from "@/lib/queries/search";
import {
  searchWcPlayers,
  searchWcTeams,
  searchWcMatches,
  type WcTeamSearchResult,
} from "@/lib/queries/wc/search";
import type { WcFixtureRow } from "@/types/wc";
import { SearchInput } from "@/components/search/search-input";
import { PlayerSearchCard } from "@/components/search/player-search-card";
import { WcNationCard } from "@/components/search/wc-nation-card";
import { WcMatchCard } from "@/components/search/wc-match-card";

export const metadata: Metadata = {
  title: "Search | FlickStat",
  description: "Search World Cup 2026 players, nations and matches",
};

interface PageProps {
  searchParams: Promise<{ q?: string; type?: string }>;
}

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-text-primary/15 px-1 mb-1">
    {children}
  </p>
);

export default async function SearchPage({ searchParams }: PageProps) {
  const { q, type } = await searchParams;
  const query = q?.trim() ?? "";
  const mode = type === "matches" ? "matches" : "all";
  const active = query.length >= 2;

  // Matches mode: only World Cup fixtures. Default mode: players + nations.
  let matches: WcFixtureRow[] = [];
  let players: SearchResult[] = [];
  let nations: WcTeamSearchResult[] = [];

  if (active) {
    if (mode === "matches") {
      matches = await searchWcMatches(query);
    } else {
      // WC-first + EPL fallback for players; WC nations alongside.
      const [wcPlayers, eplPlayers, wcTeams] = await Promise.all([
        searchWcPlayers(query),
        searchPlayers(query),
        searchWcTeams(query),
      ]);
      const wcNames = new Set(wcPlayers.map((p) => p.normalized_name.toLowerCase()));
      const eplOnly: SearchResult[] = eplPlayers
        .filter((p) => !wcNames.has(p.normalized_name.toLowerCase()))
        .map((p) => ({ ...p, source: "epl" as const }));
      players = [...wcPlayers, ...eplOnly];
      nations = wcTeams;
    }
  }

  const totalResults =
    mode === "matches" ? matches.length : players.length + nations.length;

  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-3xl mx-auto px-4 md:px-8 py-4">
      <h1 className="text-lg font-bold text-text-primary mb-4">Search</h1>

      <Suspense>
        <SearchInput />
      </Suspense>

      <div className="mt-4">
        {active ? (
          totalResults > 0 ? (
            <div className="animate-fade-in">
              <p className="text-text-muted text-xs mb-2 px-1">
                {totalResults} result{totalResults !== 1 ? "s" : ""} for &ldquo;{query}&rdquo;
              </p>

              {mode === "matches" ? (
                <div className="divide-y divide-text-primary/[0.04]">
                  {matches.map((m) => (
                    <WcMatchCard key={m.match_no} match={m} />
                  ))}
                </div>
              ) : (
                <>
                  {nations.length > 0 && (
                    <div className="mb-4">
                      <SectionLabel>Nations</SectionLabel>
                      <div className="divide-y divide-text-primary/[0.04]">
                        {nations.map((team) => (
                          <WcNationCard key={team.lens_wc_team_id} team={team} />
                        ))}
                      </div>
                    </div>
                  )}

                  {players.length > 0 && (
                    <div>
                      {nations.length > 0 && <SectionLabel>Players</SectionLabel>}
                      <div className="divide-y divide-text-primary/[0.04]">
                        {players.map((player) => (
                          <PlayerSearchCard key={player.lens_player_id} player={player} />
                        ))}
                      </div>
                    </div>
                  )}
                </>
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
            {mode === "matches"
              ? "Search World Cup matches by nation or stage"
              : "Search players and nations by name"}
          </p>
        )}
      </div>
    </div>
  );
}
