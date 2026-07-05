import Image from "next/image";
import type { UclMatchFull } from "@/types/ucl";
import { pickTeamColours } from "@/lib/utils/ucl-colours";

function formatKickoff(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const date = `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${date} · ${hh}:${mm}`;
}

interface Props { data: UclMatchFull; }

/** UCL match header — translucent glass card, deep navy gradient, gold accents. */
export function UclMatchHeader({ data }: Props) {
  const { match, home_team, away_team } = data;
  const finished = match.status === "finished";
  const live = match.status === "inprogress";
  const haveScore = match.home_score !== null && match.away_score !== null;
  const { home: homeColour, away: awayColour } = pickTeamColours(
    home_team ?? {}, away_team ?? {}, { home: "#1e1b4b", away: "#1e1b4b" },
  );

  return (
    <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a1f4d]/95 via-[#091641]/95 to-[#050b22]/95 backdrop-blur-md ring-1 ring-text-primary/10 text-text-primary">
      <div className="absolute inset-0 opacity-15 bg-[radial-gradient(circle_at_50%_-10%,rgba(255,200,0,0.45),transparent_55%),radial-gradient(circle_at_50%_110%,rgba(0,80,255,0.4),transparent_55%)]" />
      <div className="relative flex items-center justify-between px-5 pt-4 text-[10px] font-semibold tracking-[0.25em] uppercase text-text-primary/55 sm:text-xs">
        <span>UEFA Champions League · 2025/26</span>
        <span>{match.round_name ?? ""}</span>
      </div>
      <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-6 py-8">
        <div className="flex flex-col items-center gap-3">
          {home_team?.badge_url ? (
            <Image src={home_team.badge_url} alt={home_team.name} width={80} height={80} className="object-contain drop-shadow-lg" unoptimized />
          ) : (
            <div className="size-20 rounded-full bg-text-primary/5 ring-1 ring-text-primary/10" />
          )}
          <div className="text-center">
            <div className="text-base font-semibold sm:text-lg">{home_team?.name ?? match.home_team}</div>
            <div className="mx-auto mt-1 h-1 w-10 rounded" style={{ backgroundColor: homeColour }} />
          </div>
        </div>
        <div className="flex flex-col items-center justify-center px-2">
          {haveScore ? (
            <>
              <div className="flex items-center gap-3 text-5xl font-bold tabular-nums sm:text-6xl">
                <span>{match.home_score}</span><span className="text-text-primary/30">–</span><span>{match.away_score}</span>
              </div>
              {match.home_score_ht !== null && match.away_score_ht !== null && (
                <div className="mt-1 text-xs text-text-primary/45 tabular-nums">HT&nbsp;&nbsp;{match.home_score_ht}&nbsp;–&nbsp;{match.away_score_ht}</div>
              )}
              <div className="mt-2 text-[10px] uppercase tracking-[0.2em] text-text-primary/55">{live ? `${match.current_minute ?? ""}'` : (match.period ?? "")}</div>
            </>
          ) : (
            <div className="text-center">
              <div className="text-2xl font-semibold uppercase tracking-wider text-text-primary/80">vs</div>
              <div className="mt-3 text-sm text-text-primary/60">{formatKickoff(match.event_date)}</div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-text-primary/40">Analysis post-match</div>
            </div>
          )}
        </div>
        <div className="flex flex-col items-center gap-3">
          {away_team?.badge_url ? (
            <Image src={away_team.badge_url} alt={away_team.name} width={80} height={80} className="object-contain drop-shadow-lg" unoptimized />
          ) : (
            <div className="size-20 rounded-full bg-text-primary/5 ring-1 ring-text-primary/10" />
          )}
          <div className="text-center">
            <div className="text-base font-semibold sm:text-lg">{away_team?.name ?? match.away_team}</div>
            <div className="mx-auto mt-1 h-1 w-10 rounded" style={{ backgroundColor: awayColour }} />
          </div>
        </div>
      </div>
      {haveScore && (
        <div className="relative flex items-center justify-between gap-3 border-t border-text-primary/10 bg-black/20 px-5 py-2.5 text-[11px] text-text-primary/55">
          <span>{formatKickoff(match.event_date)}</span>
          <div className="flex items-center gap-4">
            {match.attendance && <span>{match.attendance.toLocaleString()} att.</span>}
            {match.weather?.description && <span className="capitalize">{match.weather.description}</span>}
          </div>
        </div>
      )}
    </header>
  );
}
