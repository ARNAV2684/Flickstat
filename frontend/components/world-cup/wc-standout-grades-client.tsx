"use client";

import { useState } from "react";
import Link from "next/link";
import type { GradeBoard } from "@/lib/queries/wc/grades";
import { scoreColour } from "@/lib/utils/wc-grades";
import { WC_THEME } from "@/lib/constants/wc";

/**
 * Client shell for the hub "Standout Players" section — collapsed by default so
 * it doesn't dominate the homepage. Collapsed shows a compact teaser (the #1 of
 * each board as chips); expanded reveals the full six-board grid.
 */

const POSITION_PLURAL: Record<string, string> = {
  Forward: "Forwards", Midfielder: "Midfielders", Defender: "Defenders", Goalkeeper: "Goalkeepers",
};

function BoardCard({ board }: { board: GradeBoard }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-white/[0.05] bg-white/[0.018] p-4">
      <div className="mb-3">
        <h3 className="text-[15px] font-bold text-white/90">{board.title}</h3>
        <p className="mt-0.5 font-mono text-[11px] uppercase tracking-wide text-white/35">
          {POSITION_PLURAL[board.position]} · {board.rankBy}
        </p>
      </div>
      <ol className="space-y-0.5">
        {board.leaders.map((l, i) => (
          <li key={l.lens_wc_player_id}>
            <Link
              href={`/worldcup/player/${l.slug}`}
              className="group flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-white/[0.03]"
            >
              <span
                className="w-4 shrink-0 text-center font-mono text-[12px] font-bold tabular-nums"
                style={{ color: i === 0 ? WC_THEME.gold : "rgba(255,255,255,0.3)" }}
              >
                {i + 1}
              </span>
              {l.badge ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={l.badge} alt={l.nation ?? ""} className="h-4 w-4 shrink-0 object-contain" />
              ) : (
                <span className="h-4 w-4 shrink-0" />
              )}
              <span className="min-w-0 flex-1 truncate text-[13px] text-white/80 group-hover:text-white">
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

function TeaserChip({ board }: { board: GradeBoard }) {
  const top = board.leaders[0];
  if (!top) return null;
  return (
    <Link
      href={`/worldcup/player/${top.slug}`}
      className="flex items-center gap-2 rounded-full border border-white/[0.06] bg-white/[0.02] py-1.5 pl-2 pr-3 transition-colors hover:bg-white/[0.05]"
    >
      <span className="font-mono text-[10px] uppercase tracking-wide text-white/35">{board.rankBy}</span>
      {top.badge && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={top.badge} alt="" className="h-3.5 w-3.5 object-contain" />
      )}
      <span className="text-[12.5px] font-medium text-white/85">{top.name}</span>
      <span className="font-mono text-[12.5px] font-bold tabular-nums" style={{ color: scoreColour(top.score) }}>
        {top.score}
      </span>
    </Link>
  );
}

export function WcStandoutGradesClient({ boards }: { boards: GradeBoard[] }) {
  const [open, setOpen] = useState(false);

  return (
    <section className="lg:max-w-5xl lg:mx-auto w-full">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="text-[19px] md:text-[22px] font-bold text-white">Standout Players</h2>
          <span className="font-mono text-[11px] font-bold uppercase tracking-[2px]" style={{ color: WC_THEME.gold }}>
            Flickstat Grades
          </span>
        </div>
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[12px] font-semibold text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white/90"
          aria-expanded={open}
        >
          {open ? "Hide" : "Show all"}
          <svg
            width="12" height="12" viewBox="0 0 16 16" fill="none"
            className="transition-transform" style={{ transform: open ? "rotate(180deg)" : undefined }}
          >
            <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {open ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((board) => (
            <BoardCard key={board.key + board.position} board={board} />
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {boards.map((board) => (
            <TeaserChip key={board.key + board.position} board={board} />
          ))}
        </div>
      )}
    </section>
  );
}
