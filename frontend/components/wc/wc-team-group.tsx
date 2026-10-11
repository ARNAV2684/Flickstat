import Image from "next/image";
import Link from "next/link";
import { WC_THEME, wcGroupHref, wcTeamHref } from "@/lib/constants/wc";
import type { WcTeamStandingMini } from "@/types/wc";

/**
 * Compact group standings for the nation page, with this team highlighted and
 * a link to the full group page (fixtures live there). All zero pre-tournament.
 * Real <table> markup (was a div grid) so P/GD/Pts are reliably extractable.
 */
export function WcTeamGroup({
  groupLabel,
  rows,
  accent,
}: {
  groupLabel: string | null;
  rows: WcTeamStandingMini[];
  accent: string;
}) {
  if (!groupLabel || rows.length === 0) return null;

  return (
    <section>
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25">
          Group {groupLabel}
        </h2>
        <Link
          href={wcGroupHref(groupLabel)}
          className="text-[12px] font-semibold text-text-primary/40 hover:text-orange-500 transition-colors"
        >
          View group →
        </Link>
      </div>

      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-text-primary/[0.05]">
              <th scope="col" className="w-6 py-2.5" aria-label="Rank" />
              <th scope="col" className="py-2.5 pl-1 text-left font-mono text-[11px] font-normal uppercase tracking-wide text-text-primary/30">
                Team
              </th>
              <th scope="col" className="w-7 py-2.5 text-center font-mono text-[11px] font-normal uppercase text-text-primary/30">P</th>
              <th scope="col" className="w-9 py-2.5 text-center font-mono text-[11px] font-normal uppercase text-text-primary/30">GD</th>
              <th scope="col" className="w-7 py-2.5 text-right font-mono text-[11px] font-normal uppercase text-text-primary/30">Pts</th>
            </tr>
          </thead>
          <tbody className="[&>tr]:border-b [&>tr]:border-text-primary/[0.04] [&>tr:last-child]:border-b-0">
            {rows.map((row, i) => {
              const accentCol = row.colour_primary ?? WC_THEME.neutralAccent;
              const gd = row.gd > 0 ? `+${row.gd}` : `${row.gd}`;
              return (
                <tr
                  key={row.lens_wc_team_id}
                  className="transition-colors hover:bg-text-primary/[0.03]"
                  style={{
                    borderLeft: `3px solid ${accentCol}`,
                    background: row.isThis ? `${accent}14` : undefined,
                  }}
                >
                  <td className="relative py-2.5 text-center font-mono text-[13px] font-bold text-text-primary/35">
                    <Link
                      href={wcTeamHref(row.normalized_name)}
                      className="absolute inset-0"
                      aria-label={`${row.country_name} — team page`}
                    />
                    {i + 1}
                  </td>
                  <td className="min-w-0 py-2.5 pl-1">
                    <span className="flex min-w-0 items-center gap-2.5">
                      {row.badge_url && (
                        <Image src={row.badge_url} alt="" width={20} height={20} className="object-contain shrink-0" />
                      )}
                      <span
                        className={`text-[14px] truncate ${row.isThis ? "font-bold text-text-primary" : "font-semibold text-text-primary/85"}`}
                      >
                        {row.country_name}
                      </span>
                    </span>
                  </td>
                  <td className="py-2.5 text-center font-mono text-[13px] text-text-primary/45">{row.played}</td>
                  <td className="py-2.5 text-center font-mono text-[13px] text-text-primary/45">{gd}</td>
                  <td className="py-2.5 text-right font-mono text-[15px] font-black text-text-primary">{row.points}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
