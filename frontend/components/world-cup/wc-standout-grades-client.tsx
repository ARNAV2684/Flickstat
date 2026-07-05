"use client";

import Link from "next/link";
import type { GradeBoard } from "@/lib/queries/wc/grades";
import { scoreColour } from "@/lib/utils/wc-grades";
import { WC_THEME } from "@/lib/constants/wc";

const POSITION_PLURAL: Record<string, string> = {
  Forward: "Forwards", Midfielder: "Midfielders", Defender: "Defenders", Goalkeeper: "Goalkeepers",
};

function BoardCard({ board, className }: { board: GradeBoard; className?: string }) {
  return (
    <div className={`rounded-[var(--radius-card)] border border-text-primary/[0.05] bg-text-primary/[0.018] p-4 ${className ?? ""}`}>
      <div className="mb-3">
        <h3 className="text-[15px] font-bold text-text-primary/90">{board.title}</h3>
        <p className="mt-0.5 font-mono text-[11px] uppercase tracking-wide text-text-primary/35">
          {POSITION_PLURAL[board.position]} · {board.rankBy}
        </p>
      </div>
      <ol className="space-y-0.5">
        {board.leaders.map((l, i) => (
          <li key={l.lens_wc_player_id}>
            <Link
              href={`/worldcup/player/${l.slug}`}
              className="group flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-text-primary/[0.03]"
            >
              <span
                className="w-4 shrink-0 text-center font-mono text-[12px] font-bold tabular-nums"
                style={{ color: i === 0 ? WC_THEME.gold : "rgba(var(--fs-ink-rgb),0.3)" }}
              >
                {i + 1}
              </span>
              {l.badge ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={l.badge} alt={l.nation ?? ""} className="h-4 w-4 shrink-0 object-contain" />
              ) : (
                <span className="h-4 w-4 shrink-0" />
              )}
              <span className="min-w-0 flex-1 truncate text-[13px] text-text-primary/80 group-hover:text-text-primary">
                {l.name}
              </span>
              <span
                className="shrink-0 font-mono text-[14px] font-bold tabular-nums"
                style={{ color: scoreColour(l.score) }}
              >
                {l.score}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function WcStandoutGradesClient({ boards }: { boards: GradeBoard[] }) {
  return (
    <section className="lg:max-w-5xl lg:mx-auto w-full">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 className="font-display text-[24px] md:text-[32px] font-normal tracking-[-0.015em] text-text-primary">Standout Players</h2>
        <span className="font-mono text-[11px] font-bold uppercase tracking-[2px]" style={{ color: WC_THEME.gold }}>
          Flickstat Grades
        </span>
      </div>

      {/* Desktop: 3×2 grid */}
      <div className="hidden md:grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {boards.map((board) => (
          <BoardCard key={board.key + board.position} board={board} />
        ))}
      </div>

      {/* Mobile: horizontal carousel of full board cards */}
      <div className="md:hidden flex gap-3 overflow-x-auto snap-x snap-mandatory hide-scrollbar px-4 -mx-4 pb-2">
        {boards.map((board) => (
          <BoardCard
            key={board.key + board.position}
            board={board}
            className="snap-start shrink-0 w-[280px]"
          />
        ))}
      </div>
    </section>
  );
}
