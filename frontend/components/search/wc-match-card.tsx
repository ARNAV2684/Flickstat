import Image from "next/image";
import Link from "next/link";
import { wcMatchHref, WC_THEME } from "@/lib/constants/wc";
import { KickoffTime } from "@/components/wc/kickoff-time";
import type { WcFixtureRow } from "@/types/wc";

/** Search result row for a World Cup match → /worldcup/match/[match_no]. */
function side(country: string | null, slot: string | null): string {
  return country ?? slot ?? "TBD";
}

function Badge({ url, colour }: { url: string | null; colour: string | null }) {
  return url ? (
    <Image src={url} alt="" width={20} height={20} className="object-contain shrink-0" />
  ) : (
    <span
      className="w-5 h-5 rounded-full shrink-0"
      style={{ background: colour ?? WC_THEME.neutralAccent }}
    />
  );
}

export function WcMatchCard({ match: m }: { match: WcFixtureRow }) {
  const finished = m.status === "finished";
  const live = m.status === "live";
  const showScore = finished || live;

  return (
    <Link
      href={wcMatchHref(m.match_no)}
      className="flex items-center gap-3 py-2.5 px-2 rounded-xl hover:bg-text-primary/[0.03] transition-colors"
    >
      {/* status / kickoff */}
      {showScore ? (
        <span
          className={`text-eyebrow w-[88px] shrink-0 ${
            live ? "text-emerald-300" : "text-text-primary/25"
          }`}
        >
          {live ? "Live" : "Full time"}
        </span>
      ) : (
        <KickoffTime
          iso={m.kickoff_utc}
          compact
          className="text-stat-xs text-text-primary/30 w-[88px] shrink-0 whitespace-normal"
        />
      )}

      {/* Home */}
      <div className="flex-1 flex items-center justify-end gap-1.5 min-w-0">
        <span className="text-label-small text-text-primary/70 truncate">
          {side(m.home_country, m.home_slot_label)}
        </span>
        <Badge url={m.home_badge} colour={m.home_colour} />
      </div>

      {/* Score / vs */}
      <div className="w-[46px] text-center shrink-0 whitespace-nowrap">
        {showScore ? (
          <span className="text-stat-small text-text-primary/70">
            {m.home_score ?? 0}-{m.away_score ?? 0}
          </span>
        ) : (
          <span className="text-text-primary/25 text-eyebrow">vs</span>
        )}
      </div>

      {/* Away */}
      <div className="flex-1 flex items-center gap-1.5 min-w-0">
        <Badge url={m.away_badge} colour={m.away_colour} />
        <span className="text-label-small text-text-primary/70 truncate">
          {side(m.away_country, m.away_slot_label)}
        </span>
      </div>
    </Link>
  );
}
