import Link from "next/link";
import type { PlayerProfile } from "@/types/player";
import { formatMarketValue } from "@/lib/utils/stats";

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
}

function PlayerChip({ player }: PlayerChipProps) {
  const colour = player.colour_primary ?? "#ffffff";
  const minutes = player.minutes_us ?? 0;
  // Below this threshold, per-90 stats start to be statistically noisy —
  // surfaced as a small inline warning rather than blocking the player
  // from being compared. Same threshold as getSeasonScatter's default
  // floor for "qualifying" players.
  const lowMinutes = minutes > 0 && minutes < 450;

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
          <img
            src={player.cutout_url ?? player.photo_url!}
            alt={player.name}
            className="w-14 h-14 rounded-full object-cover bg-white/[0.04] border-2"
            style={{ borderColor: `${colour}50` }}
          />
        ) : (
          <div
            className="w-14 h-14 rounded-full bg-white/[0.04] border-2 flex items-center justify-center text-white/40 text-xl"
            style={{ borderColor: `${colour}50` }}
          >
            {player.name.charAt(0)}
          </div>
        )}
        {player.badge_url && (
          <img
            src={player.badge_url}
            alt={player.team_name ?? ""}
            className="absolute -bottom-1 -right-1 w-5 h-5"
          />
        )}
      </div>

      {/* Name */}
      <p className="text-[14px] md:text-[15px] font-bold text-white leading-tight mt-1.5">
        {player.team_slug ? (
          <Link
            href={`/player/${player.normalized_name?.replace(/ /g, "-") ?? ""}`}
            className="hover:underline decoration-white/30"
          >
            {player.name}
          </Link>
        ) : (
          player.name
        )}
      </p>

      {/* Position · Team */}
      <p className="text-[10px] text-white/45 leading-tight">
        {player.position}
        {player.team_name ? (
          <>
            {" · "}
            {player.team_slug ? (
              <Link
                href={`/team/${player.team_slug}`}
                className="hover:text-white/70 transition-colors"
              >
                {player.team_name}
              </Link>
            ) : (
              player.team_name
            )}
          </>
        ) : null}
      </p>

      {/* Meta — age + market value */}
      <p className="text-[10px] text-white/35 flex flex-wrap items-center gap-x-1 leading-tight">
        {player.age_ws != null && <span>{player.age_ws} yrs</span>}
        {player.market_value_tm && (
          <>
            {player.age_ws != null && <span className="text-white/15">·</span>}
            <span
              className="font-semibold tabular-nums"
              style={{ color: colour }}
            >
              {formatMarketValue(player.market_value_tm)}
            </span>
          </>
        )}
      </p>

      {/* Minutes (with low-sample warning when applicable) */}
      <p
        className={`text-[10px] font-mono leading-tight tabular-nums ${
          lowMinutes ? "text-amber-400/70" : "text-white/30"
        }`}
      >
        {minutes} mins{lowMinutes ? " · low sample" : ""}
      </p>
    </div>
  );
}

interface CompareHeaderProps {
  playerA: PlayerProfile;
  playerB: PlayerProfile;
}

export function CompareHeader({ playerA, playerB }: CompareHeaderProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <PlayerChip player={playerA} />
      <PlayerChip player={playerB} />
    </div>
  );
}
