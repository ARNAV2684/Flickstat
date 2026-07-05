"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { CompareCandidate } from "@/types/player";

/**
 * Search modal that picks the second player to compare against.
 *
 * Behaviour:
 *   - Empty query state: shows the top 5 candidates in the bucket by
 *     minutes (already pre-sorted by the RPC), so users who tap
 *     "Compare" without a specific opponent in mind get useful
 *     suggestions immediately.
 *   - Search state: client-side substring filter on player name.
 *     Match is case-insensitive and accent-insensitive (so typing
 *     "alvarez" matches "Álvarez").
 *   - The current player (slugA) is always excluded — comparing a
 *     player to themselves is blocked at the route level too, but
 *     hiding self here keeps the list clean.
 *
 * Closing:
 *   - Escape key
 *   - Click on the backdrop
 *   - Click the close button
 *   - Selecting a candidate (the link navigates and the modal
 *     unmounts naturally)
 */

interface Props {
  onClose: () => void;
  currentPlayerSlug: string;
  currentPlayerName: string;
  candidates: CompareCandidate[];
}

/** Strip diacritics + lowercase so search matches "Alvarez" against "Álvarez". */
function normaliseForSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");
}

export function PlayerSearchModal({
  onClose,
  currentPlayerSlug,
  currentPlayerName,
  candidates,
}: Props) {
  const [query, setQuery] = useState("");

  // Exclude self from any list state.
  const pool = useMemo(
    () =>
      candidates.filter(
        (c) => c.normalized_name.replace(/ /g, "-") !== currentPlayerSlug,
      ),
    [candidates, currentPlayerSlug],
  );

  const visible = useMemo(() => {
    const q = query.trim();
    if (q.length === 0) {
      // Empty state — top 5 by minutes (pool is already sorted).
      return pool.slice(0, 5);
    }
    const needle = normaliseForSearch(q);
    return pool.filter((c) => normaliseForSearch(c.name).includes(needle));
  }, [pool, query]);

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Lock background scroll while modal is open.
  useEffect(() => {
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = orig;
    };
  }, []);

  return (
    // Outer container sized to the *dynamic* viewport (100dvh) so iOS
    // Safari shrinks it when the keyboard appears. Modal is centred
    // both axes so it floats above the keyboard with breathing room
    // rather than getting flush-pushed against it (bottom-sheet style
    // looked cramped when the keyboard ate the bottom 45% of screen).
    <div
      className="fixed left-0 right-0 top-0 h-[100dvh] z-50 flex items-center justify-center px-3 sm:px-0"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      {/* Modal panel — centred card on every breakpoint. max-h uses dvh
          so the panel itself respects the visible viewport when the
          on-screen keyboard is open on iOS. */}
      <div
        className="relative w-full max-w-md mx-auto bg-bg-card border border-text-primary/[0.08] rounded-[var(--radius-card)] flex flex-col max-h-[75dvh] sm:max-h-[80dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b border-text-primary/[0.06] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-mono uppercase tracking-[2px] text-text-primary/35">
              Compare {currentPlayerName} with…
            </p>
            <p className="text-[12px] text-text-primary/55 mt-0.5">
              Pick any player to compare
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 w-7 h-7 rounded-full bg-text-primary/[0.04] hover:bg-text-primary/[0.08] text-text-primary/55 hover:text-text-primary/85 flex items-center justify-center transition-colors"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Search input */}
        <div className="px-4 pt-3 pb-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search players…"
            autoFocus
            className="w-full px-3 py-2 rounded-lg bg-text-primary/[0.04] border border-text-primary/[0.06] focus:border-text-primary/15 outline-none text-sm text-text-primary/85 placeholder:text-text-primary/30 transition-colors"
          />
        </div>

        {/* Empty-state hint */}
        {query.trim().length === 0 && (
          <p className="px-4 py-1 text-[10px] font-mono uppercase tracking-[2px] text-text-primary/30">
            Suggested · most-played players
          </p>
        )}

        {/* Result list */}
        <div className="flex-1 overflow-y-auto">
          {visible.length === 0 ? (
            <p className="px-4 py-6 text-sm text-text-primary/40 text-center">
              No player match &ldquo;{query}&rdquo;
            </p>
          ) : (
            <ul className="divide-y divide-text-primary/[0.04]">
              {visible.map((c) => {
                const otherSlug = c.normalized_name.replace(/ /g, "-");
                const colour = c.colour_primary ?? "#888";
                return (
                  <li key={c.lens_player_id}>
                    <Link
                      href={`/compare/${currentPlayerSlug}/${otherSlug}`}
                      onClick={onClose}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-text-primary/[0.03] transition-colors"
                    >
                      {c.photo_url ? (
                        <img
                          src={c.photo_url}
                          alt={c.name}
                          className="w-9 h-9 rounded-full object-cover bg-text-primary/[0.04] border border-text-primary/[0.06]"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-text-primary/[0.04] border border-text-primary/[0.06] flex items-center justify-center text-text-primary/40 text-sm">
                          {c.name.charAt(0)}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-text-primary/85 truncate">
                          {c.name}
                        </p>
                        <p
                          className="text-[10px] text-text-primary/40 truncate flex items-center gap-1.5"
                        >
                          {c.badge_url && (
                            <img
                              src={c.badge_url}
                              alt=""
                              className="w-3 h-3 inline-block shrink-0"
                            />
                          )}
                          <span style={{ color: `${colour}cc` }}>
                            {c.team_name}
                          </span>
                          {c.position_raw && (
                            <>
                              <span className="text-text-primary/15">·</span>
                              <span>{c.position_raw}</span>
                            </>
                          )}
                        </p>
                      </div>
                      <span className="font-mono text-[10px] text-text-primary/30 tabular-nums shrink-0">
                        {c.minutes_us} mins
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
