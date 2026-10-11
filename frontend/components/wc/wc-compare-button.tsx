"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { WcCompareCandidate } from "@/lib/queries/wc/compare";

/**
 * World Cup head-to-head entry point — a "Compare Player" button under the
 * player header that opens a picker scoped to the SAME position bucket (so the
 * radar shares one position-peer baseline). Candidates are pre-fetched server-
 * side (the radar pool for this bucket, minus the current player) and filtered
 * client-side. Selecting one navigates to /worldcup/compare/[a]/[b].
 *
 * Lean WC-specific build rather than reusing the EPL modal, which derives slugs
 * from normalized_name (WC needs the collision-safe slug) and shows Understat
 * minutes. No home/away anywhere — the World Cup is neutral-venue.
 */

function normalise(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
}

interface Props {
  currentPlayerSlug: string;
  currentPlayerName: string;
  candidates: WcCompareCandidate[];
  teamColour: string | null;
}

export function WcCompareButton({
  currentPlayerSlug,
  currentPlayerName,
  candidates,
  teamColour,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const colour = teamColour ?? "#ffffff";

  const pool = useMemo(
    () => candidates.filter((c) => c.slug !== currentPlayerSlug),
    [candidates, currentPlayerSlug],
  );

  const visible = useMemo(() => {
    const q = query.trim();
    if (q.length === 0) return pool.slice(0, 5);
    const needle = normalise(q);
    return pool.filter((c) => normalise(c.name).includes(needle));
  }, [pool, query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const orig = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = orig;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Compare ${currentPlayerName} with another player`}
        data-cursor="wrap"
        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-[var(--radius-card)] border bg-text-primary/[0.02] hover:bg-text-primary/[0.04] transition-colors group"
        style={{ borderColor: `${colour}28` }}
      >
        <svg
          width="16" height="16" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          className="text-text-primary/55 group-hover:text-text-primary/80 transition-colors"
        >
          <path d="M8 3L4 7l4 4" />
          <path d="M4 7h16" />
          <path d="M16 21l4-4-4-4" />
          <path d="M20 17H4" />
        </svg>
        <span className="text-[13px] font-semibold text-text-primary/75 group-hover:text-text-primary/95 transition-colors">
          Compare Player
        </span>
      </button>

      {open && (
        <div
          className="fixed left-0 right-0 top-0 h-[100dvh] z-50 flex items-center justify-center px-3 sm:px-0"
          onClick={() => setOpen(false)}
        >
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div
            className="relative w-full max-w-md mx-auto bg-bg-card dark:bg-greys-800 border border-text-primary/[0.08] rounded-[var(--radius-card)] flex flex-col max-h-[75dvh] sm:max-h-[80dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 pt-4 pb-3 border-b border-text-primary/[0.06] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[2px] text-text-primary/35">
                  Compare {currentPlayerName} with…
                </p>
                <p className="text-[12px] text-text-primary/55 mt-0.5">
                  Same position · this World Cup
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="shrink-0 w-7 h-7 rounded-full bg-text-primary/[0.04] hover:bg-text-primary/[0.08] text-text-primary/55 hover:text-text-primary/85 flex items-center justify-center transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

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

            {query.trim().length === 0 && (
              <p className="px-4 py-1 text-[10px] font-mono uppercase tracking-[2px] text-text-primary/30">
                Suggested · most-played
              </p>
            )}

            <div className="flex-1 overflow-y-auto">
              {visible.length === 0 ? (
                <p className="px-4 py-6 text-sm text-text-primary/40 text-center">
                  No player match &ldquo;{query}&rdquo;
                </p>
              ) : (
                <ul className="divide-y divide-text-primary/[0.04]">
                  {visible.map((c) => {
                    const colourC = c.colour_primary ?? "#888";
                    return (
                      <li key={c.lens_wc_player_id}>
                        <Link
                          href={`/worldcup/compare/${currentPlayerSlug}/${c.slug}`}
                          onClick={() => setOpen(false)}
                          className="flex items-center gap-3 px-4 py-2.5 hover:bg-text-primary/[0.03] transition-colors"
                        >
                          {c.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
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
                            <p className="text-[13px] font-semibold text-text-primary/85 truncate">{c.name}</p>
                            <p className="text-[10px] text-text-primary/40 truncate flex items-center gap-1.5">
                              {c.badge_url && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={c.badge_url} alt="" className="w-3 h-3 inline-block shrink-0" />
                              )}
                              <span style={{ color: `${colourC}cc` }}>{c.team_name}</span>
                            </p>
                          </div>
                          <span className="font-mono text-[10px] text-text-primary/30 tabular-nums shrink-0">
                            {c.apps} {c.apps === 1 ? "match" : "matches"}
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
      )}
    </>
  );
}
