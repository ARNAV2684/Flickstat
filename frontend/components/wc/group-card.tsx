import Link from "next/link";
import { NationRow } from "./nation-row";
import { wcGroupHref } from "@/lib/constants/wc";
import type { WcGroupWithTeams } from "@/types/wc";

/**
 * One group block on the hub: header + a real <table> of four nation rows +
 * a "View group" link to the group detail page (fixtures, full table,
 * head-to-heads). Was a div grid pretending to be a P/GD/Pts table; real
 * <table> markup so crawlers can extract standings reliably.
 */
export function GroupCard({ group }: { group: WcGroupWithTeams }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-text-primary/[0.05]">
            <th scope="col" colSpan={2} className="px-3 py-2.5 text-left text-[14px] font-black tracking-wide text-text-primary/90">
              Group {group.group_label}
            </th>
            <th scope="col" className="w-7 text-center font-mono text-[11px] font-normal uppercase tracking-wide text-text-primary/30">
              P
            </th>
            <th scope="col" className="w-9 text-center font-mono text-[11px] font-normal uppercase tracking-wide text-text-primary/30">
              GD
            </th>
            <th scope="col" className="w-7 pr-3 text-right font-mono text-[11px] font-normal uppercase tracking-wide text-text-primary/30">
              Pts
            </th>
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-text-primary/[0.04] [&>tr:last-child]:border-b-0">
          {group.teams.map((row) => (
            <NationRow key={row.lens_wc_team_id} row={row} />
          ))}
        </tbody>
      </table>

      <Link
        href={wcGroupHref(group.group_label)}
        className="flex items-center justify-center gap-1 py-2.5 text-[12px] font-semibold text-text-primary/40 hover:text-text-primary/70 transition-colors border-t border-text-primary/[0.05]"
      >
        View group <span aria-hidden>→</span>
      </Link>
    </div>
  );
}
