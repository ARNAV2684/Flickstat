"use client";

import { useState } from "react";
import { GroupCard } from "./group-card";
import type { WcGroupWithTeams } from "@/types/wc";

/**
 * The 12 group blocks (A–L). 1 column on mobile, 2 on md, 3 on xl — keeps
 * each card wide enough for legible rows (no cramped sub-12px text).
 *
 * On mobile the full set is a long scroll to reach the bracket below, so we
 * show the first few and reveal the rest with a "Show all" button. Desktop
 * (md+) always shows all 12 — there the multi-column grid isn't a scroll
 * problem, so the button is mobile-only.
 */

const INITIAL_MOBILE = 4;

export function GroupsGrid({ groups }: { groups: WcGroupWithTeams[] }) {
  const [expanded, setExpanded] = useState(false);

  if (groups.length === 0) {
    return (
      <div className="rounded-[var(--radius-card)] border border-text-primary/10 bg-text-primary/[0.02] p-8 text-center text-[14px] text-text-primary/50">
        Groups are loading. Check back shortly.
      </div>
    );
  }

  const hasMore = groups.length > INITIAL_MOBILE;

  return (
    <section>
      <p className="font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25 mb-4">
        Groups
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {groups.map((group, i) => (
          <div
            key={group.wc_group_id}
            // Overflow groups stay in the DOM but are hidden on mobile until
            // expanded; md+ always shows them.
            className={!expanded && i >= INITIAL_MOBILE ? "hidden md:block" : undefined}
          >
            <GroupCard group={group} />
          </div>
        ))}
      </div>

      {hasMore && !expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="md:hidden mt-4 w-full rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.02] py-3 text-[13px] font-semibold text-text-primary/60 transition-colors hover:bg-text-primary/[0.04] hover:text-text-primary/80"
        >
          Show all {groups.length} groups <span aria-hidden>↓</span>
        </button>
      )}
    </section>
  );
}
