"use client";

import Image from "next/image";
import Link from "next/link";
import type { PlayerWithStats } from "@/types/player";
import { LeagueFilter } from "@/components/ui/league-filter";
import { LeagueBadge } from "@/components/home/league-badge";
import { useLeagueScope } from "@/lib/home/league-scope";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { LeagueTick } from "@/components/home/league-accent";

/**
 * Golden Boot Race — "leader hero + chase" (design 1b).
 *
 * The leader gets a team-glow hero panel with the big number; ranks 2–5 stay
 * tight underneath as a compact list with a goals-off-the-lead column.
 *
 * Runs full width now. It used to share a 2-col grid with xG Performance, but
 * that section became a ten-column sortable table and took the whole row; the
 * leader hero was already a horizontal layout, so it unstacked without change.
 */

const TOP_N = 5;

interface Props {
  scorers: PlayerWithStats[];
}

function initials(club: string): string {
  return club
    .replace(/&/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

/** Small club identifier — real crest when we have one, initials pill otherwise. */
function Crest({
  badgeUrl,
  club,
  colour,
}: {
  badgeUrl: string | null;
  club: string | null;
  colour: string;
}) {
  const readable = lightenIfVisible(colour);
  if (badgeUrl) {
    return (
      <Image src={badgeUrl} alt="" width={16} height={16} className="object-contain shrink-0" />
    );
  }
  if (!club) return null;
  return (
    <span
      className="inline-flex items-center justify-center shrink-0 w-4 h-4 rounded-full font-mono text-[7px] font-bold"
      style={{
        background: `${colour}22`,
        border: `1px solid ${colour}55`,
        color: readable,
      }}
    >
      {initials(club)}
    </span>
  );
}

export function GoldenBootRace({ scorers }: Props) {
  const { league, setLeague } = useLeagueScope();

  const top = scorers.slice(0, TOP_N);
  if (top.length === 0) return null;

  const leader = top[0];
  const chase = top.slice(1);
  const maxGoals = leader.goals_us ?? 1;
  const leaderColour = leader.colour_primary ?? "#555";
  const leaderSlug = leader.normalized_name?.replace(/ /g, "-") ?? "";

  return (
    <div className="relative rounded-xl border border-text-primary/5 bg-[#0a0a0a] overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3">
        <p className="flex items-center gap-2 font-mono text-[14px] font-bold uppercase tracking-[2.5px] text-text-primary/35">
          <LeagueTick />
          Golden Boot Race
        </p>
        <LeagueFilter
          variant="compact"
          value={league}
          onChange={setLeague}
          label="Filter the golden boot race by league"
          className="md:hidden"
        />
        <LeagueBadge className="hidden md:inline-flex" />
      </div>

      {/* Leader hero */}
      <div
        className="relative border-t border-(--league-hairline)"
        style={{
          background: `linear-gradient(120deg, ${leaderColour}2e 0%, ${leaderColour}12 45%, rgba(255,255,255,0.01) 100%)`,
        }}
      >
        <Link href={`/player/${leaderSlug}`} className="flex items-center gap-3.5 px-4 py-3.5">
          <div
            className="relative w-15 h-15 shrink-0 rounded-full overflow-hidden bg-text-primary/5"
            style={{
              border: `1px solid ${leaderColour}55`,
              filter: `drop-shadow(0 0 14px ${leaderColour}55)`,
            }}
          >
            {leader.photo_url ? (
              <Image src={leader.photo_url} alt="" fill sizes="60px" className="object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-text-primary/20 text-xl font-bold">
                {leader.name.charAt(0)}
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <span className="font-mono text-[9px] font-bold uppercase tracking-[2px] text-text-primary/40">
              Leading scorer
            </span>
            <span className="text-[20px] font-extrabold tracking-tight text-text-primary truncate">
              {leader.name}
            </span>
            <div className="flex items-center gap-1.5 min-w-0">
              <Crest badgeUrl={leader.badge_url} club={leader.team_name} colour={leaderColour} />
              <span className="text-[12px] text-text-primary/50 truncate">{leader.team_name}</span>
            </div>
          </div>

          <div className="shrink-0 flex flex-col items-end gap-0.5">
            <span className="font-mono text-[38px] font-black leading-[0.9] text-text-primary">
              {leader.goals_us ?? 0}
            </span>
            <span className="font-mono text-[9px] uppercase tracking-[1.4px] text-text-primary/40 whitespace-nowrap">
              goals · {Number(leader.npxg_us ?? 0).toFixed(1)} npxG
            </span>
          </div>
        </Link>
        <div
          className="h-px"
          style={{ background: `linear-gradient(90deg, transparent, ${leaderColour}80, transparent)` }}
        />
      </div>

      {/* Chase list — ranks 2–5 */}
      <div className="flex flex-col">
        {chase.map((player, i) => {
          const rank = i + 2;
          const goals = player.goals_us ?? 0;
          const colour = player.colour_primary ?? "#555";
          const slug = player.normalized_name?.replace(/ /g, "-") ?? "";
          const gap = maxGoals - goals;

          return (
            <Link
              key={player.lens_player_id}
              href={`/player/${slug}`}
              className="grid grid-cols-[22px_28px_1fr_auto_auto] items-center gap-3 px-4 py-2.5 border-t border-text-primary/[0.035] transition-colors hover:bg-text-primary/[0.02]"
            >
              <span className="font-mono text-[12px] font-bold text-text-primary/30">{rank}</span>

              <div className="relative w-7 h-7 rounded-full overflow-hidden bg-text-primary/[0.04] border border-text-primary/[0.07]">
                {player.photo_url ? (
                  <Image src={player.photo_url} alt="" fill sizes="28px" className="object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-text-primary/15 text-[11px] font-bold">
                    {player.name.charAt(0)}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[13px] font-bold text-text-primary/90 whitespace-nowrap">
                  {player.name}
                </span>
                <Crest badgeUrl={player.badge_url} club={player.team_name} colour={colour} />
                <span className="text-[11px] text-text-primary/35 truncate">{player.team_name}</span>
              </div>

              <span className="font-mono text-[10px] text-text-primary/30 whitespace-nowrap">
                &minus;{gap}
              </span>

              <span className="font-mono text-[16px] font-black text-text-primary/90 w-[22px] text-right">
                {goals}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Bottom accent */}
      <div className="h-0.5 bg-gradient-to-r from-transparent via-accent/35 to-transparent" />
    </div>
  );
}
