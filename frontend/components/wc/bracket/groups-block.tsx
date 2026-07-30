import { GroupCard } from "./group-card";
import type { ZoomConfig } from "@/lib/wc/bracket/layout";
import type { GroupStanding } from "@/lib/wc/bracket/types";

/**
 * The leftmost block of the timeline: all 12 group standings stacked. It's one
 * logical column (no connectors run into R32 — those seeds come from the group
 * placeholders, not feeder matches). A floating "Groups" label aligns with the
 * knockout round headers.
 */
export function GroupsBlock({
  groups,
  cfg,
}: {
  groups: GroupStanding[];
  cfg: ZoomConfig;
}) {
  return (
    <div className="relative shrink-0 space-y-2" style={{ width: cfg.groupsWidth }}>
      <span className="pointer-events-none absolute -top-[26px] left-0 font-mono text-[10px] uppercase tracking-[2px] text-text-primary/25">
        Groups
      </span>
      {groups.map((g) => (
        <GroupCard key={g.group} group={g} cfg={cfg} />
      ))}
    </div>
  );
}
