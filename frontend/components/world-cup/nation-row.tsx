import Image from "next/image";
import Link from "next/link";
import { WC_THEME, wcTeamHref } from "@/lib/constants/wc";
import type { WcStandingRow } from "@/types/wc";

/**
 * One nation row inside the hub's group-card <table> — EPL standings-row
 * recipe: colour-primary left accent (neutral fallback for the ~16 nations
 * with no DB colour), badge, country + FIFA code, and a compact Pld · GD ·
 * Pts trio (all zero pre-tournament, meaningful once results land). The full
 * P/W/D/L/GF/GA table lives on the group detail page where there's width.
 *
 * A real <tr> (see GroupCard) with a stretched <Link> in the first cell —
 * the whole row stays clickable to the nation page without nesting an <a>
 * around table markup.
 */
export function NationRow({ row }: { row: WcStandingRow }) {
  const accent = row.colour_primary ?? WC_THEME.neutralAccent;
  const gd = row.gd > 0 ? `+${row.gd}` : `${row.gd}`;

  return (
    <tr
      className="transition-colors hover:bg-text-primary/[0.03]"
      style={{ borderLeft: `3px solid ${accent}` }}
    >
      <td className="relative py-2.5 pl-3">
        <Link
          href={wcTeamHref(row.normalized_name)}
          className="absolute inset-0"
          aria-label={`${row.country_name} — team page`}
        />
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
      </td>

      <td className="min-w-0 py-2.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[14px] font-medium text-text-primary/90 truncate">
            {row.country_name}
          </span>
          {row.fifa_code && (
            <span className="font-mono text-[12px] tracking-wide text-text-primary/35 shrink-0">
              {row.fifa_code}
            </span>
          )}
        </span>
      </td>

      <td className="w-7 py-2.5 text-center font-mono text-[13px] text-text-primary/45">
        {row.played}
      </td>
      <td className="w-9 py-2.5 text-center font-mono text-[13px] text-text-primary/45">
        {gd}
      </td>
      <td className="w-7 py-2.5 pr-3 text-right font-mono text-[15px] font-black text-text-primary">
        {row.points}
      </td>
    </tr>
  );
}
