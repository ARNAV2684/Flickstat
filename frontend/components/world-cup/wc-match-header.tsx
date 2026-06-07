import Image from "next/image";
import Link from "next/link";
import { wcGroupHref, wcTeamHref } from "@/lib/constants/wc";
import { KickoffTime } from "./kickoff-time";
import type { WcMatchDetail, WcMatchTeam } from "@/types/wc";

/**
 * Match page header. Shows both teams (badge + clickable name) once known, or
 * the slot labels for knockouts that haven't resolved ("Winner Group A").
 * Scoreline when finished, otherwise "vs" with the local kickoff time below.
 */
function TeamSide({
  team,
  label,
}: {
  team: WcMatchTeam | null;
  label: string | null;
}) {
  const name = team?.country_name ?? label ?? "TBD";
  const inner = (
    <>
      {team?.badge_url ? (
        <Image
          src={team.badge_url}
          alt=""
          width={56}
          height={56}
          className="object-contain w-12 h-12 md:w-14 md:h-14"
        />
      ) : (
        <span className="w-12 h-12 md:w-14 md:h-14 rounded-full bg-white/[0.06] flex items-center justify-center text-white/30 text-lg font-black">
          ?
        </span>
      )}
      <span className="text-[13px] md:text-[15px] font-semibold text-white/90 text-center leading-tight">
        {name}
      </span>
    </>
  );

  const cls = "flex flex-col items-center gap-2.5 min-w-0";
  return team ? (
    <Link href={wcTeamHref(team.normalized_name)} className={`${cls} hover:opacity-80 transition-opacity`}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function WcMatchHeader({ match }: { match: WcMatchDetail }) {
  const finished = match.status === "finished";
  const live = match.status === "live";

  return (
    <div className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/[0.08] bg-white/[0.02] p-5 md:p-6">
      {/* Stage + group */}
      <div className="flex items-center justify-center gap-2 mb-5">
        <span className="font-mono text-[11px] uppercase tracking-[2px] text-white/40">
          {match.stage}
        </span>
        {match.group_label && (
          <Link
            href={wcGroupHref(match.group_label)}
            className="font-mono text-[11px] uppercase tracking-wide px-2 py-0.5 rounded-md text-white/55 bg-white/[0.05] hover:text-white/80 transition-colors"
          >
            Group {match.group_label}
          </Link>
        )}
        {live && (
          <span className="font-mono text-[11px] uppercase tracking-wide px-2 py-0.5 rounded-md text-result-loss bg-result-loss/10">
            Live
          </span>
        )}
      </div>

      {/* Teams + score/vs */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 md:gap-5">
        <TeamSide team={match.home} label={match.home_slot_label} />

        <div className="shrink-0 text-center px-1">
          {finished || live ? (
            <div className="font-mono text-[30px] md:text-[40px] font-black text-white tabular-nums leading-none">
              {match.home_score ?? 0}
              <span className="text-white/30 px-1.5">-</span>
              {match.away_score ?? 0}
            </div>
          ) : (
            <span className="font-mono text-[16px] font-bold uppercase tracking-wider text-white/30">
              vs
            </span>
          )}
        </div>

        <TeamSide team={match.away} label={match.away_slot_label} />
      </div>

      {/* Kickoff + venue */}
      <div className="mt-5 flex flex-col items-center gap-1 text-center">
        {finished ? (
          <span className="font-mono text-[12px] uppercase tracking-wide text-white/40">
            Full time
          </span>
        ) : (
          <KickoffTime
            iso={match.kickoff_utc}
            className="font-mono text-[13px] text-white/55"
          />
        )}
        {match.stadium && (
          <span className="text-[12px] text-white/35">{match.stadium}</span>
        )}
      </div>
    </div>
  );
}
