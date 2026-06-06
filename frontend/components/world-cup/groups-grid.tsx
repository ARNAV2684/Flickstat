import { GroupCard } from "./group-card";
import type { WcGroupWithTeams } from "@/types/wc";

/**
 * The 12 group blocks (A–L). 1 column on mobile, 2 on md, 3 on xl — keeps
 * each card wide enough for legible rows (no cramped sub-12px text).
 */
export function GroupsGrid({ groups }: { groups: WcGroupWithTeams[] }) {
  if (groups.length === 0) {
    return (
      <div className="rounded-[var(--radius-card)] border border-white/10 bg-white/[0.02] p-8 text-center text-[14px] text-white/50">
        Groups are loading. Check back shortly.
      </div>
    );
  }

  return (
    <section>
      <p className="font-mono text-[11px] uppercase tracking-[2.5px] text-white/25 mb-4">
        Groups
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {groups.map((group) => (
          <GroupCard key={group.wc_group_id} group={group} />
        ))}
      </div>
    </section>
  );
}
