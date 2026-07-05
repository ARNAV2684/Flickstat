"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useEffect, useCallback } from "react";

type Mode = "all" | "matches";

export function SearchInput() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const mode: Mode = searchParams.get("type") === "matches" ? "matches" : "all";
  const inputRef = useRef<HTMLInputElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-focus on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const navigate = useCallback(
    (rawValue: string, nextMode: Mode) => {
      const params = new URLSearchParams();
      const value = rawValue.trim();
      if (value.length >= 3) params.set("q", value);
      if (nextMode === "matches") params.set("type", "matches");
      const qs = params.toString();
      router.replace(qs ? `/search?${qs}` : "/search");
    },
    [router],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => {
        if (value.trim().length >= 3 || value.trim().length === 0) {
          navigate(value, mode);
        }
      }, 300);
    },
    [navigate, mode],
  );

  const setMode = (nextMode: Mode) => {
    if (nextMode === mode) return;
    navigate(inputRef.current?.value ?? initialQuery, nextMode);
  };

  return (
    <div>
      <div className="relative">
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
        >
          <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M12.5 12.5L16 16"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <input
          ref={inputRef}
          type="text"
          defaultValue={initialQuery}
          onChange={handleChange}
          placeholder={
            mode === "matches"
              ? "Search matches — e.g. Brazil, Final…"
              : "Search players or nations…"
          }
          className="w-full bg-bg-card border border-text-primary/[0.08] rounded-[var(--radius-card)] pl-10 pr-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent/40 transition-colors"
        />
      </div>

      {/* Mode toggle: default Players & Nations, or Matches */}
      <div className="mt-2.5 flex items-center gap-1.5">
        <ModeButton active={mode === "all"} onClick={() => setMode("all")}>
          Players &amp; Nations
        </ModeButton>
        <ModeButton active={mode === "matches"} onClick={() => setMode("matches")}>
          Matches
        </ModeButton>
      </div>
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors ${
        active
          ? "bg-accent/[0.12] text-accent"
          : "bg-text-primary/[0.03] text-text-secondary hover:text-text-primary hover:bg-text-primary/[0.06]"
      }`}
    >
      {children}
    </button>
  );
}
