import Image from "next/image";
import Link from "next/link";
import { WC_THEME, wcTeamHref } from "@/lib/constants/wc";
import type { WcStandingRow } from "@/types/wc";

/**
 * Full group standings — P/W/D/L/GF/GA/GD/Pts (the columns the hub omits).
 * Each team is clickable to its nation page (Vedant's scope; 404s for now).
 * Colour-primary left accent, neutral fallback for colourless nations. All
 * zero pre-tournament — correct.
 */

function HeaderCell({ label }: { label: string }) {
  return (
    <span className="w-7 text-center font-mono text-[11px] uppercase tracking-wide text-text-primary/30 shrink-0">
      {label}
    </span>
  );
}

function StatCell({
  value,
  strong,
}: {
  value: string | number;
  strong?: boolean;
}) {
  return (
    <span
      className={`w-7 text-center font-mono text-[13px] shrink-0 ${
        strong ? "font-black text-text-primary" : "text-text-primary/50"
      }`}
    >
      {value}
    </span>
  );
}

export function GroupStandingsTable({ rows }: { rows: WcStandingRow[] }) {
  if (rows.length === 0) return null;

  return (
    <section>
      <p className="font-mono text-[12px] uppercase tracking-[2.5px] text-text-primary/25 mb-4">
        Standings
      </p>

      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
        {/* Header */}
        <div className="flex items-center px-3 py-2.5 border-b border-text-primary/[0.05]">
          <span className="w-6 shrink-0" />
          <span className="flex-1 min-w-0 font-mono text-[12px] uppercase tracking-wide text-text-primary/30 pl-1">
            Team
          </span>
          <HeaderCell label="P" />
          <HeaderCell label="W" />
          <HeaderCell label="D" />
          <HeaderCell label="L" />
          <HeaderCell label="GF" />
          <HeaderCell label="GA" />
          <HeaderCell label="GD" />
          <HeaderCell label="Pts" />
        </div>

        <div className="divide-y divide-text-primary/[0.04]">
          {rows.map((row, i) => {
            const accent = row.colour_primary ?? WC_THEME.neutralAccent;
            const gd = row.gd > 0 ? `+${row.gd}` : `${row.gd}`;

            return (
              <Link
                key={row.lens_wc_team_id}
                href={wcTeamHref(row.normalized_name)}
                className="flex items-center px-3 py-3 transition-colors hover:bg-text-primary/[0.02]"
                style={{ borderLeft: `3px solid ${accent}` }}
              >
                <span className="w-6 text-center font-mono text-[13px] font-bold text-text-primary/35 shrink-0">
                  {i + 1}
                </span>

                <span className="flex-1 min-w-0 flex items-center gap-2.5 pl-1">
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
                  <span className="text-[14px] font-semibold text-text-primary/90 truncate">
                    {row.country_name}
                  </span>
                </span>

                <StatCell value={row.played} />
                <StatCell value={row.won} />
                <StatCell value={row.drawn} />
                <StatCell value={row.lost} />
                <StatCell value={row.gf} />
                <StatCell value={row.ga} />
                <StatCell value={gd} />
                <StatCell value={row.points} strong />
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
