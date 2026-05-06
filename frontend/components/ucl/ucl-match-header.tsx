import Image from "next/image";
import type { UclMatchFull } from "@/types/ucl";

/** Format event_date (ISO with TZ) to "Tue 6 May 2026 · 21:00 CET" style. */
function formatKickoff(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const date = `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${date} · ${hh}:${mm}`;
}

interface Props {
  data: UclMatchFull;
}

/**
 * UCL match header — competition badge, teams + crests, score (or
 * fixture string for upcoming matches), HT score, round name, date.
 *
 * Visual style mirrors the PL MatchHeader but with UCL palette:
 * deep navy gradient, gold accents, "UEFA Champions League" badge.
 */
export function UclMatchHeader({ data }: Props) {
  const { match, home_team, away_team } = data;
  const finished = match.status === "finished";
  const live = match.status === "inprogress";
  const haveScore = match.home_score !== null && match.away_score !== null;

  const homeColour = home_team?.colour_primary ?? "#1e1b4b";
  const awayColour = away_team?.colour_primary ?? "#1e1b4b";

  return (
    <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a1f4d] via-[#091641] to-[#050b22] text-white">
      <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.4),transparent_60%)]" />

      {/* UCL ribbon */}
      <div className="relative flex items-center justify-between px-5 pt-4 text-xs font-medium tracking-[0.2em] uppercase text-white/70">
        <span>UEFA Champions League · 2025/26</span>
        <span>{match.round_name ?? ""}</span>
      </div>

      <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-6 py-8">
        {/* Home */}
        <div className="flex flex-col items-center gap-3">
          {home_team?.badge_url ? (
            <Image
              src={home_team.badge_url}
              alt={home_team.name}
              width={80}
              height={80}
              className="object-contain drop-shadow-lg"
              unoptimized
            />
          ) : (
            <div className="size-20 rounded-full bg-white/5 ring-1 ring-white/10" />
          )}
          <div className="text-center">
            <div className="text-base font-semibold sm:text-lg">{home_team?.name ?? match.home_team}</div>
            <div
              className="mx-auto mt-1 h-1 w-10 rounded"
              style={{ backgroundColor: homeColour }}
            />
          </div>
        </div>

        {/* Score / status */}
        <div className="flex flex-col items-center justify-center px-2">
          {haveScore ? (
            <>
              <div className="flex items-center gap-3 text-5xl font-bold tabular-nums sm:text-6xl">
                <span>{match.home_score}</span>
                <span className="text-white/30">–</span>
                <span>{match.away_score}</span>
              </div>
              {match.home_score_ht !== null && match.away_score_ht !== null && (
                <div className="mt-1 text-xs text-white/50 tabular-nums">
                  HT&nbsp;&nbsp;{match.home_score_ht}&nbsp;–&nbsp;{match.away_score_ht}
                </div>
              )}
              <div className="mt-2 text-xs uppercase tracking-wider text-white/60">
                {live ? `${match.current_minute ?? ""}'` : (match.period ?? "")}
              </div>
            </>
          ) : (
            <div className="text-center">
              <div className="text-2xl font-semibold uppercase tracking-wider text-white/80">vs</div>
              <div className="mt-3 text-sm text-white/60">{formatKickoff(match.event_date)}</div>
              <div className="mt-1 text-[11px] uppercase tracking-wider text-white/40">
                Analysis post-match
              </div>
            </div>
          )}
        </div>

        {/* Away */}
        <div className="flex flex-col items-center gap-3">
          {away_team?.badge_url ? (
            <Image
              src={away_team.badge_url}
              alt={away_team.name}
              width={80}
              height={80}
              className="object-contain drop-shadow-lg"
              unoptimized
            />
          ) : (
            <div className="size-20 rounded-full bg-white/5 ring-1 ring-white/10" />
          )}
          <div className="text-center">
            <div className="text-base font-semibold sm:text-lg">{away_team?.name ?? match.away_team}</div>
            <div
              className="mx-auto mt-1 h-1 w-10 rounded"
              style={{ backgroundColor: awayColour }}
            />
          </div>
        </div>
      </div>

      {/* Footer strip — kickoff (when score present) + attendance + weather */}
      {haveScore && (
        <div className="relative flex items-center justify-between gap-3 border-t border-white/10 bg-black/20 px-5 py-2.5 text-[11px] text-white/60">
          <span>{formatKickoff(match.event_date)}</span>
          <div className="flex items-center gap-4">
            {match.attendance && <span>{match.attendance.toLocaleString()} att.</span>}
            {match.weather?.description && (
              <span className="capitalize">{match.weather.description}</span>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
