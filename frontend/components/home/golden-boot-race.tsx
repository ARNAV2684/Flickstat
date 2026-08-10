"use client";

import Image from "next/image";
import Link from "next/link";
import type { PlayerWithStats } from "@/types/player";
import { LeagueFilter, ScopeNote } from "@/components/ui/league-filter";
import { useLeagueScope } from "@/lib/home/league-scope";
import { dummyLeague } from "@/lib/home/dummy-leagues";

/**
 * Golden Boot Race — top 5 scorers in a compact leaderboard.
 * Inline bar shows goals relative to leader. npxG as secondary stat.
 *
 * The Golden Boot is a per-competition award, and the inline bar is scaled to
 * the leader's total, so both the ranking and the visual are closed-set
 * operations — hence the league filter. Client component only because of that
 * filter; the data still arrives as a prop from the server.
 */

const TOP_N = 5;

interface Props {
  scorers: PlayerWithStats[];
}

export function GoldenBootRace({ scorers }: Props) {
  const { league, setLeague } = useLeagueScope();

  const sample = dummyLeague(league);
  const top = (sample?.scorers ?? scorers).slice(0, TOP_N);
  if (top.length === 0) return null;

  const maxGoals = top[0].goals_us ?? 1;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-3">
        <div className="flex items-baseline gap-2 min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25">
            Golden Boot Race
          </p>
          <ScopeNote league={league} />
        </div>
        <LeagueFilter
          variant="compact"
          value={league}
          onChange={setLeague}
          label="Filter the golden boot race by league"
        />
      </div>

      <div
        className={`rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden ${
          sample ? "[&_a]:pointer-events-none" : ""
        }`}
      >
        {top.map((player, i) => {
          const goals = player.goals_us ?? 0;
          const npxg = Number(player.npxg_us ?? 0).toFixed(1);
          const colour = player.colour_primary ?? "#555";
          const pct = maxGoals > 0 ? (goals / maxGoals) * 100 : 0;
          const slug = player.normalized_name?.replace(/ /g, "-") ?? "";

          return (
            <Link key={player.lens_player_id} href={`/player/${slug}`} className="block">
              <div
                className="relative px-3 py-2.5 transition-colors hover:bg-text-primary/[0.02]"
                style={{
                  ...(i === 0
                    ? { background: `linear-gradient(90deg, ${colour}0c, transparent 50%)` }
                    : {}),
                }}
              >
                <div className="flex items-center gap-2.5">
                  {/* Rank */}
                  <span className="w-4 font-mono text-[10px] font-bold text-text-primary/25 text-center shrink-0">
                    {i + 1}
                  </span>

                  {/* Photo */}
                  <div className="relative w-8 h-8 rounded-md overflow-hidden bg-text-primary/[0.03] border border-text-primary/[0.04] shrink-0">
                    {player.photo_url ? (
                      <Image src={player.photo_url} alt={player.name} fill sizes="32px" className="object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-text-primary/15 text-sm font-bold">
                        {player.name.charAt(0)}
                      </div>
                    )}
                  </div>

                  {/* Name + team */}
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-semibold text-text-primary/70 truncate">{player.name}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {player.badge_url && (
                        <Image src={player.badge_url} alt="" width={12} height={12} className="object-contain" />
                      )}
                      <span className="text-[10px] text-text-primary/25">{player.team_name}</span>
                    </div>
                  </div>

                  {/* Goals + npxG */}
                  <div className="text-right shrink-0">
                    <p className="font-mono text-[16px] font-black text-text-primary/80 leading-none">{goals}</p>
                    <p className="font-mono text-[10px] text-text-primary/20 mt-0.5">{npxg} npxG</p>
                  </div>
                </div>

                {/* Inline bar */}
                <div className="mt-1.5 ml-[26px] h-[3px] rounded-full bg-text-primary/[0.04] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${colour}88, ${colour}44)`,
                    }}
                  />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
