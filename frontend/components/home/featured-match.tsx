import Image from "next/image";
import Link from "next/link";
import type { MatchProfile, MatchPassNetwork as PassNetworkType, MatchPlayerStat, MatchShot } from "@/types/match";
import { MatchPassNetwork } from "@/components/match/match-pass-network";
import { PlayerScatter } from "@/components/match/player-scatter";

interface Props {
  match: MatchProfile;
  passNetwork: PassNetworkType | null;
  playerStats: MatchPlayerStat[];
  shots: MatchShot[];
}

export function FeaturedMatch({ match, passNetwork, playerStats, shots }: Props) {
  const homeColour = match.home_colour ?? "#2e2b2c";
  const awayColour = match.away_colour ?? "#2e2b2c";
  const slug = `${match.home_team.toLowerCase().replace(/\s+/g, "-")}-vs-${match.away_team.toLowerCase().replace(/\s+/g, "-")}-${match.match_date}`;

  // Compute xG totals
  const homeXg = shots.filter((s) => s.side === "h").reduce((sum, s) => sum + s.xg, 0);
  const awayXg = shots.filter((s) => s.side === "a").reduce((sum, s) => sum + s.xg, 0);

  return (
    <div className="space-y-4">
      {/* Section header */}
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-white/25 mb-1">
          Featured Match &middot; In Depth
        </p>
      </div>

      {/* Match header card */}
      <Link href={`/match/${slug}`} className="block">
        <div className="rounded-[var(--radius-card)] border border-white/[0.04] overflow-hidden relative">
          <div
            className="absolute inset-0"
            style={{ background: `linear-gradient(135deg, ${homeColour}20 0%, transparent 40%, transparent 60%, ${awayColour}20 100%)` }}
          />
          <div className="absolute inset-0 bg-[#0a0a0f]/60" />

          <div className="relative p-4">
            <div className="flex items-center justify-center gap-4">
              {/* Home */}
              <div className="flex-1 flex flex-col items-center gap-1.5">
                {match.home_badge_url ? (
                  <Image src={match.home_badge_url} alt={match.home_team} width={40} height={40} className="object-contain" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-white/10" />
                )}
                <span className="text-[11px] font-bold truncate max-w-[90px]" style={{ color: `${homeColour}bb` }}>
                  {match.home_team}
                </span>
              </div>

              {/* Score + xG */}
              <div className="text-center shrink-0">
                <p className="font-mono text-[28px] font-black text-white/80 tracking-[4px] leading-none">
                  {match.home_score} — {match.away_score}
                </p>
                {shots.length > 0 && (
                  <p className="font-mono text-[10px] text-white/15 mt-1">
                    xG: {homeXg.toFixed(1)} - {awayXg.toFixed(1)}
                  </p>
                )}
              </div>

              {/* Away */}
              <div className="flex-1 flex flex-col items-center gap-1.5">
                {match.away_badge_url ? (
                  <Image src={match.away_badge_url} alt={match.away_team} width={40} height={40} className="object-contain" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-white/10" />
                )}
                <span className="text-[11px] font-bold truncate max-w-[90px]" style={{ color: `${awayColour}bb` }}>
                  {match.away_team}
                </span>
              </div>
            </div>

            <p className="font-mono text-[9px] text-white/[0.1] text-center mt-2">
              Tap for full match breakdown
            </p>
          </div>
          <div className="h-[2px]" style={{ background: `linear-gradient(90deg, transparent, ${homeColour}20, ${awayColour}20, transparent)` }} />
        </div>
      </Link>

      {/* Pass Networks */}
      {passNetwork && (
        <MatchPassNetwork
          passNetwork={passNetwork}
          homeTeam={match.home_team}
          awayTeam={match.away_team}
          homeBadge={match.home_badge_url}
          awayBadge={match.away_badge_url}
          homeColour={homeColour}
          awayColour={awayColour}
          homeScore={match.home_score}
          awayScore={match.away_score}
        />
      )}

      {/* Player Scatter */}
      {playerStats.length > 0 && (
        <PlayerScatter
          players={playerStats}
          homeTeam={match.home_team}
          awayTeam={match.away_team}
          homeBadge={match.home_badge_url}
          awayBadge={match.away_badge_url}
          homeColour={homeColour}
          awayColour={awayColour}
          homeScore={match.home_score}
          awayScore={match.away_score}
        />
      )}
    </div>
  );
}
