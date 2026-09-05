"use client";

import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { TIER_COLOUR } from "@/lib/utils/wc/grades";
import { MIN_PERCENTILE_MINUTES } from "@/lib/constants/percentiles";
import {
  PLAYER_ROLES,
  ROLE_SHORT,
  type PlayerRole,
} from "@/lib/utils/grades-club";
import type { GradeLeaderRow } from "@/lib/queries/grades";
import { LeagueTick, LeagueRule } from "@/components/home/league-accent";

/**
 * Flickstat Grades leaderboard, by role.
 *
 * The point of grading by role is that the numbers stay comparable across
 * roles: a 90 centre-back and a 90 striker are each top-10% at their own job.
 * A single combined leaderboard would throw that away and just rank
 * attackers, because attacking percentiles are what a general-purpose
 * average rewards. So the role is the primary axis and the rail is the
 * control.
 *
 * Eight roles, not four — a striker and a winger are different jobs, and
 * pooling them graded the league's top scorer 56th-percentile-ish and fourth
 * in his own position. See lib/utils/grades-club.ts.
 *
 * Grades are computed server-side (lib/queries/grades.ts) from the same
 * engine the player page uses, so a player's Elite badge here and there come
 * from one definition rather than two that drift.
 */

interface Props {
  leaders: Record<PlayerRole, GradeLeaderRow[]>;
  /** e.g. "Premier League · 2025/26" — what the percentiles are measured against. */
  scopeLabel: string;
}

export function GradeLeaders({ leaders, scopeLabel }: Props) {
  const [role, setRole] = useState<PlayerRole>("Striker");
  const rows = leaders[role] ?? [];

  // Sliding coral indicator behind the active tab — measured off the real DOM
  // rather than animated with Tailwind's `active` classes, so it glides
  // between tabs instead of jump-cutting.
  const railRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<PlayerRole, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    function measure() {
      const el = tabRefs.current[role];
      if (!el) return;
      setIndicator({ left: el.offsetLeft, width: el.offsetWidth });
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [role]);

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 mb-3 px-0.5">
        <p className="flex items-center gap-2 font-mono text-[14px] uppercase tracking-[2.5px] text-text-primary/25">
          <LeagueTick />
          Flickstat Grades
        </p>
        <p className="font-mono text-[12px] text-text-primary/20 truncate">
          {scopeLabel}
        </p>
      </div>
      <LeagueRule />

      {/* Role rail */}
      <div
        ref={railRef}
        className="relative flex gap-1.5 mb-3 overflow-x-auto no-scrollbar -mx-0.5 px-0.5"
      >
        {indicator && (
          <div
            aria-hidden
            className="absolute top-0 h-full rounded-lg bg-accent shadow-[0_0_14px_rgba(255,79,56,0.35)] transition-[transform,width] duration-300 ease-out"
            style={{
              width: indicator.width,
              transform: `translateX(${indicator.left}px)`,
            }}
          />
        )}
        {PLAYER_ROLES.map((r) => {
          const active = r === role;
          return (
            <button
              key={r}
              ref={(el) => {
                tabRefs.current[r] = el;
              }}
              type="button"
              onClick={() => setRole(r)}
              aria-pressed={active}
              className={[
                "relative z-10 font-mono text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition-colors duration-300 shrink-0",
                active
                  ? "text-bg-primary"
                  : "text-text-primary/30 hover:text-text-primary/50",
              ].join(" ")}
            >
              <span className="lg:hidden">{ROLE_SHORT[r]}</span>
              <span className="hidden lg:inline">{r}</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden">
        {rows.length === 0 ? (
          <p className="text-[13px] text-text-primary/30 px-4 py-8 text-center">
            No graded {role.toLowerCase()}s with enough minutes yet.
          </p>
        ) : (
          rows.map((p, i) => <GradeRow key={p.slug} player={p} rank={i + 1} />)
        )}
      </div>

      <p className="text-[12px] text-text-primary/25 mt-2.5 px-0.5 leading-relaxed">
        A grade blends percentiles measured against others in the same role —
        strikers against strikers, centre-backs against centre-backs — so it
        reads as &ldquo;how good at your job&rdquo;. Minimum{" "}
        {MIN_PERCENTILE_MINUTES} minutes.
      </p>
    </div>
  );
}

function GradeRow({ player: p, rank }: { player: GradeLeaderRow; rank: number }) {
  const colour = TIER_COLOUR[p.tier];

  return (
    <Link
      href={`/player/${p.slug}`}
      className="flex items-center gap-3 px-4 py-3 border-b border-text-primary/[0.03] last:border-b-0 hover:bg-text-primary/[0.025] transition-colors"
    >
      <span className="font-mono text-[12px] text-text-primary/25 w-4 shrink-0 tabular-nums">
        {rank}
      </span>

      {/* Photo cutout — circular, ringed in the player's grade tier colour */}
      <div
        className="relative w-11 h-11 rounded-full overflow-hidden bg-text-primary/[0.03] shrink-0"
        style={{ border: `1px solid ${colour}40` }}
      >
        {p.photo_url ? (
          <Image src={p.photo_url} alt="" fill sizes="44px" className="object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-text-primary/15 text-[15px] font-bold">
            {p.name.charAt(0)}
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-bold text-text-primary/85 truncate">
          {p.name}
        </p>
        <p className="text-[12px] text-text-primary/30 truncate">
          {[p.team_name, p.standoutLabel].filter(Boolean).join(" · ")}
        </p>
      </div>

      {/* Grade — the number is the point, so it carries the tier colour */}
      <div className="shrink-0 text-right">
        <span
          className="font-mono text-[16px] font-bold tabular-nums"
          style={{ color: colour }}
        >
          {p.overall}
        </span>
        <p className="font-mono text-[11px] uppercase tracking-wide text-text-primary/25">
          {p.tier}
        </p>
      </div>
    </Link>
  );
}
