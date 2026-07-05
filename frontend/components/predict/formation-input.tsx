"use client";

import { useEffect, useRef, useState } from "react";
import type { FormationPayload } from "@/types/prediction";

interface TeamInfo {
  name: string;
  color: string;
}

const FORMATIONS = [
  "4-3-3",
  "4-2-3-1",
  "4-4-2",
  "4-1-4-1",
  "4-5-1",
  "4-3-2-1",
  "3-5-2",
  "3-4-3",
  "3-4-2-1",
  "5-3-2",
  "5-4-1",
];

export function FormationInput({
  value,
  onChange,
  home,
  away,
}: {
  value: FormationPayload;
  onChange: (v: FormationPayload) => void;
  home: TeamInfo;
  away: TeamInfo;
}) {
  return (
    <div className="grid grid-cols-2 gap-4">
      {(["home", "away"] as const).map((side) => {
        const t = side === "home" ? home : away;
        return (
          <div key={side}>
            <p className="mb-2 text-center text-[12px] font-semibold" style={{ color: t.color }}>
              {t.name}
            </p>
            <FormationSelect
              team={t}
              value={value[side]}
              onChange={(f) => onChange({ ...value, [side]: f })}
            />
          </div>
        );
      })}
    </div>
  );
}

/**
 * One team's formation picker — a custom on-brand dropdown (trigger + popover)
 * mirroring the leaderboard's match selector, so it matches the WC design
 * language instead of a native <select>. The accent is the team's nation colour
 * (rather than amber) since each side has its own. Closes on outside-click /
 * Escape; finger-friendly.
 */
function FormationSelect({
  team,
  value,
  onChange,
}: {
  team: TeamInfo;
  value: string;
  onChange: (f: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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

  function pick(f: string) {
    setOpen(false);
    if (f !== value) onChange(f);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${team.name} formation`}
        className="flex w-full items-center justify-between gap-3 rounded-[var(--radius-card)] border border-text-primary/[0.08] bg-text-primary/[0.025] px-4 py-2.5 text-left transition hover:border-text-primary/[0.14] hover:bg-text-primary/[0.04]"
      >
        <span className="font-mono text-[15px] font-semibold tracking-wide text-text-primary/90">
          {value}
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
          className="absolute inset-x-0 top-[calc(100%+6px)] z-20 max-h-[280px] overflow-y-auto rounded-[var(--radius-card)] border border-white/[0.1] bg-[#211d1e] p-1.5 shadow-2xl shadow-black/60"
        >
          {FORMATIONS.map((f) => {
            const isActive = f === value;
            return (
              <button
                key={f}
                type="button"
                role="option"
                aria-selected={isActive}
                onClick={() => pick(f)}
                style={
                  isActive
                    ? { background: `${team.color}1f`, color: team.color }
                    : undefined
                }
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left font-mono text-[14px] tracking-wide transition ${
                  isActive ? "font-semibold" : "text-white/80 hover:bg-white/[0.06]"
                }`}
              >
                <span>{f}</span>
                {isActive && <span aria-hidden className="shrink-0 text-[12px]">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
