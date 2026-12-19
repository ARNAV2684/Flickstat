"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useEffect, useCallback } from "react";

export function SearchInput() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const inputRef = useRef<HTMLInputElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-focus on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;

      if (timeoutRef.current) clearTimeout(timeoutRef.current);

      timeoutRef.current = setTimeout(() => {
        if (value.trim().length >= 3) {
          router.replace(`/search?q=${encodeURIComponent(value.trim())}`);
        } else if (value.trim().length === 0) {
          router.replace("/search");
        }
      }, 300);
    },
    [router],
  );

  return (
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
        placeholder="Search players or clubs…"
        className="w-full bg-bg-card dark:bg-greys-800 border border-text-primary/[0.08] rounded-[var(--radius-card)] pl-10 pr-4 py-3 text-body-large text-text-primary placeholder:text-text-muted focus:outline-none focus:border-orange-300 dark:focus:border-orange-500/40 transition-colors"
      />
    </div>
  );
}
