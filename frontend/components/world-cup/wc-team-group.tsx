import Image from "next/image";
import Link from "next/link";
import { WC_THEME, wcGroupHref, wcTeamHref } from "@/lib/constants/wc";
import type { WcTeamStandingMini } from "@/types/wc";

/**
 * Compact group standings for the nation page, with this team highlighted and
 * a link to the full group page (fixtures live there). All zero pre-tournament.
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
          className="text-[12px] font-semibold text-text-primary/40 hover:text-[#FF4F38] transition-colors"
        >
          View group →
        </Link>
      </div>

      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
        <div className="flex items-center px-3 py-2.5 border-b border-text-primary/[0.05]">
          <span className="w-6 shrink-0" />
          <span className="flex-1 font-mono text-[11px] uppercase tracking-wide text-text-primary/30 pl-1">
            Team
          </span>
          <span className="w-7 text-center font-mono text-[11px] uppercase text-text-primary/30">P</span>
          <span className="w-9 text-center font-mono text-[11px] uppercase text-text-primary/30">GD</span>
          <span className="w-7 text-right font-mono text-[11px] uppercase text-text-primary/30">Pts</span>
        </div>

        <div className="divide-y divide-text-primary/[0.04]">
          {rows.map((row, i) => {
            const accentCol = row.colour_primary ?? WC_THEME.neutralAccent;
            const gd = row.gd > 0 ? `+${row.gd}` : `${row.gd}`;
            return (
              <Link
                key={row.lens_wc_team_id}
                href={wcTeamHref(row.normalized_name)}
                className="flex items-center px-3 py-2.5 transition-colors hover:bg-text-primary/[0.03]"
                style={{
                  borderLeft: `3px solid ${accentCol}`,
                  background: row.isThis ? `${accent}14` : undefined,
                }}
              >
                <span className="w-6 text-center font-mono text-[13px] font-bold text-text-primary/35 shrink-0">
                  {i + 1}
                </span>
                <span className="flex-1 min-w-0 flex items-center gap-2.5 pl-1">
                  {row.badge_url && (
                    <Image src={row.badge_url} alt="" width={20} height={20} className="object-contain shrink-0" />
                  )}
                  <span
                    className={`text-[14px] truncate ${row.isThis ? "font-bold text-text-primary" : "font-semibold text-text-primary/85"}`}
                  >
                    {row.country_name}
                  </span>
                </span>
                <span className="w-7 text-center font-mono text-[13px] text-text-primary/45 shrink-0">{row.played}</span>
                <span className="w-9 text-center font-mono text-[13px] text-text-primary/45 shrink-0">{gd}</span>
                <span className="w-7 text-right font-mono text-[15px] font-black text-text-primary shrink-0">{row.points}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
