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
  positionLabel: string; // "Forwards" / "Midfielders" / "Defenders" / "Goalkeepers"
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
  positionLabel,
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
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />

      {/* Modal panel — bottom-sheet on mobile, centred card on desktop */}
      <div
        className="relative w-full sm:max-w-md sm:mx-auto bg-bg-card border border-white/[0.08] sm:rounded-[var(--radius-card)] rounded-t-[var(--radius-card)] flex flex-col max-h-[85vh] sm:max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b border-white/[0.06] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-mono uppercase tracking-[2px] text-white/35">
              Compare {currentPlayerName} with…
            </p>
            <p className="text-[12px] text-white/55 mt-0.5">
              Pick a {positionLabel.toLowerCase().replace(/s$/, "")} to compare
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 w-7 h-7 rounded-full bg-white/[0.04] hover:bg-white/[0.08] text-white/55 hover:text-white/85 flex items-center justify-center transition-colors"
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
            placeholder={`Search ${positionLabel.toLowerCase()}…`}
            autoFocus
            className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.06] focus:border-white/15 outline-none text-sm text-white/85 placeholder:text-white/30 transition-colors"
          />
        </div>

        {/* Empty-state hint */}
        {query.trim().length === 0 && (
          <p className="px-4 py-1 text-[10px] font-mono uppercase tracking-[2px] text-white/30">
            Suggested · most-played {positionLabel.toLowerCase()}
          </p>
        )}

        {/* Result list */}
        <div className="flex-1 overflow-y-auto">
          {visible.length === 0 ? (
            <p className="px-4 py-6 text-sm text-white/40 text-center">
              No {positionLabel.toLowerCase()} match &ldquo;{query}&rdquo;
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.04]">
              {visible.map((c) => {
                const otherSlug = c.normalized_name.replace(/ /g, "-");
                const colour = c.colour_primary ?? "#888";
                return (
                  <li key={c.lens_player_id}>
                    <Link
                      href={`/compare/${currentPlayerSlug}/${otherSlug}`}
                      onClick={onClose}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/[0.03] transition-colors"
                    >
                      {c.photo_url ? (
                        <img
                          src={c.photo_url}
                          alt={c.name}
                          className="w-9 h-9 rounded-full object-cover bg-white/[0.04] border border-white/[0.06]"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-white/40 text-sm">
                          {c.name.charAt(0)}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-white/85 truncate">
                          {c.name}
                        </p>
                        <p
                          className="text-[10px] text-white/40 truncate flex items-center gap-1.5"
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
                              <span className="text-white/15">·</span>
                              <span>{c.position_raw}</span>
                            </>
                          )}
                        </p>
                      </div>
                      <span className="font-mono text-[10px] text-white/30 tabular-nums shrink-0">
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
