import Image from "next/image";
import Link from "next/link";
import { WC_THEME, wcTeamHref } from "@/lib/constants/wc";
import type { WcStandingRow } from "@/types/wc";

/**
 * One nation inside a group card — EPL standings-row recipe: colour-primary
 * left accent (neutral fallback for the ~16 nations with no DB colour),
 * badge, country + FIFA code, and a compact Pld · GD · Pts trio (all zero
 * pre-tournament, meaningful once results land). The full P/W/D/L/GF/GA
 * table lives on the group detail page where there's width.
 *
 * Clickable to the nation page (Vedant's scope; 404s until those exist).
 */
export function NationRow({ row }: { row: WcStandingRow }) {
  const accent = row.colour_primary ?? WC_THEME.neutralAccent;
  const gd = row.gd > 0 ? `+${row.gd}` : `${row.gd}`;

  return (
    <Link
      href={wcTeamHref(row.normalized_name)}
      className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-text-primary/[0.03]"
      style={{ borderLeft: `3px solid ${accent}` }}
    >
      {row.badge_url ? (
        <Image
          src={row.badge_url}
          alt=""
          width={22}
          height={22}
          className="object-contain shrink-0"
        />
      ) : (
        <span className="w-[22px] h-[22px] rounded-full bg-text-primary/10 shrink-0" />
      )}

      <span className="flex-1 min-w-0 font-mono text-[14px] font-medium text-text-primary/90 truncate">
        {row.country_name}
      </span>

      {row.fifa_code && (
        <span className="font-mono text-[12px] tracking-wide text-text-primary/35 shrink-0">
          {row.fifa_code}
        </span>
      )}

      <span className="w-7 text-center font-mono text-[13px] text-text-primary/45 shrink-0">
        {row.played}
      </span>
      <span className="w-9 text-center font-mono text-[13px] text-text-primary/45 shrink-0">
        {gd}
      </span>
      <span className="w-7 text-right font-mono text-[15px] font-black text-text-primary shrink-0">
        {row.points}
      </span>
    </Link>
  );
}
