"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { MatchOption } from "@/lib/queries/predictions";

/**
 * Match picker for the leaderboard's "By match" tab — a custom on-brand
 * dropdown (trigger + grouped popover) rather than a native select, so it
 * matches the WC design language. Scales to all 104 fixtures (scrollable,
 * grouped by round) and is finger-friendly. Navigating updates ?match= so the
 * server re-renders the board.
 */
export function LeaderboardMatchSelect({
  games,
  active,
}: {
  games: MatchOption[];
  active: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const activeGame = games.find((g) => g.match_no === active) ?? games[games.length - 1];

  // Group consecutive matches by round (the list is already round-ordered).
  const groups: { label: string; games: MatchOption[] }[] = [];
  for (const g of games) {
    const last = groups[groups.length - 1];
    if (last && last.label === g.round_label) last.games.push(g);
    else groups.push({ label: g.round_label, games: [g] });
  }

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function pick(matchNo: number) {
    setOpen(false);
    if (matchNo !== active) {
      router.push(`/worldcup/leaderboard?scope=game&match=${matchNo}`);
    }
  }

  return (
    <div ref={ref} className="relative mb-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-[var(--radius-card)] border border-text-primary/[0.08] bg-text-primary/[0.025] px-4 py-2.5 text-left transition hover:border-text-primary/[0.14] hover:bg-text-primary/[0.04]"
      >
        <span className="min-w-0">
          <span className="block font-mono text-[10px] uppercase tracking-[1.5px] text-text-primary/35">
            {activeGame?.round_label ?? "Match"}
          </span>
          <span className="mt-0.5 block truncate text-[14px] font-semibold text-text-primary/90">
            {activeGame?.label ?? "Pick a match"}
          </span>
        </span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          aria-hidden
          className={`shrink-0 text-text-primary/40 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {/* Fixed-dark popup (not the page card) — stays dark in both themes,
          so its own text stays literal white regardless. */}
      {open && (
        <div
          role="listbox"
          className="absolute inset-x-0 top-[calc(100%+6px)] z-20 max-h-[320px] overflow-y-auto rounded-[var(--radius-card)] border border-white/[0.1] bg-[#211d1e] p-1.5 shadow-2xl shadow-black/60"
        >
          {groups.map((grp) => (
            <div key={grp.label} className="mb-1 last:mb-0">
              <p className="px-2.5 pb-1 pt-1.5 font-mono text-[10px] font-bold uppercase tracking-[1.5px] text-white/30">
                {grp.label}
              </p>
              {grp.games.map((g) => {
                const isActive = g.match_no === active;
                return (
                  <button
                    key={g.match_no}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onClick={() => pick(g.match_no)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13.5px] transition ${
                      isActive
                        ? "bg-amber-300/10 font-medium text-amber-200"
                        : "text-white/80 hover:bg-white/[0.06]"
                    }`}
                  >
                    <span className="truncate">{g.label}</span>
                    {isActive && <span aria-hidden className="shrink-0 text-[12px]">✓</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
