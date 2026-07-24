import Image from "next/image";
import Link from "next/link";
import { WC_THEME, wcTeamHref } from "@/lib/constants/wc";
import type { WcStandingRow } from "@/types/wc";

/**
 * Full group standings — P/W/D/L/GF/GA/GD/Pts (the columns the hub omits).
 * Each row is clickable to its nation page via a "stretched link" (an
 * absolutely-positioned <Link> filling the first cell's <td>) — a real
 * <table> can't nest an <a> around a <tr>, so this is the standard pattern
 * for a fully-clickable table row. Colour-primary left accent, neutral
 * fallback for colourless nations. All zero pre-tournament — correct.
 *
 * Real <table>/<th> markup (not a div grid) so crawlers — including LLM
 * answer engines doing retrieval — can reliably extract standings as
 * structured data instead of guessing column meaning from styled <div>s.
 */

const NUM_TH = "w-10 px-1 py-2.5 text-center font-mono text-[11px] font-normal uppercase tracking-wide text-text-primary/30";
const NUM_TD = "px-1 py-3 text-center font-mono text-[13px] text-text-primary/50";

export function GroupStandingsTable({ rows }: { rows: WcStandingRow[] }) {
  if (rows.length === 0) return null;

  return (
    <section>
      <p className="font-mono text-[12px] uppercase tracking-[2.5px] text-text-primary/25 mb-4">
        Standings
      </p>

      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-text-primary/[0.05]">
              <th scope="col" className="w-6 px-3 py-2.5" aria-label="Rank" />
              <th
                scope="col"
                className="min-w-0 pl-1 py-2.5 text-left font-mono text-[12px] font-normal uppercase tracking-wide text-text-primary/30"
              >
                Team
              </th>
              <th scope="col" className={NUM_TH}>P</th>
              <th scope="col" className={NUM_TH}>W</th>
              <th scope="col" className={NUM_TH}>D</th>
              <th scope="col" className={NUM_TH}>L</th>
              <th scope="col" className={NUM_TH}>GF</th>
              <th scope="col" className={NUM_TH}>GA</th>
              <th scope="col" className={NUM_TH}>GD</th>
              <th scope="col" className={`${NUM_TH} pr-3`}>Pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const accent = row.colour_primary ?? WC_THEME.neutralAccent;
              const gd = row.gd > 0 ? `+${row.gd}` : `${row.gd}`;

              return (
                <tr
                  key={row.lens_wc_team_id}
                  className="border-b border-text-primary/[0.04] transition-colors last:border-b-0 hover:bg-text-primary/[0.02]"
                  style={{ borderLeft: `3px solid ${accent}` }}
                >
                  <td className="relative w-6 px-3 py-3 text-center font-mono text-[13px] font-bold text-text-primary/35">
                    {/* Stretched link — fills the whole <tr> visually via
                        absolute positioning, so the entire row stays
                        clickable without nesting an <a> around table markup. */}
                    <Link
                      href={wcTeamHref(row.normalized_name)}
                      className="absolute inset-0"
                      aria-label={`${row.country_name} — team page`}
                    />
                    {i + 1}
                  </td>

                  <td className="min-w-0 py-3 pl-1">
                    <span className="flex min-w-0 items-center gap-2.5">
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
                  </td>

                  <td className={NUM_TD}>{row.played}</td>
                  <td className={NUM_TD}>{row.won}</td>
                  <td className={NUM_TD}>{row.drawn}</td>
                  <td className={NUM_TD}>{row.lost}</td>
                  <td className={NUM_TD}>{row.gf}</td>
                  <td className={NUM_TD}>{row.ga}</td>
                  <td className={NUM_TD}>{gd}</td>
                  <td className={`${NUM_TD} pr-3 font-black text-text-primary`}>{row.points}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
