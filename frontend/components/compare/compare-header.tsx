import Link from "next/link";
import Image from "next/image";
import type { PlayerProfile } from "@/types/player";

/**
 * Two player chips side-by-side at the top of the compare page.
 * Each chip carries the player's identity (photo, name, club, role)
 * and the volume context the rest of the page depends on (minutes,
 * with a low-sample warning when minutes < 450).
 *
 * Layout sticks to a 2-column grid at every breakpoint — even on
 * narrow Android viewports (~360px) each chip gets ~170px which is
 * enough for a 56px photo + truncated name + meta line. Stacking
 * vertically on mobile would mean the user has to scroll between
 * the two chips just to remember who they're looking at, which
 * defeats the side-by-side comparison framing.
 */

interface PlayerChipProps {
  player: PlayerProfile;
  /**
   * League badge line, set ONLY when the two players are from different
   * competitions. A same-league pairing gets nothing: naming the league on
   * both chips when it's the same on both is chrome, and the difference is
   * the whole reason the line exists.
   */
  leagueName?: string | null;
}

function PlayerChip({ player, leagueName }: PlayerChipProps) {
  const colour = player.colour_primary ?? "#ffffff";

  return (
    <div
      className="rounded-[var(--radius-card)] border p-3.5 flex flex-col gap-1.5"
      style={{
        borderColor: `${colour}28`,
        background: `linear-gradient(160deg, ${colour}10 0%, transparent 60%)`,
      }}
    >
      {/* Photo + badge cluster */}
      <div className="relative shrink-0 w-fit">
        {player.cutout_url || player.photo_url ? (
          <Image
            src={player.cutout_url ?? player.photo_url!}
            alt={player.name}
            width={56}
            height={56}
            className="w-14 h-14 rounded-full object-cover bg-text-primary/[0.04] border-2"
            style={{ borderColor: `${colour}50` }}
          />
        ) : (
          <div
            className="w-14 h-14 rounded-full bg-text-primary/[0.04] border-2 flex items-center justify-center text-text-primary/40 text-xl"
            style={{ borderColor: `${colour}50` }}
          >
            {player.name.charAt(0)}
          </div>
        )}
        {player.badge_url && (
          <Image
            src={player.badge_url}
            alt={player.team_name ?? ""}
            width={20}
            height={20}
            className="absolute -bottom-1 -right-1 w-5 h-5"
          />
        )}
      </div>

      {/* Name */}
      <p className="text-[14px] md:text-[15px] font-bold text-text-primary leading-tight mt-1.5">
        {player.team_slug ? (
          <Link
            href={`/player/${player.normalized_name?.replace(/ /g, "-") ?? ""}`}
            className="hover:underline decoration-text-primary/30"
          >
            {player.name}
          </Link>
        ) : (
          player.name
        )}
      </p>

      {/* Position · Team */}
      <p className="text-[10px] text-text-primary/45 leading-tight">
        {player.position}
        {player.team_name ? (
          <>
            {" · "}
            {player.team_slug ? (
              <Link
                href={`/team/${player.team_slug}`}
                className="hover:text-text-primary/70 transition-colors"
              >
                {player.team_name}
              </Link>
            ) : (
              player.team_name
            )}
          </>
        ) : null}
      </p>

      {leagueName && (
        <p className="mt-0.5 inline-flex w-fit items-center rounded-full border border-text-primary/[0.08] bg-text-primary/[0.03] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[1.5px] text-text-primary/45">
          {leagueName}
        </p>
      )}
    </div>
  );
}

interface CompareHeaderProps {
  playerA: PlayerProfile;
  playerB: PlayerProfile;
  /** Both set only for a cross-league pairing — see PlayerChip.leagueName. */
  leagueA?: string | null;
  leagueB?: string | null;
}

export function CompareHeader({
  playerA,
  playerB,
  leagueA,
  leagueB,
}: CompareHeaderProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <PlayerChip player={playerA} leagueName={leagueA} />
      <PlayerChip player={playerB} leagueName={leagueB} />
    </div>
  );
}
