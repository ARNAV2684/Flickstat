import Image from "next/image";
import Link from "next/link";
import { wcTeamHref, WC_THEME } from "@/lib/constants/wc";
import type { WcTeamSearchResult } from "@/lib/queries/wc/search";

/** Search result row for a World Cup nation → /worldcup/team/[slug]. */
export function WcNationCard({ team }: { team: WcTeamSearchResult }) {
  return (
    <Link
      href={wcTeamHref(team.normalized_name)}
      className="flex items-center gap-3 py-2.5 px-2 rounded-xl hover:bg-text-primary/[0.03] transition-colors"
    >
      {team.badge_url ? (
        <Image
          src={team.badge_url}
          alt=""
          width={28}
          height={28}
          className="h-7 w-7 object-contain shrink-0"
        />
      ) : (
        <span
          className="h-7 w-7 rounded-full shrink-0"
          style={{ background: team.colour_primary ?? WC_THEME.neutralAccent }}
        />
      )}
      <span className="text-[14px] font-semibold text-text-primary truncate">
        {team.country_name}
      </span>
      {team.fifa_code && (
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wide text-text-primary/30">
          {team.fifa_code}
        </span>
      )}
    </Link>
  );
}
