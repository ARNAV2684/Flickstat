import Link from "next/link";
import { NationRow } from "./nation-row";
import { wcGroupHref } from "@/lib/constants/wc";
import type { WcGroupWithTeams } from "@/types/wc";

/**
 * One group block on the hub: header + four nation rows + a "View group"
 * link to the group detail page (fixtures, full table, head-to-heads).
 */
export function GroupCard({ group }: { group: WcGroupWithTeams }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden">
      {/* Header row: group label + column hints */}
      <div className="flex items-center px-3 py-2.5 border-b border-white/[0.05]">
        <span className="flex-1 text-[14px] font-black tracking-wide text-white/90">
          Group {group.group_label}
        </span>
        <span className="w-7 text-center font-mono text-[11px] uppercase tracking-wide text-white/30">
          P
        </span>
        <span className="w-9 text-center font-mono text-[11px] uppercase tracking-wide text-white/30">
          GD
        </span>
        <span className="w-7 text-right font-mono text-[11px] uppercase tracking-wide text-white/30">
          Pts
        </span>
      </div>

      <div className="divide-y divide-white/[0.04]">
        {group.teams.map((row) => (
          <NationRow key={row.lens_wc_team_id} row={row} />
        ))}
      </div>

      <Link
        href={wcGroupHref(group.group_label)}
        className="flex items-center justify-center gap-1 py-2.5 text-[12px] font-semibold text-white/40 hover:text-white/70 transition-colors border-t border-white/[0.05]"
      >
        View group <span aria-hidden>→</span>
      </Link>
    </div>
  );
}
